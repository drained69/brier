/**
 * Buying YES/NO on a pm-AMM market, quoted by the chain itself.
 *
 * The output of a pm-AMM swap depends on pool depth and time decay, so a min-output guessed from the
 * spot price is wrong on thin pools (and the swap reverts with SlippageExceeded). Instead we simulate
 * the exact swap with min-output 0, read the tokens it would deliver, and then send it with a small
 * tolerance below that real quote.
 */
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { pmYesPrice } from "./pm.js";

/** pm-AMM protocol DAO (receives half of every swap fee). Mirrors `PROTOCOL_DAO` in @pm-amm/sdk. */
export const PM_PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
/** Tolerance applied below a fresh on-chain quote when sending a buy. */
export const PM_BUY_SLIPPAGE = 0.02;

/** The parts of a `PmAmmClient` used here (works with readOnly and wallet-bound clients). */
export interface PmLike {
  yesMint(market: PublicKey): PublicKey;
  noMint(market: PublicKey): PublicKey;
  ix: { swap(p: { signer: PublicKey; market: PublicKey; direction: "usdcToYes" | "usdcToNo"; amountIn: number; minOutput: number; creatorAuthority?: PublicKey; collateralMint?: PublicKey }): Promise<TransactionInstruction> };
  program: { coder: { accounts: { decode(name: string, data: Buffer): unknown } } };
}

export interface PmBuy {
  market: PublicKey;
  signer: PublicKey;
  side: "yes" | "no";
  /** Collateral in, raw 6-dp units. */
  amountIn: number;
  collateral: PublicKey;
  /** Market authority (gets the creator half of the fee). */
  creatorAuthority: PublicKey;
}

/** Compute budget + idempotent ATAs + the swap. Safe to send even if every ATA already exists. */
export async function pmBuyIxs(pm: PmLike, b: PmBuy, minOutput: number): Promise<TransactionInstruction[]> {
  const yesMint = pm.yesMint(b.market);
  const noMint = pm.noMint(b.market);
  const ataIx = (owner: PublicKey, mint: PublicKey, offCurve = false) =>
    createAssociatedTokenAccountIdempotentInstruction(b.signer, getAssociatedTokenAddressSync(mint, owner, offCurve), owner, mint);
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), // pm-AMM swaps use ~480k CUs
    ataIx(b.signer, b.collateral),
    ataIx(b.signer, yesMint),
    ataIx(b.signer, noMint),
    ataIx(PM_PROTOCOL_DAO, b.collateral, true),
  ];
  if (!b.creatorAuthority.equals(b.signer)) ixs.push(ataIx(b.creatorAuthority, b.collateral, true));
  ixs.push(
    await pm.ix.swap({
      signer: b.signer,
      market: b.market,
      direction: b.side === "yes" ? "usdcToYes" : "usdcToNo",
      amountIn: Math.round(b.amountIn),
      minOutput: Math.max(0, Math.floor(minOutput)),
      creatorAuthority: b.creatorAuthority,
      collateralMint: b.collateral,
    }),
  );
  return ixs;
}

export type SimResult = { ok: true; accounts: (Buffer | null)[]; units?: number } | { ok: false; error: string };

/** Simulate instructions as `payer` without signing; optionally return post-state of `watch` accounts. */
export async function simulateIxs(connection: Connection, payer: PublicKey, ixs: TransactionInstruction[], watch: PublicKey[] = []): Promise<SimResult> {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
  const r = await connection.simulateTransaction(tx, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
    ...(watch.length ? { accounts: { encoding: "base64" as const, addresses: watch.map((w) => w.toBase58()) } } : {}),
  });
  if (r.value.err) return { ok: false, error: explainTxError(r.value.err, r.value.logs ?? []) };
  return {
    ok: true,
    units: r.value.unitsConsumed,
    accounts: (r.value.accounts ?? []).map((a) => (a ? Buffer.from(a.data[0], "base64") : null)),
  };
}

const tokenAmount = (data: Buffer | null | undefined) => (data && data.length >= 72 ? Number(data.readBigUInt64LE(64)) : 0);

export interface PmQuote {
  /** Shares received, raw 6-dp units. */
  out: number;
  /** Average price paid per share, fee included. */
  avgPrice: number;
  /** YES price before and after the trade. */
  yesBefore: number;
  yesAfter: number;
}

/** Exact quote for a buy, from a simulation of the real swap against current chain state. */
export async function quotePmBuy(connection: Connection, pm: PmLike, b: PmBuy): Promise<{ ok: true; quote: PmQuote } | { ok: false; error: string }> {
  const outAta = getAssociatedTokenAddressSync(b.side === "yes" ? pm.yesMint(b.market) : pm.noMint(b.market), b.signer);
  const [preAta, preMkt] = await connection.getMultipleAccountsInfo([outAta, b.market], "confirmed");
  if (!preMkt) return { ok: false, error: "Market account not found." };
  const sim = await simulateIxs(connection, b.signer, await pmBuyIxs(pm, b, 0), [outAta, b.market]);
  if (!sim.ok) return sim;
  const out = tokenAmount(sim.accounts[0]) - tokenAmount(preAta?.data as Buffer | undefined);
  if (out <= 0) return { ok: false, error: "This trade would return nothing. Try a larger amount." };
  const decode = (d: Buffer) => pm.program.coder.accounts.decode("market", d) as Parameters<typeof pmYesPrice>[0];
  const yesBefore = pmYesPrice(decode(preMkt.data as Buffer));
  const yesAfter = sim.accounts[1] ? pmYesPrice(decode(sim.accounts[1])) : yesBefore;
  return { ok: true, quote: { out, avgPrice: b.amountIn / out, yesBefore, yesAfter } };
}

const PM_ERRORS: Record<number, string> = {
  6000: "This market is already resolved.",
  6002: "This market has closed for trading.",
  6004: "The market doesn't have enough liquidity for this trade. Try a smaller amount or add liquidity.",
  6005: "The price moved before your trade landed. Try again.",
  6006: "Not enough tokens in your wallet for this.",
  6007: "The price moved before your trade landed. Try again.",
  6013: "Invalid amount.",
};

/** Turn a simulation/send error (and its logs) into one plain sentence. */
export function explainTxError(err: unknown, logs: string[] = []): string {
  const text = [typeof err === "string" ? err : err instanceof Error ? err.message : JSON.stringify(err), ...logs].join("\n");
  const elogs = (err as { logs?: string[] } | null)?.logs ?? [];
  const all = [text, ...elogs].join("\n");
  if (/user rejected|rejected the request|approval denied|declined/i.test(all)) return "Cancelled in your wallet.";
  if (/insufficient lamports|no record of a prior credit|InsufficientFundsForRent|insufficient funds for fee|InvalidAccountForFee|AccountNotFound/i.test(all))
    return "Not enough SOL in your wallet to pay network fees. Get some devnet SOL and try again.";
  if (/Program Tokenkeg.*failed: (custom program error: 0x1|insufficient funds)|Error: insufficient funds/i.test(all))
    return "Not enough tokens in your wallet for this amount.";
  if (/blockhash not found|block height exceeded|expired/i.test(all)) return "The transaction expired before it landed. Try again.";
  if (/Allocate: account Address .* already in use|already in use/i.test(all)) return "Someone else did the same thing at the same moment. Try again.";
  // Anchor error codes overlap between programs, so only map pm-AMM's when pm-AMM is the one failing.
  const isPm = /programs\/pm_amm\/|GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y failed/.test(all);
  const anchor = all.match(/Error Number: (\d+)\. Error Message: ([^\n]+?)\.?(\n|$)/);
  if (anchor) return (isPm && PM_ERRORS[Number(anchor[1])]) || `${anchor[2]}.`;
  const custom = all.match(/"Custom":\s*(\d+)/) ?? all.match(/custom program error: 0x([0-9a-f]+)/i);
  if (custom) {
    const code = custom[0].includes("0x") ? parseInt(custom[1], 16) : Number(custom[1]);
    if (isPm && PM_ERRORS[code]) return PM_ERRORS[code];
    return `Transaction rejected by the program (error ${code}).`;
  }
  const first = all.split("\n").map((l) => l.trim()).find((l) => l && l !== "{}" && l !== "undefined" && l !== "null");
  return first ? first.slice(0, 200) : "Something went wrong talking to Solana. Try again in a moment.";
}
