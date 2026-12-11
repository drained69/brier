/** Public, key-free evidence embedded in the exact memo committed on Solana. */
import type { DexLiquidity, PerpSummary } from "./coingecko.js";

export interface MarketEvidence {
  symbol: string;
  coinId: string | null;
  status: "available" | "unavailable" | "unsupported";
  reason?: string;
  fetchedAt: number;
  updatedAt?: number;
  priceUsd?: number;
  volume24hUsd?: number;
  change24hPct?: number;
  history?: [number, number][]; // provider timestamps in milliseconds
  sources: string[]; // public API URLs, never authorization headers
  perp?: PerpSummary; // perpetual-futures open interest and funding across venues (CoinGecko /derivatives)
  dex?: DexLiquidity; // Solana DEX pool reserves for the token (CoinGecko on-chain / GeckoTerminal)
}

export interface RiskPolicy {
  maxAgeSecs: number;
  maxDivergencePct: number;
  maxVolumeParticipation: number;
  maxDrawdownPct: number;
  historyDays: number;
  /** Advisory: flag (never block) exposure above this share of the token's Solana DEX reserves. */
  maxDexReserveShare: number;
}

export const DEFAULT_RISK_POLICY: RiskPolicy = {
  maxAgeSecs: 300,
  maxDivergencePct: 3,
  maxVolumeParticipation: 0.0001, // 0.01% of global reported 24h volume
  maxDrawdownPct: 25,
  historyDays: 7,
  maxDexReserveShare: 0.01, // 1% of on-chain pool reserves
};

export interface RiskCheck {
  symbol: string;
  currentQty: number;
  proposedQty: number;
  increasesExposure: boolean;
  passed: boolean;
  reasons: string[];
  divergencePct?: number;
  oraclePriceUsd?: number;
  coingeckoPriceUsd?: number;
  drawdownPct?: number;
  notionalUsd?: number;
  volumeCapUsd?: number;
  dexReserveUsd?: number;
  dexReserveSharePct?: number;
  /** Advisory notes (on-chain liquidity, crowded funding). Recorded in the memo; they never change `passed`. */
  advisories?: string[];
}

export interface RiskReport {
  version: 1;
  evaluatedAt: number;
  outcome: "approved" | "blocked";
  policy: RiskPolicy;
  checks: RiskCheck[];
}

/** Agent-side checks. These do not change or extend the program's mandate. */
export function evaluateRisk(input: {
  now: number;
  policy?: RiskPolicy;
  evidence: MarketEvidence[];
  current: { symbol: string; qty: number }[];
  proposed: { symbol: string; qty: number }[];
  oraclePrices: Record<string, number>;
}): RiskReport {
  const policy = { ...(input.policy ?? DEFAULT_RISK_POLICY) };
  const current = new Map(input.current.map((l) => [l.symbol, l.qty]));
  const proposed = new Map(input.proposed.map((l) => [l.symbol, l.qty]));
  const checks: RiskCheck[] = [...new Set([...current.keys(), ...proposed.keys()])].map((symbol) => {
    const old = current.get(symbol) ?? 0;
    const qty = proposed.get(symbol) ?? 0;
    const validQty = Number.isSafeInteger(old) && Number.isSafeInteger(qty);
    const increases = !validQty || (qty !== 0 && (old === 0 || Math.sign(old) !== Math.sign(qty) || Math.abs(qty) > Math.abs(old)));
    const check: RiskCheck = { symbol, currentQty: old, proposedQty: qty, increasesExposure: increases, passed: true, reasons: [] };
    const fail = (reason: string) => { check.passed = false; check.reasons.push(reason); };
    if (!validQty) { fail("Invalid position quantity"); return check; }
    if (!increases) {
      check.reasons.push("Same-side reduction, close or unchanged position: new-exposure checks do not prevent exits");
      return check;
    }
    if (!Number.isFinite(input.now) || !Object.values(policy).every((n) => Number.isFinite(n) && n > 0)) {
      fail("Invalid risk policy or evaluation time"); return check;
    }
    const e = input.evidence.find((e) => e.symbol === symbol);
    if (!e || e.status !== "available") { fail(e?.reason ?? "CoinGecko evidence unavailable"); return check; }
    const price = e.priceUsd;
    const oracle = input.oraclePrices[symbol];
    if (!Number.isFinite(price) || price! <= 0 || !Number.isFinite(oracle) || oracle <= 0) {
      fail("Missing or invalid CoinGecko/Pyth price"); return check;
    }
    check.oraclePriceUsd = oracle;
    check.coingeckoPriceUsd = price;
    if (!Number.isFinite(e.updatedAt) || input.now - e.updatedAt! > policy.maxAgeSecs || e.updatedAt! > input.now + 30 ||
        !Number.isFinite(e.fetchedAt) || input.now - e.fetchedAt > policy.maxAgeSecs || e.fetchedAt > input.now + 30) fail("CoinGecko evidence is stale or future-dated");
    check.divergencePct = Math.abs(price! - oracle) / oracle * 100;
    if (check.divergencePct > policy.maxDivergencePct) fail("CoinGecko/Pyth price disagreement exceeds policy");
    check.notionalUsd = Math.abs(qty) / 1e6 * Math.max(price!, oracle);
    if (!Number.isFinite(e.volume24hUsd) || e.volume24hUsd! <= 0) fail("Missing or invalid reported 24h volume");
    else {
      check.volumeCapUsd = e.volume24hUsd! * policy.maxVolumeParticipation;
      if (check.notionalUsd > check.volumeCapUsd) fail("Proposed exposure exceeds reported-volume cap (not a slippage estimate)");
    }
    const history = e.history ?? [];
    const validHistory = history.length >= 2 && history.every(([t, p], i) => Number.isFinite(t) && Number.isFinite(p) && p > 0 && t <= input.now * 1000 + 30_000 && (i === 0 || t > history[i - 1][0]));
    if (!validHistory || history[0][0] > (input.now - policy.historyDays * 86400 + 7200) * 1000 ||
        history.at(-1)![0] < (input.now - 7200) * 1000 || history.some(([t], i) => i > 0 && t - history[i - 1][0] > 7200_000)) {
      fail("Historical price coverage is missing, stale or incomplete");
    } else {
      let peak = 0, drawdown = 0;
      for (const [, p] of history) { peak = Math.max(peak, p); drawdown = Math.max(drawdown, (peak - p) / peak * 100); }
      check.drawdownPct = drawdown;
      if (drawdown > policy.maxDrawdownPct) fail("Historical maximum drawdown exceeds policy");
    }
    // Advisory market-structure checks: recorded for the public, never a gate (the perp trades against Pyth,
    // not against these pools), so a thin Solana pool or crowded funding can't block or unblock a trade.
    const advisories: string[] = [];
    if (e.dex && Number.isFinite(e.dex.reserveUsd) && e.dex.reserveUsd > 0) {
      check.dexReserveUsd = e.dex.reserveUsd;
      check.dexReserveSharePct = check.notionalUsd / e.dex.reserveUsd * 100;
      if (check.dexReserveSharePct > policy.maxDexReserveShare * 100) {
        advisories.push(`Exposure is ${check.dexReserveSharePct.toFixed(1)}% of the token's Solana DEX reserves; an on-chain hedge would move the pool`);
      }
    }
    const f = e.perp?.fundingRatePct;
    if (typeof f === "number" && Number.isFinite(f) && Math.abs(f) >= 0.03 && Math.sign(f) === Math.sign(qty)) {
      advisories.push(`Perp funding is ${f.toFixed(3)}% per interval against this side: the trade is crowded and costs carry`);
    }
    if (advisories.length) check.advisories = advisories;
    if (check.passed) check.reasons.push("Fresh evidence, price agreement, volume cap and historical drawdown checks passed");
    return check;
  });
  return { version: 1, evaluatedAt: input.now, outcome: checks.every((c) => c.passed) ? "approved" : "blocked", policy, checks };
}
