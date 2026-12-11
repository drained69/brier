/**
 * End-to-end tests on LiteSVM with the REAL pm-AMM + Metaplex programs dumped
 * from devnet (tests/fixtures). Covers desks, the mandate, commit-before-trade,
 * committed stops, oracle checks, binary + group (arena) markets resolved by
 * program PDAs, desk calibration, payouts, and the stuck-feed fallback.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  AccountLayout,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Clock, FailedTransactionMetadata, LiteSVM } from "litesvm";
import {
  AnchorProvider,
  BENCH_CASH,
  BN,
  METAPLEX_ID,
  PM_AMM_ID,
  PROGRAM_ID,
  PYTH_RECEIVER_ID,
  Wallet,
  arenaAuthPda,
  arenaLegAccounts,
  arenaPda,
  closePda,
  copierPda,
  copyBookPda,
  copyPositionPda,
  configPda,
  deskPda,
  encodePriceUpdate,
  entryPda,
  getProgram,
  launchMarketAccounts,
  memoHash,
  mktAuthPda,
  pmGroupPda,
  pmYesPrice,
  thesisPda,
} from "../packages/client/src/index.ts";

// @pm-amm/sdk's ESM build named-imports CJS @anchor-lang/core; load its CJS build.
const { PROTOCOL_DAO, PmAmmClient } = createRequire(import.meta.url)("@pm-amm/sdk") as typeof import("@pm-amm/sdk");

const FEEDS = {
  SOL: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  BTC: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
  NVDA: "aa".repeat(32),
};
const M = { SOL: 0, BTC: 1, NVDA: 2 };
const T0 = 1_800_000_000;

// ------------------------------------------------------------------ harness
const svm = new LiteSVM();
if (!existsSync("target/deploy/thesis_desk.so")) {
  throw new Error("Program binary missing. Run pnpm build:program before pnpm test:program (or pnpm test). For the evidence/agent tests without a Rust build, run pnpm test:unit.");
}
svm.addProgramFromFile(PROGRAM_ID, "target/deploy/thesis_desk.so");
svm.addProgramFromFile(PM_AMM_ID, "tests/fixtures/pm_amm.so");
svm.addProgramFromFile(METAPLEX_ID, "tests/fixtures/mpl_token_metadata.so");

const admin = Keypair.generate();
const claude = Keypair.generate(); // desk 0
const qwen = Keypair.generate(); // desk 1
const creator = Keypair.generate();
const bettor = Keypair.generate();
const rando = Keypair.generate();
const treasury = Keypair.generate().publicKey;
const FEE = 50_000_000;
for (const k of [admin, claude, qwen, creator, bettor, rando]) svm.airdrop(k.publicKey, BigInt(100 * LAMPORTS_PER_SOL));

let slot = 10n;
function setTime(ts: number) {
  slot += 1n;
  svm.warpToSlot(slot);
  const c = svm.getClock();
  svm.setClock(new Clock(slot, c.epochStartTimestamp, c.epoch, c.leaderScheduleEpoch, BigInt(ts)));
}
const nowTs = () => Number(svm.getClock().unixTimestamp);
// Decimal string of a BN through BigInt. bn.js's own base-10 toString has returned "…NaN" for the
// first multi-word conversion in a process under this runner; hex is unaffected.
const dec = (b: BN) => (b.isNeg() ? "-" : "") + BigInt("0x" + b.abs().toString(16)).toString();
setTime(T0);

const dummyConn = new Connection("http://127.0.0.1:1");
const program = getProgram(new AnchorProvider(dummyConn, new Wallet(admin), {}));

function send(ixs: TransactionInstruction[], signers: Keypair[]) {
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...ixs);
  tx.recentBlockhash = svm.latestBlockhash();
  tx.feePayer = signers[0].publicKey;
  tx.sign(...signers);
  const r = svm.sendTransaction(tx);
  svm.expireBlockhash();
  if (r instanceof FailedTransactionMetadata) throw new Error(`tx failed: ${r.toString()}\n${r.meta().logs().join("\n")}`);
  return r;
}
async function expectFail(fn: () => unknown, match: RegExp) {
  try {
    await fn();
  } catch (e) {
    assert.match(String((e as Error).message), match);
    return;
  }
  assert.fail(`expected failure ${match}`);
}
type AccName = "thesis" | "config" | "journalEntry" | "desk" | "arena" | "closePrices" | "copyBook" | "copyPosition" | "copier";
const fetchAcc = <T,>(name: AccName, pk: PublicKey): T => {
  const a = svm.getAccount(pk);
  assert.ok(a, `missing account ${pk}`);
  return program.coder.accounts.decode(name, Buffer.from(a.data)) as T;
};

/** Write a fully-verified Pyth price update account; returns its address. */
function price(feed: string, usd: number, publishTime: number, prevPublishTime?: number): PublicKey {
  const pk = Keypair.generate().publicKey;
  const data = encodePriceUpdate({
    feedId: feed,
    price: BigInt(Math.round(usd * 1e8)),
    conf: BigInt(Math.round(usd * 1e8 * 0.0005)),
    exponent: -8,
    publishTime,
    prevPublishTime,
  });
  svm.setAccount(pk, { lamports: 2_000_000, data, owner: PYTH_RECEIVER_ID, executable: false });
  return pk;
}
const ro = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
const prices = (t: number, p: Partial<Record<keyof typeof FEEDS, number>>) =>
  Object.entries(p).map(([k, v]) => price(FEEDS[k as keyof typeof FEEDS], v!, t));

// collateral mint (stand-in for mUSDC)
const mintKp = Keypair.generate();
const mint = mintKp.publicKey;
send(
  [
    SystemProgram.createAccount({
      fromPubkey: admin.publicKey,
      newAccountPubkey: mint,
      lamports: Number(svm.minimumBalanceForRentExemption(BigInt(MINT_SIZE))),
      space: MINT_SIZE,
      programId: TOKEN_PROGRAM_ID,
    }),
    createInitializeMint2Instruction(mint, 6, admin.publicKey, null),
  ],
  [admin, mintKp],
);
const ata = (owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);
const tokenBal = (a: PublicKey) => {
  const acc = svm.getAccount(a);
  return acc ? AccountLayout.decode(Buffer.from(acc.data)).amount : 0n;
};
const pm = PmAmmClient.readOnly(dummyConn, PM_AMM_ID, mint);
const decodeMarket = (m: PublicKey) => pm.program.coder.accounts.decode("market", Buffer.from(svm.getAccount(m)!.data));
send(
  [PROTOCOL_DAO, creator.publicKey, bettor.publicKey].map((o) => createAssociatedTokenAccountIdempotentInstruction(admin.publicKey, ata(o), o, mint)).concat([
    createMintToInstruction(mint, ata(creator.publicKey), admin.publicKey, 10_000_000_000n),
    createMintToInstruction(mint, ata(bettor.publicKey), admin.publicKey, 10_000_000_000n),
  ]),
  [admin],
);

// ------------------------------------------------------------------ builders
const params = (end: number, o: Partial<{ bench: number; target: number; lev: number; legs: number; turnover: number; interval: number }> = {}) => ({
  endTs: new BN(end),
  benchmarkMarket: o.bench ?? M.SOL,
  targetExcessBps: o.target ?? 500,
  maxLeverageBps: o.lev ?? 30_000,
  maxLegs: o.legs ?? 4,
  maxTurnoverBps: o.turnover ?? 6_000,
  minRebalanceInterval: new BN(o.interval ?? 0),
});
type Stop = { market: number; price: BN; above: boolean } | null;
const deskOf = (thesis: PublicKey) => deskPda(fetchAcc<{ desk: number }>("thesis", thesis).desk);
const commit = (thesis: PublicKey, idx: number, agent: Keypair, kind: object, memo: string, o: { prev?: number; conf?: number; stop?: Stop } = {}) =>
  program.methods
    .commitDecision(kind as never, memoHash(memo), `https://desk.example/memos/${idx}.json`, o.conf ?? 6_000, o.stop ?? null)
    .accountsPartial({
      agent: agent.publicKey,
      config: configPda(),
      thesis,
      desk: deskOf(thesis),
      entry: entryPda(thesis, idx),
      previousEntry: o.prev === undefined ? null : entryPda(thesis, o.prev),
    })
    .instruction();
const rebalance = (thesis: PublicKey, idx: number, agent: Keypair, targets: { market: number; qty: number }[], priceAccs: PublicKey[]) =>
  program.methods
    .rebalance(targets.map((t) => ({ market: t.market, qty: new BN(t.qty) })))
    .accountsPartial({ agent: agent.publicKey, config: configPda(), thesis, desk: deskOf(thesis), entry: entryPda(thesis, idx) })
    .remainingAccounts(priceAccs.map(ro))
    .instruction();
const settleIx = (thesis: PublicKey, accs: PublicKey[], o: { pm?: PublicKey; admin?: Keypair; close?: boolean } = {}) =>
  program.methods
    .settle()
    .accountsPartial({
      config: configPda(),
      thesis,
      desk: deskOf(thesis),
      mktAuth: o.pm ? mktAuthPda(thesis) : null,
      pmMarket: o.pm ?? null,
      pmAmmProgram: o.pm ? PM_AMM_ID : null,
      admin: o.admin?.publicKey ?? null,
      close: o.close ? closePda(thesis) : null,
    })
    .remainingAccounts(accs.map(ro))
    .instruction();

// =================================================================== tests
test("config, desks and markets (admin only)", async () => {
  send([await program.methods.initConfig(treasury, new BN(FEE)).accountsPartial({ admin: admin.publicKey, collateralMint: mint }).instruction()], [admin]);
  const addDesk = (k: Keypair, name: string, model: string) =>
    program.methods
      .addDesk(k.publicKey, name, model)
      .accountsPartial({ admin: admin.publicKey, config: configPda(), desk: deskPda(fetchAcc<{ deskCount: number }>("config", configPda()).deskCount) })
      .instruction();
  send([await addDesk(claude, "Claude", "claude-opus-5-5")], [admin]);
  send([await addDesk(qwen, "Qwen", "nosana/qwen3.5")], [admin]);
  await expectFail(
    async () => send([await program.methods.addDesk(rando.publicKey, "x", "y").accountsPartial({ admin: rando.publicKey, config: configPda(), desk: deskPda(2) }).instruction()], [rando]),
    /NotAdmin|ConstraintHasOne|2001/,
  );

  const mk = (i: number, sym: string, feed: string, lev: number) =>
    program.methods.upsertMarket(i, sym, Array.from(Buffer.from(feed, "hex")), lev, true).accountsPartial({ admin: admin.publicKey, config: configPda() }).instruction();
  send([await mk(0, "SOL", FEEDS.SOL, 30_000), await mk(1, "BTC", FEEDS.BTC, 30_000), await mk(2, "NVDA", FEEDS.NVDA, 20_000)], [admin]);
  await expectFail(async () => send([await mk(1, "BTC", FEEDS.SOL, 30_000)], [admin]), /FeedImmutable/);
  const cfg = fetchAcc<{ marketCount: number; deskCount: number }>("config", configPda());
  assert.equal(cfg.marketCount, 3);
  assert.equal(cfg.deskCount, 2);
});

// ---------------------------------------------------------- solo thesis
const thesis = thesisPda(0);
const END = T0 + 7 * 86_400;
const BTC_QTY = 0.15e6; // $15k
const NVDA_QTY = 40e6; // $6k
const SOL_QTY = -25e6; // short $5k
let pmMarket: PublicKey;

test("create thesis (fee to treasury)", async () => {
  const create = (id: number, p: ReturnType<typeof params>, desk = 0) =>
    program.methods
      .createThesis("Long BTC/NVDA vs SOL", "BTC and AI compute outrun SOL this week", p, desk)
      .accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, desk: deskPda(desk), thesis: thesisPda(id) })
      .instruction();
  send([await create(0, params(END))], [creator]);
  assert.equal(svm.getBalance(treasury), BigInt(FEE));
  const t = fetchAcc<{ status: object; desk: number }>("thesis", thesis);
  assert.deepEqual(t.status, { drafting: {} });
  assert.equal(t.desk, 0);
  await expectFail(async () => send([await create(1, params(T0 + 60))], [creator]), /InvalidParams/);
});

test("deploy: commit-before-trade, desk auth, oracle + mandate, stop armed", async () => {
  const stop = { market: M.BTC, price: new BN(90_000e6), above: false }; // wrong if BTC < 90k
  send([await commit(thesis, 0, claude, { deploy: {} }, '{"v":1}', { conf: 6_500, stop })], [claude]);
  let p = prices(T0, { SOL: 200, BTC: 100_000, NVDA: 150 });
  const book = [{ market: M.BTC, qty: BTC_QTY }, { market: M.NVDA, qty: NVDA_QTY }, { market: M.SOL, qty: SOL_QTY }];
  await expectFail(async () => send([await rebalance(thesis, 0, claude, book, p)], [claude]), /CommitTooRecent/);
  setTime(T0 + 5);
  await expectFail(async () => send([await rebalance(thesis, 0, qwen, book, p)], [qwen]), /NotAgent/);
  await expectFail(async () => send([await rebalance(thesis, 0, claude, book, p.slice(0, 2))], [claude]), /MissingPrice/);
  await expectFail(async () => send([await rebalance(thesis, 0, claude, [{ market: M.BTC, qty: 0.3e6 }, ...book.slice(1)], p)], [claude]), /LeverageExceeded/);
  await expectFail(async () => send([await rebalance(thesis, 0, claude, [{ market: M.NVDA, qty: 200e6 }], p)], [claude]), /LegLeverageExceeded|LeverageExceeded/);
  setTime(T0 + 60); // > 30s old
  await expectFail(async () => send([await rebalance(thesis, 0, claude, book, p)], [claude]), /StalePrice/);
  p = prices(T0 + 60, { SOL: 200, BTC: 100_000, NVDA: 150 });
  send([await rebalance(thesis, 0, claude, book, p)], [claude]);

  const t = fetchAcc<{ status: object; legCount: number; feesPaid: BN; confidenceBps: number; stop: Stop }>("thesis", thesis);
  assert.deepEqual(t.status, { live: {} });
  assert.equal(t.legCount, 3);
  assert.equal(dec(t.feesPaid), "13000000");
  assert.equal(t.confidenceBps, 6_500);
  assert.equal(dec(t.stop!.price), "90000000000");
});

test("stop must not be already crossed when armed; supersede is visible", async () => {
  send([await commit(thesis, 1, claude, { rebalance: {} }, '{"v":2}', { stop: { market: M.BTC, price: new BN(110_000e6), above: false } })], [claude]);
  setTime(T0 + 100);
  const p = prices(T0 + 100, { SOL: 200, BTC: 100_000, NVDA: 150 });
  const keep = [{ market: M.BTC, qty: BTC_QTY }, { market: M.NVDA, qty: NVDA_QTY }, { market: M.SOL, qty: SOL_QTY }];
  await expectFail(async () => send([await rebalance(thesis, 1, claude, keep, p)], [claude]), /StopAlreadyHit/);
  await expectFail(async () => send([await commit(thesis, 2, claude, { rebalance: {} }, '{"v":3}')], [claude]), /WrongJournalEntry/);
  send([await commit(thesis, 2, claude, { rebalance: {} }, '{"v":3}', { prev: 1, stop: { market: M.BTC, price: new BN(90_000e6), above: false } })], [claude]);
  setTime(T0 + 110);
  const p2 = prices(T0 + 110, { SOL: 200, BTC: 100_000, NVDA: 150 });
  // turnover cap 60%: flipping BTC trades $30k > $6k
  await expectFail(async () => send([await rebalance(thesis, 2, claude, [{ market: M.BTC, qty: -BTC_QTY }, ...keep.slice(1)], p2)], [claude]), /TurnoverExceeded/);
  send([await rebalance(thesis, 2, claude, [{ market: M.BTC, qty: BTC_QTY }, { market: M.NVDA, qty: 30e6 }, { market: M.SOL, qty: SOL_QTY }], p2)], [claude]);
  assert.equal(fetchAcc<{ superseded: boolean }>("journalEntry", entryPda(thesis, 1)).superseded, true);
});

test("launch pm-AMM market owned by program PDA; LP + YES bet; creator fees", async () => {
  const MARKET_ID = 424242;
  const accs = launchMarketAccounts(thesis, MARKET_ID, mint);
  send(
    [
      createAssociatedTokenAccountIdempotentInstruction(creator.publicKey, ata(mktAuthPda(thesis)), mktAuthPda(thesis), mint),
      await program.methods.launchMarket(new BN(MARKET_ID)).accountsPartial({ payer: creator.publicKey, ...accs }).instruction(),
    ],
    [creator],
  );
  pmMarket = accs.pmMarket;
  assert.ok(decodeMarket(pmMarket).authority.equals(mktAuthPda(thesis)), "market authority must be the program PDA");
  await expectFail(
    async () => send([await program.methods.launchMarket(new BN(MARKET_ID + 1)).accountsPartial({ payer: creator.publicKey, ...launchMarketAccounts(thesis, MARKET_ID + 1, mint) }).instruction()], [creator]),
    /MarketAlreadyLaunched/,
  );

  send([await pm.ix.depositLiquidity({ signer: creator.publicKey, market: pmMarket, amount: 500_000_000 })], [creator]);
  assert.ok(Math.abs(pmYesPrice(decodeMarket(pmMarket)) - 0.5) < 0.01);
  const yesAta = getAssociatedTokenAddressSync(pm.yesMint(pmMarket), bettor.publicKey);
  send(
    [
      createAssociatedTokenAccountIdempotentInstruction(bettor.publicKey, yesAta, bettor.publicKey, pm.yesMint(pmMarket)),
      createAssociatedTokenAccountIdempotentInstruction(bettor.publicKey, getAssociatedTokenAddressSync(pm.noMint(pmMarket), bettor.publicKey), bettor.publicKey, pm.noMint(pmMarket)),
      await pm.ix.swap({ signer: bettor.publicKey, market: pmMarket, direction: "usdcToYes", amountIn: 100_000_000, minOutput: 1, creatorAuthority: mktAuthPda(thesis) }),
    ],
    [bettor],
  );
  const p1 = pmYesPrice(decodeMarket(pmMarket));
  assert.ok(p1 > 0.5 && p1 < 0.9, `YES price moved up: ${p1}`);
  assert.equal(tokenBal(ata(mktAuthPda(thesis))), 1_000_000n);
  const before = tokenBal(ata(creator.publicKey));
  send([await program.methods.claimCreatorFees().accountsPartial({ config: configPda(), thesis, mktAuth: mktAuthPda(thesis), feeAta: ata(mktAuthPda(thesis)), creatorAta: ata(creator.publicKey) }).instruction()], [rando]);
  assert.equal(tokenBal(ata(creator.publicKey)) - before, 1_000_000n);
});

test("settle: freeze window, key rotation, first-print rule, resolves YES, desk record, payout", async () => {
  await expectFail(async () => send([await settleIx(thesis, [], { pm: pmMarket })], [rando]), /ThesisNotEnded/);

  // final 10% of horizon: may only shrink legs
  const FREEZE = END - (END - T0) / 10;
  setTime(FREEZE + 60);
  send([await commit(thesis, 3, claude, { rebalance: {} }, '{"v":4}', { stop: { market: M.BTC, price: new BN(90_000e6), above: false } })], [claude]);
  setTime(FREEZE + 70);
  const fp = prices(FREEZE + 70, { SOL: 200, BTC: 100_000, NVDA: 150 });
  await expectFail(
    async () => send([await rebalance(thesis, 3, claude, [{ market: M.BTC, qty: BTC_QTY * 2 }, { market: M.NVDA, qty: 30e6 }, { market: M.SOL, qty: SOL_QTY }], fp)], [claude]),
    /FreezeWindow/,
  );
  send([await rebalance(thesis, 3, claude, [{ market: M.BTC, qty: BTC_QTY }, { market: M.NVDA, qty: 30e6 }, { market: M.SOL, qty: SOL_QTY }], fp)], [claude]);

  // rotating a desk key revokes the old key everywhere
  const claude2 = Keypair.generate();
  const upd = (k: PublicKey) => program.methods.updateDesk(k, true).accountsPartial({ admin: admin.publicKey, config: configPda(), desk: deskPda(0) }).instruction();
  send([await upd(claude2.publicKey)], [admin]);
  await expectFail(async () => send([await commit(thesis, 4, claude, { hold: {} }, "{}")], [claude]), /NotAgent/);
  // pausing a desk stops it trading
  const pause = await program.methods.updateDesk(claude.publicKey, false).accountsPartial({ admin: admin.publicKey, config: configPda(), desk: deskPda(0) }).instruction();
  send([pause], [admin]);
  await expectFail(async () => send([await commit(thesis, 4, claude, { hold: {} }, "{}")], [claude]), /BadDesk/);
  send([await upd(claude.publicKey)], [admin]);

  setTime(END + 10);
  await expectFail(async () => send([await commit(thesis, 4, claude, { rebalance: {} }, "{}")], [claude]), /ThesisEnded/);
  await expectFail(async () => send([await settleIx(thesis, fp, { pm: pmMarket })], [rando]), /PriceOutsideWindow/);
  const late = [price(FEEDS.SOL, 150, END + 900, END + 899), price(FEEDS.BTC, 110_000, END + 5, END - 1), price(FEEDS.NVDA, 165, END + 5, END - 1)];
  await expectFail(async () => send([await settleIx(thesis, late, { pm: pmMarket })], [rando]), /PriceOutsideWindow/);
  await expectFail(async () => send([await settleIx(thesis, late, { pm: pmMarket, admin })], [admin]), /FallbackNotAllowed/);

  // BTC +10%, NVDA +10% (its first print 2 days later still counts), SOL flat
  const s = [price(FEEDS.SOL, 200, END + 5, END - 1), price(FEEDS.BTC, 110_000, END + 5, END - 2), price(FEEDS.NVDA, 165, END + 2 * 86_400, END - 3 * 3600)];
  send([await settleIx(thesis, s, { pm: pmMarket })], [rando]);
  const t = fetchAcc<{ status: object; outcome: number; excessBps: BN }>("thesis", thesis);
  assert.deepEqual(t.status, { settled: {} });
  assert.equal(t.outcome, 1);
  assert.ok(t.excessBps.gt(new BN(1_900)));
  const m = decodeMarket(pmMarket);
  assert.equal(m.resolved, true);
  assert.equal(m.winningSide, 1);

  // desk 0 record: 1 settled, 1 hit, Brier (0.65 - 1)^2 = 0.1225 -> 1225
  const d = fetchAcc<{ settled: number; hits: number; brierSum: BN }>("desk", deskPda(0));
  assert.equal(d.settled, 1);
  assert.equal(d.hits, 1);
  assert.equal(dec(d.brierSum), "1225");

  const before = tokenBal(ata(bettor.publicKey));
  send([await pm.ix.claimWinnings({ signer: bettor.publicKey, market: pmMarket })], [bettor]);
  assert.ok(tokenBal(ata(bettor.publicKey)) - before > 100_000_000n);
});

// ---------------------------------------------------------- committed stop
test("anyone can execute a crossed stop; the book flattens at oracle marks", async () => {
  const t0 = nowTs() + 100;
  setTime(t0);
  const th = thesisPda(1);
  send([await program.methods.createThesis("Stop demo", "Long BTC", params(t0 + 86_400, { bench: BENCH_CASH, target: 0 }), 1).accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, desk: deskPda(1), thesis: th }).instruction()], [creator]);
  send([await commit(th, 0, qwen, { deploy: {} }, "{}", { stop: { market: M.BTC, price: new BN(95_000e6), above: false } })], [qwen]);
  setTime(t0 + 5);
  send([await rebalance(th, 0, qwen, [{ market: M.BTC, qty: 0.1e6 }], prices(t0 + 5, { BTC: 100_000 }))], [qwen]);

  const trig = (accs: PublicKey[]) => program.methods.triggerStop().accountsPartial({ config: configPda(), thesis: th }).remainingAccounts(accs.map(ro)).instruction();
  setTime(t0 + 60);
  await expectFail(async () => send([await trig(prices(t0 + 60, { BTC: 96_000 }))], [rando]), /StopNotHit/);
  send([await trig(prices(t0 + 60, { BTC: 94_000 }))], [rando]);
  const t = fetchAcc<{ legCount: number; cash: BN; stopsTriggered: number; stop: Stop }>("thesis", th);
  assert.equal(t.legCount, 0);
  assert.equal(t.stopsTriggered, 1);
  assert.equal(t.stop, null);
  // lost 0.1 BTC * $6000 = $600 plus fees
  assert.ok(t.cash.lt(new BN(9_400e6)) && t.cash.gt(new BN(9_390e6)), `cash ${t.cash}`);
  await expectFail(async () => send([await trig(prices(t0 + 60, { BTC: 90_000 }))], [rando]), /NoStop/);
});

// ---------------------------------------------------------- model arena
test("arena: two desks, group market 'which AI wins', resolved by program PDA", async () => {
  const t0 = nowTs() + 100;
  setTime(t0);
  const end = t0 + 3 * 86_400;
  const arena = arenaPda(0);
  const treasuryBefore = svm.getBalance(treasury)!;
  send(
    [
      await program.methods
        .createArena("Arena: AI power crunch", "Power, not chips, bottlenecks AI", params(end, { bench: M.SOL, target: 0 }), Buffer.from([0, 1]))
        .accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, arena })
        .remainingAccounts([deskPda(0), deskPda(1)].map(ro))
        .instruction(),
    ],
    [creator],
  );
  assert.equal(svm.getBalance(treasury)! - treasuryBefore, BigInt(2 * FEE), "fee per desk");

  const tA = thesisPda(2), tB = thesisPda(3);
  for (const [slotIx, th] of [[0, tA], [1, tB]] as const) {
    send([await program.methods.joinArena(slotIx).accountsPartial({ payer: rando.publicKey, config: configPda(), arena, thesis: th }).instruction()], [rando]);
  }
  await expectFail(async () => send([await program.methods.joinArena(0).accountsPartial({ payer: rando.publicKey, config: configPda(), arena, thesis: thesisPda(4) }).instruction()], [rando]), /SlotTaken/);
  assert.equal(fetchAcc<{ desk: number }>("thesis", tA).desk, 0);
  assert.equal(fetchAcc<{ desk: number }>("thesis", tB).desk, 1);

  // group market + legs
  const GROUP = 77, LEGS = [9001, 9002];
  send([createAssociatedTokenAccountIdempotentInstruction(creator.publicKey, ata(arenaAuthPda(arena)), arenaAuthPda(arena), mint)], [creator]);
  send([await program.methods.launchArenaGroup(new BN(GROUP)).accountsPartial({ payer: creator.publicKey, arena, arenaAuth: arenaAuthPda(arena), groupMarket: pmGroupPda(GROUP) }).instruction()], [creator]);
  for (const s of [0, 1]) {
    send([await program.methods.addArenaLeg(s, new BN(LEGS[s])).accountsPartial({ payer: creator.publicKey, ...arenaLegAccounts(arena, GROUP, s, LEGS[s], mint) }).instruction()], [creator]);
  }
  const legs = LEGS.map((id) => arenaLegAccounts(arena, GROUP, 0, id, mint).pmMarket);
  assert.ok(decodeMarket(legs[0]).authority.equals(arenaAuthPda(arena)));
  assert.equal(fetchAcc<{ legsAttached: number }>("arena", arena).legsAttached, 2);

  // a bettor backs Qwen (leg 1)
  for (const l of legs) send([await pm.ix.depositLiquidity({ signer: creator.publicKey, market: l, amount: 200_000_000 })], [creator]);
  const yes1 = getAssociatedTokenAddressSync(pm.yesMint(legs[1]), bettor.publicKey);
  send(
    [
      createAssociatedTokenAccountIdempotentInstruction(bettor.publicKey, yes1, bettor.publicKey, pm.yesMint(legs[1])),
      createAssociatedTokenAccountIdempotentInstruction(bettor.publicKey, getAssociatedTokenAddressSync(pm.noMint(legs[1]), bettor.publicKey), bettor.publicKey, pm.noMint(legs[1])),
      await pm.ix.swap({ signer: bettor.publicKey, market: legs[1], direction: "usdcToYes", amountIn: 50_000_000, minOutput: 1, creatorAuthority: arenaAuthPda(arena) }),
    ],
    [bettor],
  );

  // 1% of the bet went to the arena PDA; the creator can sweep it
  const fees0 = tokenBal(ata(creator.publicKey));
  send([await program.methods.claimArenaFees().accountsPartial({ config: configPda(), arena, arenaAuth: arenaAuthPda(arena), feeAta: ata(arenaAuthPda(arena)), creatorAta: ata(creator.publicKey) }).instruction()], [rando]);
  assert.equal(tokenBal(ata(creator.publicKey)) - fees0, 500_000n);

  // books: Claude long BTC, Qwen long NVDA
  send([await commit(tA, 0, claude, { deploy: {} }, "{}", { conf: 5_000 })], [claude]);
  send([await commit(tB, 0, qwen, { deploy: {} }, "{}", { conf: 7_000 })], [qwen]);
  setTime(t0 + 10);
  const p = prices(t0 + 10, { SOL: 200, BTC: 100_000, NVDA: 150 });
  send([await rebalance(tA, 0, claude, [{ market: M.BTC, qty: 0.1e6 }], p)], [claude]);
  send([await rebalance(tB, 0, qwen, [{ market: M.NVDA, qty: 60e6 }], p)], [qwen]);

  const settleArena = () =>
    program.methods
      .settleArena()
      .accountsPartial({ arena, arenaAuth: arenaAuthPda(arena), groupMarket: pmGroupPda(GROUP), pmAmmProgram: PM_AMM_ID })
      .remainingAccounts([tA, tB].map(ro))
      .instruction();
  setTime(end + 10);
  await expectFail(async () => send([await settleArena()], [rando]), /ArenaNotSettled/);

  // end: BTC -5%, NVDA +8%, SOL flat -> Qwen wins
  const s = [price(FEEDS.SOL, 200, end + 2, end - 1), price(FEEDS.BTC, 95_000, end + 2, end - 1), price(FEEDS.NVDA, 162, end + 2, end - 1)];
  send([await settleIx(tA, s)], [rando]);
  send([await settleIx(tB, s)], [rando]);
  send([await settleArena()], [rando]);
  const a = fetchAcc<{ settled: boolean; winner: number }>("arena", arena);
  assert.equal(a.settled, true);
  assert.equal(a.winner, 1);

  // cascade leg resolution (permissionless on pm-AMM); the Qwen backer is paid
  for (const [i, l] of legs.entries()) send([await pm.ix.resolveGroupLeg({ group: pmGroupPda(GROUP), market: l, legIndex: i })], [rando]);
  assert.equal(decodeMarket(legs[1]).winningSide, 1);
  assert.equal(decodeMarket(legs[0]).winningSide, 2);
  const before = tokenBal(ata(bettor.publicKey));
  send([await pm.ix.claimWinnings({ signer: bettor.publicKey, market: legs[1] })], [bettor]);
  assert.ok(tokenBal(ata(bettor.publicKey)) - before > 50_000_000n);

  // calibration: Qwen said 70% and hit -> 900; Claude said 50% and missed -> 2500 (+1225 earlier)
  assert.equal(dec(fetchAcc<{ brierSum: BN }>("desk", deskPda(1)).brierSum), "900");
  assert.equal(dec(fetchAcc<{ brierSum: BN }>("desk", deskPda(0)).brierSum), String(1225 + 2500));
  await expectFail(async () => send([await settleArena()], [rando]), /ArenaSettled/);
});

// ---------------------------------------------------------- stuck feed fallback
test("stuck feed: only the admin can settle, only after the grace period, at entry marks", async () => {
  const now = nowTs() + 100;
  setTime(now);
  const id = Number(fetchAcc<{ thesisCount: BN }>("config", configPda()).thesisCount);
  const th = thesisPda(id);
  const end = now + 2 * 3600;
  send(
    [
      await program.methods
        .createThesis("Cash beater", "Long NVDA beats cash", params(end, { bench: BENCH_CASH, target: 100, lev: 20_000, legs: 2 }), 0)
        .accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, desk: deskPda(0), thesis: th })
        .instruction(),
    ],
    [creator],
  );
  send([await commit(th, 0, claude, { deploy: {} }, "{}")], [claude]);
  setTime(now + 10);
  send([await rebalance(th, 0, claude, [{ market: M.NVDA, qty: 50e6 }], prices(now + 10, { NVDA: 150 }))], [claude]);
  setTime(end + 60);
  await expectFail(async () => send([await settleIx(th, [])], [rando]), /NoClosePrint/);
  await expectFail(async () => send([await settleIx(th, [], { admin })], [admin]), /FallbackNotAllowed/);
  await expectFail(async () => send([await settleIx(th, [], { admin: rando })], [rando]), /FallbackNotAllowed/);
  setTime(end + 7 * 86_400 + 1);
  send([await settleIx(th, [], { admin })], [admin]);
  const t = fetchAcc<{ status: object; outcome: number; excessBps: BN }>("thesis", th);
  assert.deepEqual(t.status, { settled: {} });
  assert.equal(t.outcome, 2);
  assert.ok(t.excessBps.lt(new BN(0)));
});

// ---------------------------------------------------------- recorded closing prints
test("record_close: earliest print wins, exact first print is final, late prints need admin; settle from it", async () => {
  const cfg = fetchAcc<{ thesisCount: BN }>("config", configPda());
  const id = cfg.thesisCount.toNumber();
  const th = thesisPda(id);
  const t0 = nowTs() + 100;
  setTime(t0);
  const end = t0 + 3_600;
  send([await program.methods.createThesis("Close demo", "Long BTC", params(end, { bench: BENCH_CASH, target: 0 }), 1).accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, desk: deskPda(1), thesis: th }).instruction()], [creator]);
  send([await commit(th, 0, qwen, { deploy: {} }, "{}")], [qwen]);
  setTime(t0 + 5);
  send([await rebalance(th, 0, qwen, [{ market: M.BTC, qty: 0.1e6 }], prices(t0 + 5, { BTC: 100_000 }))], [qwen]);

  const rec = (accs: PublicKey[], signer: Keypair = rando, asAdmin = false) =>
    program.methods
      .recordClose()
      .accountsPartial({ payer: signer.publicKey, config: configPda(), thesis: th, close: closePda(th), admin: asAdmin ? signer.publicKey : null })
      .remainingAccounts(accs.map(ro))
      .instruction();
  const btc = (usd: number, pub: number, prev: number) => price(FEEDS.BTC, usd, pub, prev);
  type Close = { price: BN[]; publishTime: BN[]; exact: boolean[] };

  await expectFail(async () => send([await rec([btc(101_000, t0 + 10, t0)])], [rando]), /ThesisNotEnded/);
  setTime(end + 60);
  // A later (non-first) print is recorded first...
  send([await rec([btc(103_000, end + 40, end + 20)])], [rando]);
  let c = fetchAcc<Close>("closePrices", closePda(th));
  assert.equal(c.publishTime[M.BTC].toNumber(), end + 40);
  assert.equal(c.exact[M.BTC], false);
  // ...an earlier one replaces it, and the provably-first print is final.
  send([await rec([btc(101_000, end + 10, end - 5)])], [rando]);
  send([await rec([btc(99_000, end + 30, end + 10)])], [rando]);
  c = fetchAcc<Close>("closePrices", closePda(th));
  assert.equal(c.publishTime[M.BTC].toNumber(), end + 10);
  assert.equal(c.exact[M.BTC], true);
  assert.equal(c.price[M.BTC].toNumber(), 101_000e6);
  // Prints far after the deadline are admin-only.
  setTime(end + 3_600);
  await expectFail(async () => send([await rec([btc(120_000, end + 3_000, end + 2_990)])], [rando]), /CloseTooLate/);

  // Settle with no live oracle accounts: uses the recorded first print.
  await expectFail(async () => send([await settleIx(th, [])], [rando]), /NoClosePrint/);
  send([await settleIx(th, [], { close: true })], [rando]);
  const t = fetchAcc<{ status: object; finalNav: BN; outcome: number }>("thesis", th);
  assert.deepEqual(t.status, { settled: {} });
  // +0.1 BTC * $1,000 minus 5 bps taker fees on entry and exit
  assert.ok(t.finalNav.gt(new BN(10_085e6)) && t.finalNav.lt(new BN(10_100e6)), `final nav ${t.finalNav}`);
  assert.equal(t.outcome, 1);
});

// ---------------------------------------------------------- copy trading
test("copy trading: copy a live book, follow its trades exactly, close at marks or at settlement", async () => {
  const cfg = fetchAcc<{ thesisCount: BN }>("config", configPda());
  const th = thesisPda(cfg.thesisCount.toNumber());
  const t0 = nowTs() + 100;
  setTime(t0);
  const end = t0 + 86_400;
  send([await program.methods.createThesis("Copy demo", "BTC over SOL", params(end, { bench: BENCH_CASH, target: 0 }), 1).accountsPartial({ creator: creator.publicKey, config: configPda(), treasury, desk: deskPda(1), thesis: th }).instruction()], [creator]);

  const copyIx = async (owner: Keypair, sizeUsd: number, accs: PublicKey[]) => {
    const book = svm.getAccount(copyBookPda(th));
    const n = book ? fetchAcc<{ count: number }>("copyBook", copyBookPda(th)).count : 0;
    return program.methods
      .copyBook(new BN(Math.round(sizeUsd * 1e6)))
      .accountsPartial({ owner: owner.publicKey, config: configPda(), thesis: th, copybook: copyBookPda(th), position: copyPositionPda(th, n), copier: copierPda(owner.publicKey) })
      .remainingAccounts(accs.map(ro))
      .instruction();
  };
  const closeIx = (signer: Keypair, index: number, owner: PublicKey, accs: PublicKey[] = []) =>
    program.methods
      .closeCopy()
      .accountsPartial({ signer: signer.publicKey, config: configPda(), thesis: th, copybook: copyBookPda(th), position: copyPositionPda(th, index), copier: copierPda(owner) })
      .remainingAccounts(accs.map(ro))
      .instruction();
  type Pos = { owner: PublicKey; index: number; size: BN; net: BN; entryNav: BN; entryRebalance: number; closed: boolean; exitValue: BN };
  type Book = { count: number; open: number; openSize: BN; closedPnl: BN };
  type Cop = { copies: number; closed: number; wins: number; pnlSum: BN; recent: PublicKey[] };
  const pos = (i: number) => fetchAcc<Pos>("copyPosition", copyPositionPda(th, i));
  const big = (b: BN) => BigInt(dec(b));

  // Nothing to copy before the desk deploys.
  await expectFail(async () => send([await copyIx(bettor, 1_000, prices(t0, { BTC: 100_000, SOL: 200 }))], [bettor]), /WrongStatus/);

  // Desk deploys: long 0.1 BTC ($10k), short 25 SOL ($5k).
  send([await commit(th, 0, qwen, { deploy: {} }, "{}")], [qwen]);
  setTime(t0 + 5);
  send([await rebalance(th, 0, qwen, [{ market: M.BTC, qty: 0.1e6 }, { market: M.SOL, qty: -25e6 }], prices(t0 + 5, { BTC: 100_000, SOL: 200 }))], [qwen]);

  setTime(t0 + 10);
  const p10 = prices(t0 + 10, { BTC: 100_000, SOL: 200 });
  await expectFail(async () => send([await copyIx(bettor, 5, p10)], [bettor]), /BadCopySize/);
  await expectFail(async () => send([await copyIx(bettor, 2_000_000, p10)], [bettor]), /BadCopySize/);
  await expectFail(async () => send([await copyIx(bettor, 1_000, p10.slice(0, 1))], [bettor]), /MissingPrice/);
  await expectFail(async () => send([await copyIx(bettor, 1_000, prices(t0 - 60, { BTC: 100_000, SOL: 200 }))], [bettor]), /StalePrice/);
  // A fake (non-Pyth) price account is rejected.
  const fake = Keypair.generate().publicKey;
  svm.setAccount(fake, { lamports: 2_000_000, data: Buffer.from(svm.getAccount(p10[0])!.data), owner: SystemProgram.programId, executable: false });
  await expectFail(async () => send([await copyIx(bettor, 1_000, [fake, p10[1]])], [bettor]), /BadOracleAccount/);

  send([await copyIx(bettor, 1_000, p10)], [bettor]);
  send([await copyIx(rando, 2_000, p10)], [rando]);

  // Entry: NAV $10,000 - $7.50 fee = $9,992.50, gross $15,000 -> copy fee = size * 15000/9992.5 * 5 bps.
  const entryNav = 9_992_500_000n;
  const p0 = pos(0);
  assert.ok(p0.owner.equals(bettor.publicKey));
  assert.equal(big(p0.entryNav), entryNav);
  assert.equal(big(p0.size), 1_000_000_000n);
  assert.equal(big(p0.net), 1_000_000_000n - (1_000_000_000n * 15_000_000_000n * 5n) / (entryNav * 10_000n));
  assert.equal(p0.entryRebalance, 1);
  let book = fetchAcc<Book>("copyBook", copyBookPda(th));
  assert.equal(book.count, 2);
  assert.equal(book.open, 2);
  assert.equal(big(book.openSize), 3_000_000_000n);
  assert.equal(fetchAcc<Cop>("copier", copierPda(bettor.publicKey)).copies, 1);

  // BTC +10%: the book makes $1,000 (+10% of NAV); each copy makes the same %.
  setTime(t0 + 100);
  const p100 = prices(t0 + 100, { BTC: 110_000, SOL: 200 });
  await expectFail(async () => send([await closeIx(rando, 0, bettor.publicKey, p100)], [rando]), /NotCopyOwner/);
  send([await closeIx(bettor, 0, bettor.publicKey, p100)], [bettor]);
  const navNow = entryNav + 1_000_000_000n;
  const gross = 11_000_000_000n + 5_000_000_000n;
  const v = (big(p0.net) * navNow) / entryNav;
  const exit = v - (v * gross * 5n) / (navNow * 10_000n);
  const c0 = pos(0);
  assert.equal(c0.closed, true);
  assert.equal(big(c0.exitValue), exit);
  assert.ok(exit > 1_098_000_000n && exit < 1_100_000_000n, `exit ${exit}`); // +10% minus ~$1.50 of fees
  await expectFail(async () => send([await closeIx(bettor, 0, bettor.publicKey, p100)], [bettor]), /CopyClosed/);
  const cb = fetchAcc<Cop>("copier", copierPda(bettor.publicKey));
  assert.equal(cb.closed, 1);
  assert.equal(cb.wins, 1);
  assert.equal(big(cb.pnlSum), exit - 1_000_000_000n);
  assert.ok(cb.recent[0].equals(copyPositionPda(th, 0)));

  // The desk trades again (drops the SOL short). The open copy follows with no action of its own.
  send([await commit(th, 1, qwen, { rebalance: {} }, "{}")], [qwen]);
  setTime(t0 + 110);
  send([await rebalance(th, 1, qwen, [{ market: M.BTC, qty: 0.1e6 }], prices(t0 + 110, { BTC: 110_000, SOL: 200 }))], [qwen]);

  // After the deadline nobody can open a copy, and an open copy waits for the settlement print.
  setTime(end + 60);
  await expectFail(async () => send([await copyIx(bettor, 1_000, prices(end + 60, { BTC: 110_000 }))], [bettor]), /ThesisEnded/);
  await expectFail(async () => send([await closeIx(rando, 1, rando.publicKey, prices(end + 60, { BTC: 110_000 }))], [rando]), /AwaitingSettlement/);

  // BTC ends at 120k. Settle, then anyone may finalize the copy at the settled NAV.
  send([await settleIx(th, [price(FEEDS.BTC, 120_000, end + 5, end - 1)])], [rando]);
  const t = fetchAcc<{ finalNav: BN; initialNav: BN }>("thesis", th);
  const p1 = pos(1);
  send([await closeIx(bettor, 1, rando.publicKey)], [bettor]);
  const expected = (big(p1.net) * big(t.finalNav)) / big(p1.entryNav);
  assert.equal(big(pos(1).exitValue), expected);
  // Copy return equals the book's return since the copy opened (minus the copy's entry fee).
  const bookRet = Number(big(t.finalNav)) / Number(entryNav);
  const copyRet = Number(expected) / Number(big(p1.size));
  assert.ok(Math.abs(copyRet - bookRet) < 0.001, `copy ${copyRet} vs book ${bookRet}`);
  const cr = fetchAcc<Cop>("copier", copierPda(rando.publicKey));
  assert.equal(cr.closed, 1);
  assert.equal(cr.wins, 1);
  book = fetchAcc<Book>("copyBook", copyBookPda(th));
  assert.equal(book.open, 0);
  assert.equal(big(book.openSize), 0n);
  assert.equal(big(book.closedPnl), exit - 1_000_000_000n + (expected - 2_000_000_000n));
});
