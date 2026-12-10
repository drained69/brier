/**
 * Book risk analytics from CoinGecko price history.
 *
 * Pure functions, shared by the agent (volatility-targeted sizing) and the web app (the Risk & evidence
 * panel), so both show and use the same numbers. Inputs are CoinGecko `market_chart` series:
 * `[timestampMs, priceUsd][]`, sorted by time.
 */
export type Series = [number, number][];

const YEAR_SECS = 365 * 86_400;

/** Sample several series onto one shared time grid (last known price at or before each grid point). */
export function alignSeries(series: Record<string, Series>, stepMs?: number): { t: number[]; prices: Record<string, number[]> } {
  const keys = Object.keys(series).filter((k) => series[k]?.length >= 2);
  if (!keys.length) return { t: [], prices: {} };
  const start = Math.max(...keys.map((k) => series[k][0][0]));
  const end = Math.min(...keys.map((k) => series[k].at(-1)![0]));
  const step = stepMs ?? Math.max(...keys.map((k) => medianStep(series[k])));
  if (!(end > start) || !(step > 0)) return { t: [], prices: {} };
  const t: number[] = [];
  for (let x = start; x <= end; x += step) t.push(x);
  const prices: Record<string, number[]> = {};
  for (const k of keys) {
    const s = series[k];
    let j = 0;
    prices[k] = t.map((x) => {
      while (j + 1 < s.length && s[j + 1][0] <= x) j++;
      return s[j][1];
    });
  }
  return { t, prices };
}

export function medianStep(s: Series): number {
  const d = s.slice(1).map((p, i) => p[0] - s[i][0]).sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : 0;
}

export const logReturns = (p: number[]) => p.slice(1).map((x, i) => Math.log(x / p[i]));

const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
function cov(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  if (n < 2) return NaN;
  const ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n));
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - ma) * (b[i] - mb);
  return s / (n - 1);
}

/** Annualized volatility of a price path sampled every `stepMs`. */
export function annualizedVol(p: number[], stepMs: number): number {
  const r = logReturns(p);
  return Math.sqrt(cov(r, r) * (YEAR_SECS * 1000) / stepMs);
}

export function correlation(a: number[], b: number[]): number {
  const ra = logReturns(a), rb = logReturns(b);
  return cov(ra, rb) / Math.sqrt(cov(ra, ra) * cov(rb, rb));
}

/** Largest peak-to-trough fall, as a positive fraction (0.25 = -25%). */
export function maxDrawdown(p: number[]): number {
  let peak = -Infinity, dd = 0;
  for (const x of p) {
    peak = Math.max(peak, x);
    dd = Math.max(dd, (peak - x) / peak);
  }
  return dd;
}

/** Annualized covariance matrix (by symbol) from aligned prices. */
export function covariance(aligned: Record<string, number[]>, stepMs: number): (a: string, b: string) => number {
  const r = Object.fromEntries(Object.entries(aligned).map(([k, p]) => [k, logReturns(p)]));
  const k = (YEAR_SECS * 1000) / stepMs;
  return (a, b) => (r[a] && r[b] ? cov(r[a], r[b]) * k : NaN);
}

/** Annualized volatility of a weighted book: sqrt(wᵀ Σ w). NaN if any leg lacks history. */
export function bookVol(weights: { symbol: string; weight: number }[], covOf: (a: string, b: string) => number): number {
  let v = 0;
  for (const a of weights) for (const b of weights) v += a.weight * b.weight * covOf(a.symbol, b.symbol);
  return Math.sqrt(Math.max(v, 0));
}

const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return Math.sign(x) * y;
};
const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

/**
 * Chance a price touches `level` before `horizonSecs` pass, for a driftless log-normal walk with annual
 * volatility `vol` (reflection principle: P = 2·(1 − Φ(d / σ√T))). A model estimate, not a forecast.
 */
export function touchProbability(price: number, level: number, vol: number, horizonSecs: number): number {
  if (!(price > 0 && level > 0 && vol > 0 && horizonSecs > 0)) return NaN;
  const d = Math.abs(Math.log(level / price));
  return Math.min(1, 2 * (1 - normCdf(d / (vol * Math.sqrt(horizonSecs / YEAR_SECS)))));
}

/** How often the past `horizonSecs`-long windows in this history would have touched a stop at the same relative distance. */
export function historicalStopHitRate(p: number[], stepMs: number, distance: number, above: boolean, horizonSecs: number): { hits: number; windows: number } {
  const w = Math.max(1, Math.round((horizonSecs * 1000) / stepMs));
  let hits = 0, windows = 0;
  for (let i = 0; i + w < p.length; i++) {
    windows++;
    const lvl = p[i] * (1 + (above ? distance : -distance));
    for (let j = i + 1; j <= i + w; j++) if (above ? p[j] >= lvl : p[j] <= lvl) { hits++; break; }
  }
  return { hits, windows };
}

export interface Replay {
  t: number[];
  nav: number[]; // book NAV path, starting at 1
  bench: number[]; // benchmark path, starting at 1 (all 1 for cash)
  returnPct: number;
  benchReturnPct: number;
  excessPct: number;
  maxDrawdownPct: number;
  volPct: number;
  beta: number; // book beta to the benchmark (NaN for cash)
}

/**
 * Replay a book over history: fixed quantities bought at the first point (how Brier books work between
 * rebalances), plus a 5 bps entry fee, so the result is comparable to the on-chain book.
 */
export function replayBook(
  legs: { symbol: string; weight: number }[],
  aligned: { t: number[]; prices: Record<string, number[]> },
  bench: string | null,
  stepMs: number,
  feeBps = 5,
): Replay | null {
  const { t, prices } = aligned;
  if (t.length < 2 || legs.some((l) => !prices[l.symbol]) || (bench && !prices[bench])) return null;
  const gross = legs.reduce((s, l) => s + Math.abs(l.weight), 0);
  const nav = t.map((_, i) => 1 - (gross * feeBps) / 10_000 + legs.reduce((s, l) => s + l.weight * (prices[l.symbol][i] / prices[l.symbol][0] - 1), 0));
  const b = bench ? prices[bench].map((x) => x / prices[bench][0]) : t.map(() => 1);
  const ret = nav.at(-1)! - 1, bret = b.at(-1)! - 1;
  return {
    t,
    nav,
    bench: b,
    returnPct: ret * 100,
    benchReturnPct: bret * 100,
    excessPct: (ret - bret) * 100,
    maxDrawdownPct: maxDrawdown(nav) * 100,
    volPct: annualizedVol(nav.map((x) => Math.max(x, 1e-9)), stepMs) * 100,
    beta: bench ? cov(logReturns(nav.map((x) => Math.max(x, 1e-9))), logReturns(b)) / cov(logReturns(b), logReturns(b)) : NaN,
  };
}

/**
 * Volatility targeting: scale a book down (never up) so its expected annual volatility is at most
 * `targetVol`. Returns the scale factor applied (1 = unchanged) and the before/after volatility.
 */
export function volTarget(
  weights: { symbol: string; weight: number }[],
  covOf: (a: string, b: string) => number,
  targetVol: number,
): { scale: number; volBefore: number; volAfter: number } {
  const v = bookVol(weights, covOf);
  if (!Number.isFinite(v) || v <= 0 || !(targetVol > 0) || v <= targetVol) return { scale: 1, volBefore: v, volAfter: v };
  const scale = targetVol / v;
  return { scale, volBefore: v, volAfter: targetVol };
}
