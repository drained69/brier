/**
 * CoinGecko API client, shared by the agent (evidence for the risk gate) and the web app's server routes
 * (history for the Risk & evidence panel). Keys are only ever sent in request headers, never in URLs,
 * evidence or errors. Data by CoinGecko: https://www.coingecko.com/en/api
 */
import type { MarketEvidence } from "./evidence.js";
import type { Series } from "./analytics.js";

// Exact provider IDs, never ambiguous ticker search. Unsupported assets fail closed.
export const COIN_IDS: Readonly<Record<string, string>> = Object.freeze({
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", JUP: "jupiter-exchange-solana", HYPE: "hyperliquid",
  // Gold: PAX Gold is a token backed 1:1 by one troy ounce of London Good Delivery gold, so it tracks XAU spot.
  XAU: "pax-gold",
});
export const COINGECKO_ATTRIBUTION = { text: "Data by CoinGecko", url: "https://www.coingecko.com/en/api" } as const;

const PLANS = {
  pro: { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" },
  demo: { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" },
  // Keyless public API (low rate limits). Only used where `allowPublic` is set: display, never the risk gate.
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

  async collect(symbols: string[], now = Math.floor(Date.now() / 1000)): Promise<MarketEvidence[]> {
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
        if (!chart || !Array.isArray(chart.prices) || !chart.prices.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)))) throw new Error("Invalid chart");
        e.status = "available";
        delete e.reason;
        e.priceUsd = quote.usd; e.volume24hUsd = quote.usd_24h_vol; e.updatedAt = quote.last_updated_at;
        if (typeof quote.usd_24h_change === "number") e.change24hPct = quote.usd_24h_change;
        e.history = chart.prices as [number, number][];
      } catch {
        e.reason = "CoinGecko quote or history incomplete; new exposure is blocked";
      }
    }
    return rows;
  }
}

function validSeries(p: unknown): p is Series {
  return Array.isArray(p) && p.length >= 2 && p.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === "number" && Number.isFinite(n)) && x[1] > 0);
}
