/**
 * CoinGecko API client, shared by the agent (evidence for the risk gate) and the web app's server routes
 * (history for the Risk & evidence panel). Keys are only ever sent in request headers, never in URLs,
 * evidence or errors. Data by CoinGecko API: https://www.coingecko.com/en/api
 */
import type { MarketEvidence } from "./evidence.js";
import type { Series } from "./analytics.js";

// Exact provider IDs, never ambiguous ticker search. Unsupported assets fail closed.
export const COIN_IDS: Readonly<Record<string, string>> = Object.freeze({
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", JUP: "jupiter-exchange-solana", HYPE: "hyperliquid",
  // Gold: PAX Gold is a token backed 1:1 by one troy ounce of London Good Delivery gold, so it tracks XAU spot.
  XAU: "pax-gold",
  // Equities: Backed Finance xStocks, tokenized shares issued on Solana and backed 1:1 by the underlying
  // share or ETF. CoinGecko lists them as coins, so they trade (and are priced) around the clock.
  NVDA: "nvidia-xstock", TSLA: "tesla-xstock", AAPL: "apple-xstock", MSFT: "microsoft-xstock", AMD: "amd-xstock",
  TSM: "tsmc-xstock", COIN: "coinbase-xstock", MSTR: "microstrategy-xstock", SPY: "sp500-xstock",
  QQQ: "nasdaq-xstock", CEG: "constellation-energy-corporation-xstock", XLE: "energy-select-sector-spdr-fund-xstock",
});

/** What the CoinGecko price stands for, shown next to it wherever it appears. */
export function coinNote(symbol: string): string | null {
  if (symbol === "XAU") return "PAX Gold (pax-gold), a token backed by one troy ounce of gold";
  const id = COIN_IDS[symbol];
  return id?.endsWith("-xstock") ? `${symbol}x xStock (${id}), a tokenized share on Solana backed 1:1 by ${symbol}` : null;
}

/**
 * CoinGecko IDs of the underlying asset that perpetual futures reference, for /derivatives: coin IDs for
 * crypto, real-world-asset IDs (from /rwas/list) for gold and equities.
 */
export const PERP_UNDERLYINGS: Readonly<Record<string, { coin?: string; rwa?: string }>> = Object.freeze({
  BTC: { coin: "bitcoin" }, ETH: { coin: "ethereum" }, SOL: { coin: "solana" }, JUP: { coin: "jupiter-exchange-solana" },
  HYPE: { coin: "hyperliquid" }, XAU: { rwa: "gold" }, NVDA: { rwa: "nvidia" }, TSLA: { rwa: "tesla" }, AAPL: { rwa: "apple" },
  MSFT: { rwa: "microsoft" }, AMD: { rwa: "amd" }, TSM: { rwa: "taiwan-semiconductor-manufacturing" }, COIN: { rwa: "coinbase" },
  MSTR: { rwa: "microstrategy" }, SPY: { rwa: "spdr-s-p-500-etf-trust" }, QQQ: { rwa: "invesco-qqq-etf" },
  CEG: { rwa: "constellation-energy" }, XLE: { rwa: "state-street-energy-select-sector-spdr-fund" },
});

/** Solana mint of the token CoinGecko prices for each market, for the on-chain (GeckoTerminal) liquidity check. */
export const SOLANA_MINTS: Readonly<Record<string, string>> = Object.freeze({
  SOL: "So11111111111111111111111111111111111111112", // wrapped SOL
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  XAU: "5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW", // PAX Gold (Wormhole) on Solana
  NVDA: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", TSLA: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  AAPL: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", MSFT: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX",
  AMD: "XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF", TSM: "XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV",
  COIN: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", MSTR: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
  SPY: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", QQQ: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
  CEG: "Xssu2cDLdZXZYrq17frTVrb3meumRCAzEf7pXyxoWVN", XLE: "Xs54CrhmpVp6uxZXwgSTegrRH2kShh88XFPzgf4BExu",
});

export const COINGECKO_ATTRIBUTION = { text: "Data by CoinGecko API", url: "https://www.coingecko.com/en/api" } as const;

/** Perpetual-futures positioning for one underlying, summarized across venues from /derivatives. */
export interface PerpSummary {
  venues: number;
  openInterestUsd: number;
  volume24hUsd: number;
  /** Open-interest-weighted median funding rate, in percent per funding interval as venues report it (commonly 8h). */
  fundingRatePct: number | null;
  topVenue: string;
}

/** Solana DEX liquidity for one token from GeckoTerminal's on-chain data (CoinGecko /onchain). */
export interface DexLiquidity {
  network: "solana";
  mint: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number | null;
}

/** Funding intervals per year at the common 8-hour cadence; used only to annualize for display. */
export const FUNDING_PERIODS_PER_YEAR = 3 * 365;

/** Summarize /derivatives tickers for one underlying ID. Only perpetuals that match exactly are counted. */
export function summarizePerps(tickers: unknown, id: string): PerpSummary | null {
  if (!Array.isArray(tickers)) return null;
  const rows = tickers.flatMap((t) => {
    if (!t || typeof t !== "object") return [];
    const r = t as Record<string, unknown>;
    if (r.contract_type !== "perpetual" || (r.coin_id !== id && r.rwa_id !== id)) return [];
    const oi = Number(r.open_interest), vol = Number(r.volume_24h), f = r.funding_rate === null ? NaN : Number(r.funding_rate);
    if (!Number.isFinite(oi) || oi <= 0) return [];
    return [{ market: String(r.market ?? "unknown"), oi, vol: Number.isFinite(vol) && vol > 0 ? vol : 0, f }];
  });
  if (!rows.length) return null;
  const funded = rows.filter((r) => Number.isFinite(r.f)).sort((a, b) => a.f - b.f);
  const half = funded.reduce((s, r) => s + r.oi, 0) / 2;
  let acc = 0, median: number | null = null;
  for (const r of funded) if ((acc += r.oi) >= half) { median = r.f; break; }
  const top = rows.reduce((a, b) => (b.oi > a.oi ? b : a));
  return {
    venues: rows.length,
    openInterestUsd: rows.reduce((s, r) => s + r.oi, 0),
    volume24hUsd: rows.reduce((s, r) => s + r.vol, 0),
    fundingRatePct: median,
    topVenue: top.market,
  };
}

/**
 * Parse /onchain/simple/networks/solana/token_price for the given symbols. A token the answer has no pools
 * (or no price) for is `null`; an answer that isn't a token-price document gives `{}`.
 */
export function parseDexLiquidity(raw: unknown, symbols: string[]): Record<string, DexLiquidity | null> {
  const a = (raw as { data?: { attributes?: Record<string, Record<string, unknown> | undefined> } })?.data?.attributes;
  const out: Record<string, DexLiquidity | null> = {};
  if (!a || typeof a !== "object") return out;
  // Solana addresses are case-sensitive, but be tolerant of providers that lower-case keys.
  const pick = (m: Record<string, unknown> | undefined, mint: string) => {
    if (!m || typeof m !== "object") return NaN;
    const v = m[mint] ?? m[mint.toLowerCase()];
    return v === null || v === undefined ? NaN : Number(v);
  };
  for (const s of symbols) {
    const mint = SOLANA_MINTS[s];
    if (!mint) continue;
    const price = pick(a.token_prices, mint), reserve = pick(a.total_reserve_in_usd, mint), vol = pick(a.h24_volume_usd, mint);
    if (!(price > 0) || !(reserve > 0) || !Number.isFinite(price) || !Number.isFinite(reserve)) { out[s] = null; continue; }
    out[s] = { network: "solana", mint, priceUsd: price, reserveUsd: reserve, volume24hUsd: Number.isFinite(vol) && vol >= 0 ? vol : null };
  }
  return out;
}

const PLANS = {
  pro: { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" },
  demo: { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" },
  // Keyless public API (low rate limits). Only used where `allowPublic` is set: display, never the risk gate.
  // Some endpoints (on-chain/GeckoTerminal) refuse keyless calls; those simply come back unavailable.
  public: { base: "https://api.coingecko.com/api/v3", header: "" },
} as const;
type Plan = keyof typeof PLANS;

export class CoinGeckoEvidence {
  /** Pro or free Demo key: set COINGECKO_PLAN, or let the first request detect it. */
  private plan: Plan | undefined;
  constructor(private key: string | undefined, private request: typeof fetch = fetch, plan?: string, private allowPublic = false) {
    if (plan === "pro" || plan === "demo") this.plan = plan;
    if (!key && allowPublic) this.plan = "public";
  }
  /** True when requests can be made (a key, or keyless public access was allowed). */
  get enabled() {
    return !!this.key || this.allowPublic;
  }

  private async call(plan: Plan, path: string) {
    return this.request(`${PLANS[plan].base}${path}`, {
      headers: plan === "public" ? {} : { [PLANS[plan].header]: this.key! }, signal: AbortSignal.timeout(12_000),
    });
  }

  private async get(path: string): Promise<unknown> {
    let used: Plan = this.plan ?? "pro";
    let response = await this.call(used, path);
    // A Demo key is rejected by the Pro host (400/401/403): switch once and remember.
    if (!this.plan && [400, 401, 403].includes(response.status)) {
      used = "demo";
      response = await this.call(used, path);
    }
    if (!this.plan && response.ok) this.plan = used;
    // Never include response bodies, request headers or keys in public evidence/errors.
    if (!response.ok) throw new Error(`CoinGecko HTTP ${response.status}`);
    return response.json();
  }

  /** Price history for mapped symbols (`days` ≤ 90 gives hourly points). Unmapped or failed symbols are omitted. */
  async history(symbols: string[], days: number): Promise<Record<string, Series>> {
    const out: Record<string, Series> = {};
    if (!this.enabled) return out;
    for (const s of [...new Set(symbols)]) {
      const id = COIN_IDS[s];
      if (!id) continue;
      try {
        const chart = (await this.get(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`)) as { prices?: unknown };
        if (validSeries(chart?.prices)) out[s] = chart.prices;
      } catch {
        // omitted: the caller shows it as unavailable
      }
    }
    return out;
  }

  /** Price history between two unix times (seconds), for settlement cross-checks. */
  async range(symbol: string, from: number, to: number): Promise<Series | null> {
    const id = COIN_IDS[symbol];
    if (!id || !this.enabled) return null;
    try {
      const chart = (await this.get(`/coins/${encodeURIComponent(id)}/market_chart/range?vs_currency=usd&from=${Math.floor(from)}&to=${Math.ceil(to)}`)) as { prices?: unknown };
      return validSeries(chart?.prices) ? chart.prices : null;
    } catch {
      return null;
    }
  }

  /** Current price, 24h volume and 24h change for mapped symbols. */
  async quotes(symbols: string[]): Promise<Record<string, { usd: number; vol24h?: number; change24hPct?: number; updatedAt?: number }>> {
    const ids = [...new Set(symbols)].filter((s) => COIN_IDS[s]);
    if (!ids.length || !this.enabled) return {};
    try {
      const raw = (await this.get(`/simple/price?ids=${ids.map((s) => COIN_IDS[s]).join(",")}&vs_currencies=usd&include_24hr_vol=true&include_24hr_change=true&include_last_updated_at=true`)) as Record<string, Record<string, number>>;
      return Object.fromEntries(
        ids.filter((s) => typeof raw?.[COIN_IDS[s]]?.usd === "number").map((s) => {
          const q = raw[COIN_IDS[s]];
          return [s, { usd: q.usd, vol24h: q.usd_24h_vol, change24hPct: q.usd_24h_change, updatedAt: q.last_updated_at }];
        }),
      );
    } catch {
      return {};
    }
  }

  /**
   * Perpetual-futures open interest and funding per symbol, one /derivatives call per underlying.
   * `null` means CoinGecko answered but lists no perps for it; a missing key means the call failed.
   */
  async perps(symbols: string[]): Promise<Record<string, PerpSummary | null>> {
    const out: Record<string, PerpSummary | null> = {};
    if (!this.enabled) return out;
    for (const s of [...new Set(symbols)]) {
      const u = PERP_UNDERLYINGS[s];
      if (!u) continue;
      try {
        const raw = await this.get(perpPath(u));
        if (!Array.isArray(raw)) continue;
        out[s] = summarizePerps(raw, (u.coin ?? u.rwa)!);
      } catch {
        // omitted: shown as unavailable
      }
    }
    return out;
  }

  /**
   * Solana DEX liquidity (total pool reserves and 24h DEX volume) for mapped tokens, one on-chain call. Needs a key.
   * `null` means no pools with liquidity were found; a missing key means the call failed.
   */
  async dexLiquidity(symbols: string[]): Promise<Record<string, DexLiquidity | null>> {
    const mapped = [...new Set(symbols)].filter((s) => SOLANA_MINTS[s]);
    if (!mapped.length || !this.enabled) return {};
    try {
      return parseDexLiquidity(await this.get(dexPath(mapped)), mapped);
    } catch {
      return {};
    }
  }

  /**
   * Evidence for the risk gate. With `structure`, also records perp positioning and Solana DEX liquidity
   * (context for the desk and advisory checks; they never replace the price, volume and history checks).
   */
  async collect(symbols: string[], now = Math.floor(Date.now() / 1000), opts: { structure?: boolean } = {}): Promise<MarketEvidence[]> {
    const unique = [...new Set(symbols)];
    const supported = unique.filter((s) => COIN_IDS[s]);
    const rows = unique.map((symbol): MarketEvidence => ({ symbol, coinId: COIN_IDS[symbol] ?? null,
      status: COIN_IDS[symbol] ? "unavailable" : "unsupported", fetchedAt: now, sources: [],
      reason: COIN_IDS[symbol] ? "CoinGecko API key is not configured" : "No verified CoinGecko mapping; new exposure is blocked",
    }));
    if (!this.key || !supported.length) return rows;
    const path = `/simple/price?ids=${supported.map((s) => COIN_IDS[s]).join(",")}&vs_currencies=usd&include_24hr_vol=true&include_24hr_change=true&include_last_updated_at=true`;
    let quotes: Record<string, Record<string, unknown>>;
    try {
      const raw = await this.get(path);
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid price response");
      quotes = raw as typeof quotes;
    } catch {
      return rows.map((e) => e.status === "unsupported" ? e : { ...e, reason: "CoinGecko price request failed; new exposure is blocked" });
    }
    // Sequential chart calls bound load; no unbounded fan-out or automatic paid retries.
    for (const e of rows) {
      if (!e.coinId) continue;
      const chartPath = `/coins/${encodeURIComponent(e.coinId)}/market_chart?vs_currency=usd&days=7`;
      e.sources = [path, chartPath].map((p) => `${PLANS[this.plan ?? "pro"].base}${p}`);
      try {
        const quote = quotes[e.coinId];
        if (!quote || typeof quote.usd !== "number" || typeof quote.usd_24h_vol !== "number" || typeof quote.last_updated_at !== "number") throw new Error("Incomplete quote");
        const chart = await this.get(chartPath) as { prices?: unknown };
        if (!chart || !validSeries(chart.prices)) throw new Error("Invalid or empty chart");
        e.status = "available";
        delete e.reason;
        e.priceUsd = quote.usd; e.volume24hUsd = quote.usd_24h_vol; e.updatedAt = quote.last_updated_at;
        if (typeof quote.usd_24h_change === "number") e.change24hPct = quote.usd_24h_change;
        e.history = chart.prices as [number, number][];
      } catch {
        e.reason = "CoinGecko quote or history incomplete; new exposure is blocked";
      }
    }
    if (opts.structure) {
      const base = PLANS[this.plan ?? "pro"].base;
      const perps = await this.perps(supported);
      const dex = await this.dexLiquidity(supported);
      for (const e of rows) {
        const u = PERP_UNDERLYINGS[e.symbol];
        const perp = perps[e.symbol];
        if (perp && u) { e.perp = perp; e.sources.push(`${base}${perpPath(u)}`); }
        const d = dex[e.symbol];
        if (d) { e.dex = d; e.sources.push(`${base}${dexPath([e.symbol])}`); }
      }
    }
    return rows;
  }
}

function perpPath(u: { coin?: string; rwa?: string }) {
  const q = u.coin ? `coin_ids=${encodeURIComponent(u.coin)}` : `rwa_ids=${encodeURIComponent(u.rwa!)}`;
  return `/derivatives?${q}&contract_type=perpetual&per_page=250&order=open_interest_desc`;
}

function dexPath(symbols: string[]) {
  return `/onchain/simple/networks/solana/token_price/${symbols.map((s) => SOLANA_MINTS[s]).join(",")}?include_total_reserve_in_usd=true&include_24hr_vol=true`;
}

function validSeries(p: unknown): p is Series {
  return Array.isArray(p) && p.length >= 2 && p.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === "number" && Number.isFinite(n)) && x[1] > 0);
}

/**
 * Perp funding a book would pay (+) or earn (−) per year at today's rates, in % of NAV. Weights are signed
 * fractions of NAV: longs pay positive funding, shorts receive it. `coverage` is the share of gross
 * exposure that has a funding rate.
 */
export function bookFundingCarry(legs: { symbol: string; weight: number }[], perps: Record<string, PerpSummary | null | undefined>) {
  let carryPct = 0, covered = 0, gross = 0;
  for (const l of legs) {
    gross += Math.abs(l.weight);
    const f = perps[l.symbol]?.fundingRatePct;
    if (typeof f !== "number" || !Number.isFinite(f)) continue;
    covered += Math.abs(l.weight);
    carryPct += l.weight * f * FUNDING_PERIODS_PER_YEAR;
  }
  return { carryPct, coverage: gross ? covered / gross : 0 };
}
