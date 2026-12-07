import type { MarketEvidence } from "./evidence.js";

/** Synthetic observations for tests and the explicitly labelled evidence lab only. */
export const FIXTURE_TIME = 1796558400;
export function exampleEvidence(now = FIXTURE_TIME): MarketEvidence {
  return {
    symbol: "SOL", coinId: "solana", status: "available", fetchedAt: now, updatedAt: now - 20,
    priceUsd: 200, volume24hUsd: 1_000_000_000, change24hPct: 1,
    history: Array.from({ length: 169 }, (_, i) => [(now - (168 - i) * 3600) * 1000, 190 + i / 168 * 10]),
    sources: [],
  };
}
