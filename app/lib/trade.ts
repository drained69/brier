"use client";
import { Transaction, type Connection, type PublicKey, type TransactionInstruction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { AnchorProvider } from "@thesis-desk/client";
import { PM_BUY_SLIPPAGE, explainTxError, pmBuyIxs, quotePmBuy, simulateIxs, type PmBuy, type PmLike, type PmQuote } from "@thesis-desk/client";

/**
 * Simulate first, then ask the wallet to sign. A transaction that would fail never reaches the wallet
 * (no "Transaction failed simulation" popup); the user sees the reason in plain words instead.
 */
export async function sendIxs(provider: AnchorProvider, ixs: TransactionInstruction[]): Promise<string> {
  const payer = provider.wallet.publicKey;
  const sim = await simulateIxs(provider.connection, payer, ixs);
  if (!sim.ok) throw new Error(sim.error);
  try {
    return await provider.sendAndConfirm(new Transaction().add(...ixs));
  } catch (e) {
    throw new Error(explainTxError(e));
  }
}

/** Buy YES/NO at a fresh on-chain quote, with a small tolerance below it. Returns the quote used. */
export async function buyShares(provider: AnchorProvider, pm: PmLike, b: Omit<PmBuy, "signer">): Promise<PmQuote> {
  const buy = { ...b, signer: provider.wallet.publicKey };
  const q = await quotePmBuy(provider.connection, pm, buy);
  if (!q.ok) throw new Error(q.error);
  await sendIxs(provider, await pmBuyIxs(pm, buy, q.quote.out * (1 - PM_BUY_SLIPPAGE)));
  return q.quote;
}

export const fmtShares = (raw: number) => (raw / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 });
export type { PmQuote };

/** Unclaimed creator fees: the collateral balance of a market authority PDA (thesis `mkt_auth` or arena `arena_auth`). */
export async function unclaimedFees(connection: Connection, authority: PublicKey, collateral: PublicKey): Promise<number> {
  const r = await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(collateral, authority, true)).catch(() => null);
  return r ? Number(r.value.uiAmount ?? 0) : 0;
}
