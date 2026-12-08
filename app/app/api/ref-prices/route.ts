// Display-only reference prices for markets Pyth doesn't post on-chain on devnet (equities).
// Pyth's Hermes now needs an API key, so cards would otherwise show nothing. These prices are
// never used for trading: the program only accepts Pyth PriceUpdateV2 accounts.
import { MARKET_UNIVERSE } from "@thesis-desk/client";

export const revalidate = 60;

export interface RefPrice {
  usd: number;
  /** Unix seconds of the last trade in the series. */
  time: number;
  /** Intraday closes, oldest first. */
  spark: number[];
}

const SYMBOLS = MARKET_UNIVERSE.filter((m) => m.assetType === "equity").map((m) => m.symbol);

async function quote(symbol: string): Promise<RefPrice | null> {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=5m&range=1d&includePrePost=true`, {
    headers: { "User-Agent": "Mozilla/5.0" },
    next: { revalidate: 60 },
  });
  if (!r.ok) return null;
  const j = await r.json();
  const res = j?.chart?.result?.[0];
  if (!res) return null;
  const ts: number[] = res.timestamp ?? [];
  const closes: (number | null)[] = res.indicators?.quote?.[0]?.close ?? [];
  const pts = ts.map((t, i) => [t, closes[i]] as const).filter((p): p is readonly [number, number] => typeof p[1] === "number");
  const last = pts[pts.length - 1];
  const usd = last?.[1] ?? res.meta?.regularMarketPrice;
  if (typeof usd !== "number") return null;
  return { usd, time: last?.[0] ?? res.meta?.regularMarketTime ?? 0, spark: pts.map((p) => p[1]) };
}

export async function GET() {
  const out: Record<string, RefPrice> = {};
  const got = await Promise.allSettled(SYMBOLS.map(quote));
  got.forEach((g, i) => {
    if (g.status === "fulfilled" && g.value) out[SYMBOLS[i]] = g.value;
  });
  return Response.json(out, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
