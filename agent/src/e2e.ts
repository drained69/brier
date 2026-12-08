/**
 * Devnet end-to-end check of the bettor flow, with a throwaway test wallet and test mUSDC.
 * Uses the same pm-AMM SDK calls as the web app.
 *
 *   tsx src/e2e.ts bet   --thesis 0 --arena 0   # fund, faucet, buy YES + NO, back every arena desk
 *   tsx src/e2e.ts claim --thesis 0 --arena 0   # after settlement: claim winnings, check payout
 *
 * The test wallet is kept at E2E_KEYPAIR (default ../.run/e2e-wallet.json).
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { AnchorProvider, PM_AMM_ID, PM_BUY_SLIPPAGE, Wallet, arenaPda, fixedStr, pmBuyIxs, pmYesPrice, quotePmBuy, thesisPda, type PmLike } from "@thesis-desk/client";
import { Chain } from "./chain.js";
import { env } from "./env.js";

const { PmAmmClient } = createRequire(import.meta.url)("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";

const { positionals, values: a } = parseArgs({
  allowPositionals: true,
  options: { thesis: { type: "string" }, arena: { type: "string" }, amount: { type: "string", default: "10" } },
});
const phase = positionals[0];
if (phase !== "bet" && phase !== "claim") throw new Error("usage: e2e.ts bet|claim --thesis N --arena N");

const path = process.env.E2E_KEYPAIR ?? new URL("../../.run/e2e-wallet.json", import.meta.url).pathname;
if (!existsSync(path)) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(Array.from(Keypair.generate().secretKey)), { mode: 0o600 });
}
const tester = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
const admin = new Chain(env.adminKeypair());
const conn = admin.connection;
const provider = new AnchorProvider(conn, new Wallet(tester), { commitment: "confirmed" });
const pm = PmAmmClient.fromProvider(provider as never, PM_AMM_ID, env.collateralMint);
const usdcAta = getAssociatedTokenAddressSync(env.collateralMint, tester.publicKey);

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
  if (!ok) failures++;
};
const usdc = async () => Number((await getAccount(conn, usdcAta).catch(() => null))?.amount ?? 0n) / 1e6;
const tokens = async (mint: PublicKey) =>
  Number((await getAccount(conn, getAssociatedTokenAddressSync(mint, tester.publicKey)).catch(() => null))?.amount ?? 0n) / 1e6;
const amt = Number(a.amount);
/** Same path as the web app's buy buttons: quote by simulating the swap, then send with 2% tolerance. */
async function buy(market: PublicKey, side: "yes" | "no", amount: number) {
  const m = (await pm.fetchMarket(market))!;
  const b = { market, signer: tester.publicKey, side, amountIn: Math.round(amount * 1e6), collateral: m.collateralMint, creatorAuthority: m.authority };
  const q = await quotePmBuy(conn, pm as unknown as PmLike, b);
  if (!q.ok) throw new Error(`quote ${side}: ${q.error}`);
  await provider.sendAndConfirm(new Transaction().add(...(await pmBuyIxs(pm as unknown as PmLike, b, q.quote.out * (1 - PM_BUY_SLIPPAGE)))));
  return q.quote;
}

console.log(`test wallet ${tester.publicKey.toBase58()}`);
const thesis = a.thesis !== undefined ? await admin.program.account.thesis.fetch(thesisPda(Number(a.thesis))) : null;
const arena = a.arena !== undefined ? await admin.program.account.arena.fetch(arenaPda(Number(a.arena))) : null;

if (phase === "bet") {
  // 1. Gas for the test wallet.
  if ((await conn.getBalance(tester.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: admin.signer.publicKey, toPubkey: tester.publicKey, lamports: 0.2 * LAMPORTS_PER_SOL }));
    await sendAndConfirmTransaction(conn, tx, [admin.signer]);
  }
  check((await conn.getBalance(tester.publicKey)) > 0, "test wallet has SOL for fees");

  // 2. Faucet (same endpoint as the site's "Get 1,000 test mUSDC" button).
  const before = await usdc();
  if (before < 100) {
    const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: tester.publicKey.toBase58() }) });
    check(r.ok, `faucet responded ${r.status}`);
    for (let i = 0; i < 20 && (await usdc()) <= before; i++) await new Promise((res) => setTimeout(res, 3000));
    check((await usdc()) > before, `faucet credited mUSDC (${before} -> ${await usdc()})`);
  } else console.log(`(faucet skipped: wallet already holds ${before} mUSDC; the faucet rate-limits repeat requests)`);

  // 3. Thesis market: buy YES and NO, the "Back the agent" / "Fade it" buttons.
  if (thesis) {
    check(!thesis.pmMarket.equals(PublicKey.default), `thesis #${a.thesis} has a pm-AMM market`);
    const m0 = (await pm.fetchMarket(thesis.pmMarket))!;
    const p0 = pmYesPrice(m0);
    for (const side of ["yes", "no"] as const) {
      const m = (await pm.fetchMarket(thesis.pmMarket))!;
      const mint = side === "yes" ? m.yesMint : m.noMint;
      const held = await tokens(mint);
      const cash = await usdc();
      await buy(thesis.pmMarket, side, amt);
      check((await tokens(mint)) > held && (await usdc()) < cash, `bought ${side.toUpperCase()} with ${amt} mUSDC (+${((await tokens(mint)) - held).toFixed(2)} ${side} tokens)`);
    }
    // Extra YES so the odds visibly move.
    await pm.send.swap(thesis.pmMarket, "usdcToYes", Math.round(amt * 1e6), 0);
    const p1 = pmYesPrice((await pm.fetchMarket(thesis.pmMarket))!);
    check(p1 > p0, `YES odds moved ${(p0 * 100).toFixed(1)}% -> ${(p1 * 100).toFixed(1)}%`);
  }

  // 4. Arena: back each desk ("Back" buttons on the arena page).
  if (arena) {
    check(!arena.groupMarket.equals(PublicKey.default), `arena #${a.arena} has a group market`);
    for (let slot = 0; slot < arena.deskCount; slot++) {
      const leg = arena.legMarkets[slot];
      const m = (await pm.fetchMarket(leg))!;
      const held = await tokens(m.yesMint);
      await buy(leg, "yes", amt * (slot + 1));
      check((await tokens(m.yesMint)) > held, `backed desk slot ${slot} with ${amt * (slot + 1)} mUSDC`);
    }
  }
} else {
  // Claims after settlement.
  const left = (end: number) => {
    const s = end - Math.floor(Date.now() / 1000);
    return s > 0 ? `deadline in ${(s / 3600).toFixed(1)} h` : `deadline passed ${Math.round(-s / 60)} min ago; the keeper settles it shortly`;
  };
  if (thesis && !("settled" in thesis.status)) {
    console.log(`WAIT  thesis #${a.thesis} not settled yet (${left(thesis.params.endTs.toNumber())}); rerun claim after that`);
  } else if (thesis) {
    check("settled" in thesis.status, `thesis #${a.thesis} settled (outcome ${thesis.outcome === 1 ? "YES" : thesis.outcome === 2 ? "NO" : "pending"})`);
    const m = (await pm.fetchMarket(thesis.pmMarket))!;
    const win = thesis.outcome === 1 ? m.yesMint : m.noMint;
    const owed = await tokens(win);
    if (owed === 0) console.log(`(no winning tokens left on thesis #${a.thesis}: already claimed, or this wallet bet the losing side)`);
    else {
      const cash = await usdc();
      await pm.send.claimWinnings(thesis.pmMarket);
      const got = (await usdc()) - cash;
      check(got > 0 && Math.abs(got - owed) < 0.01 * Math.max(owed, 1) + 0.01, `claimed ${got.toFixed(2)} mUSDC for ${owed.toFixed(2)} winning tokens`);
    }
  }
  if (arena && !arena.settled) {
    console.log(`WAIT  arena #${a.arena} not settled yet (${left(arena.params.endTs.toNumber())}); rerun claim after that`);
  } else if (arena) {
    const desks = await admin.desks((await admin.config()).deskCount);
    const winner = arena.winner < arena.deskCount ? fixedStr(desks[arena.desks[arena.winner]].name) : "none (cancelled)";
    check(arena.settled, `arena #${a.arena} settled (winner: ${winner})`);
    const cash = await usdc();
    const { legsClaimed } = await pm.flows.claimAllGroupWinnings({ legMarkets: arena.legMarkets.slice(0, arena.deskCount) });
    check(legsClaimed > 0 && (await usdc()) > cash, `claimed arena winnings (+${((await usdc()) - cash).toFixed(2)} mUSDC)`);
  }
}

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
