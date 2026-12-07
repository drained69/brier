import type { MarketEvidence } from "@thesis-desk/client";

// Exact provider IDs, never ambiguous ticker search. Unsupported assets fail closed.
export const COIN_IDS: Readonly<Record<string, string>> = Object.freeze({
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", JUP: "jupiter-exchange-solana", HYPE: "hyperliquid",
});

export class CoinGeckoEvidence {
  constructor(private key: string | undefined, private request: typeof fetch = fetch) {}

  private async get(path: string): Promise<unknown> {
    const response = await this.request(`https://pro-api.coingecko.com/api/v3${path}`, {
      headers: { "x-cg-pro-api-key": this.key! }, signal: AbortSignal.timeout(12_000),
    });
    // Never include response bodies, request headers or keys in public evidence/errors.
    if (!response.ok) throw new Error(`CoinGecko HTTP ${response.status}`);
    return response.json();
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
      e.sources = [path, chartPath].map((p) => `https://pro-api.coingecko.com/api/v3${p}`);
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
