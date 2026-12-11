"use client";
import { useEffect, useState } from "react";

/**
 * pm-AMM's devnet faucet: the only source of test mUSDC (the mint authority is the pm-AMM team's).
 * It is run by the pm-AMM team, so Brier can't fix it when it's down. This wraps it so every failure
 * turns into a message a user can act on, and lets the UI say "offline" before anyone clicks.
 */
export const FAUCET_URL = process.env.NEXT_PUBLIC_FAUCET_URL || "https://pm-amm-devnet.vercel.app/api/faucet";
export const FAUCET_SUPPORT = "https://t.me/sparkdotfun/4496";

const OFFLINE = "pm-AMM's devnet faucet is offline (it's run by the pm-AMM team). Try again later, or ask them on Telegram: t.me/sparkdotfun/4496";

export async function requestFaucet(wallet: string): Promise<string> {
  let r: Response;
  try {
    r = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error(OFFLINE);
  }
  if (r.status === 429) {
    const wait = Number(r.headers.get("retry-after"));
    const when = wait > 0 ? (wait >= 120 ? `in about ${Math.ceil(wait / 60)} minutes` : `in ${wait} seconds`) : "in a while";
    throw new Error(`The faucet gives each wallet one claim per hour. Try again ${when}.`);
  }
  if (r.status === 400) throw new Error("The faucet rejected this wallet address.");
  if (!r.ok) throw new Error(OFFLINE);
  const body = (await r.json().catch(() => ({}))) as { amount?: number; sol?: number };
  const sol = body.sol ? ` plus ${body.sol} devnet SOL for fees` : "";
  return `${(body.amount ?? 1000).toLocaleString()} test mUSDC sent to your wallet${sol}.`;
}

export type FaucetStatus = "checking" | "online" | "offline";

/** Cheap reachability probe, so the button can say "offline" instead of failing on click. */
export function useFaucetStatus(enabled = true): FaucetStatus {
  const [status, setStatus] = useState<FaucetStatus>("checking");
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const probe = () =>
      fetch("/api/faucet-status", { signal: AbortSignal.timeout(10_000) })
        .then((r) => r.json() as Promise<{ online?: boolean }>)
        .then((j) => live && setStatus(j.online ? "online" : "offline"))
        .catch(() => live && setStatus("offline"));
    probe();
    const id = setInterval(probe, 60_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [enabled]);
  return status;
}
