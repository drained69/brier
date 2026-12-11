/**
 * Devnet end-to-end check of copy trading against a live thesis, with a
 * throwaway wallet funded by the local Solana CLI wallet:
 *   copy -> read back -> value tracks the book -> close at marks -> copy again (left open).
 *
 *   RPC_URL=<rpc> npx tsx scripts/copy-e2e.ts <thesisId> [keypair-out-path]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, type Signer } from "@solana/web3.js";
import {
  AnchorProvider,
  Wallet,
  closeCopyIxs,
  configPda,
  copierPda,
  copyBookIxs,
  copyBookPda,
  copyValue,
  fetchCopies,
  getProgram,
  markBook,
  normFeedId,
  onchainPrices,
  thesisPda,
  toHex,
} from "../packages/client/src/index.ts";

const id = Number(process.argv[2]);
const kpPath = process.argv[3] ?? "copier-e2e.json";
const connection = new Connection(process.env.RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, "utf8"))));
const copier = existsSync(kpPath) ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(kpPath, "utf8")))) : Keypair.generate();
writeFileSync(kpPath, JSON.stringify(Array.from(copier.secretKey)));
const program = getProgram(new AnchorProvider(connection, new Wallet(copier), { commitment: "confirmed" }));
const thesis = thesisPda(id);
const usd = (micro: { toNumber(): number }) => micro.toNumber() / 1e6;
const ok = (cond: boolean, what: string) => {
  if (!cond) throw new Error(`FAIL: ${what}`);
  console.log(`ok - ${what}`);
};

async function navNow() {
  const [t, cfg] = await Promise.all([program.account.thesis.fetch(thesis), program.account.config.fetch(configPda())]);
  const legs = t.legs.slice(0, t.legCount).map((l) => ({ market: l.market, qty: l.qty.toNumber(), entryPrice: l.entryPrice.toNumber() }));
  const prices = await onchainPrices(connection, legs.map((l) => toHex(cfg.markets[l.market].feedId)));
  const b = markBook(t.cash.toNumber(), legs, (m) => {
    const p = prices.get(normFeedId(toHex(cfg.markets[m].feedId)));
    return p ? Math.round(p.usd * 1e6) : undefined;
  });
  return b.nav / 1e6;
}
/** Send and confirm by polling (many RPCs have no websocket subscriptions). */
async function sendTx(tx: Transaction, signers: Signer[]) {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = signers[0].publicKey;
  tx.sign(...signers);
  const sig = await connection.sendRawTransaction(tx.serialize());
  while ((await connection.getBlockHeight("confirmed")) <= lastValidBlockHeight) {
    const st = (await connection.getSignatureStatuses([sig])).value[0];
    if (st?.err) throw new Error(`tx ${sig} failed: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return sig;
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`tx ${sig} expired`);
}
const send = (ixs: Awaited<ReturnType<typeof copyBookIxs>>) => sendTx(new Transaction().add(...ixs), [copier]);
/** Sponsored Pyth accounts refresh every few seconds; retry the stale-price window. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= 8 || !/old \(max|StalePrice|stale/i.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 4_000));
    }
  }
}

console.log(`thesis #${id} ${thesis.toBase58()}  copier ${copier.publicKey.toBase58()}`);
if ((await connection.getBalance(copier.publicKey)) < 0.03 * LAMPORTS_PER_SOL) {
  await sendTx(new Transaction().add(SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: copier.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL })), [funder]);
}

const before = (await program.account.copyBook.fetchNullable(copyBookPda(thesis)))?.count ?? 0;
const sig1 = await retry(async () => send(await copyBookIxs(program, connection, thesis, copier.publicKey, 1_000)));
console.log("copy tx", sig1);
const { book, copies } = await fetchCopies(program, thesis);
const mine = copies.find((r) => r.c.owner.equals(copier.publicKey) && r.c.index === before)!;
ok(!!mine && book!.count === before + 1, `copy #${before} recorded in the book's copier index (count ${book!.count})`);
ok(usd(mine.c.size) === 1_000 && usd(mine.c.net) < 1_000 && usd(mine.c.net) > 998, `size $1,000, net after entry fee $${usd(mine.c.net).toFixed(4)}`);
const nav0 = await navNow();
ok(Math.abs(usd(mine.c.entryNav) / nav0 - 1) < 0.01, `entry NAV $${usd(mine.c.entryNav).toFixed(2)} matches the live mark $${nav0.toFixed(2)}`);

await new Promise((r) => setTimeout(r, 20_000));
const nav1 = await navNow();
const est = copyValue(usd(mine.c.net), usd(mine.c.entryNav), nav1);
const sig2 = await retry(async () => send(await closeCopyIxs(program, connection, thesis, mine.c.index, copier.publicKey)));
console.log("close tx", sig2);
const closed = await program.account.copyPosition.fetch(mine.pk);
ok(closed.closed, "copy closed");
ok(Math.abs(usd(closed.exitValue) - est) < 1.5, `exit $${usd(closed.exitValue).toFixed(4)} ≈ value marked off-chain $${est.toFixed(4)} minus exit fee`);
const rec = await program.account.copier.fetch(copierPda(copier.publicKey));
ok(rec.closed >= 1 && rec.copies >= 1, `copier record: ${rec.copies} copies, ${rec.closed} closed, PnL $${usd(rec.pnlSum).toFixed(4)}`);

const sig3 = await retry(async () => send(await copyBookIxs(program, connection, thesis, copier.publicKey, 1_000)));
console.log("second copy (left open)", sig3);
const after = await program.account.copyBook.fetch(copyBookPda(thesis));
ok(after.open >= 1 && after.count === before + 2, `book index: ${after.count} copies, ${after.open} open, $${usd(after.openSize)} following`);
console.log("PASS");
