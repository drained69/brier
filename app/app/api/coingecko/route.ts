// Server-side CoinGecko relay for the Risk & evidence panel and the settlement cross-check.
// The key (COINGECKO_API_KEY, Pro or Demo) stays on the server; without one it falls back to the
// keyless public API, which is rate limited, so results are cached here and at the CDN.
// Inputs are whitelisted: only mapped symbols, fixed history windows, and bounded time ranges.
import {
  COIN_IDS, COINGECKO_ATTRIBUTION, CoinGeckoEvidence, PERP_UNDERLYINGS, SOLANA_MINTS, type DexLiquidity, type PerpSummary, type Series,
} from "@thesis-desk/client";

const DAYS = new Set([7, 30, 90]);
const HISTORY_TTL_MS = 10 * 60_000;
const AT_TTL_MS = 24 * 60 * 60_000; // a past price doesn't change
const STRUCTURE_TTL_MS = 5 * 60_000; // funding, open interest and pool reserves move slowly
const cache = new Map<string, { at: number; value: unknown }>();
const UPSTREAM_PER_MIN = 25;
const upstream: number[] = [];

const client = new CoinGeckoEvidence(
  process.env.COINGECKO_API_KEY || undefined,
  // At most UPSTREAM_PER_MIN uncached calls per minute per server instance, so arbitrary query
  // strings can't burn the API quota; one retry after a short pause when CoinGecko answers 429.
  async (url, init) => {
    const now = Date.now();
    while (upstream.length && now - upstream[0] > 60_000) upstream.shift();
    if (upstream.length >= UPSTREAM_PER_MIN) return new Response(null, { status: 429 });
    upstream.push(now);
    const r = await fetch(url, { ...init, cache: "no-store" });
    if (r.status !== 429) return r;
    await new Promise((ok) => setTimeout(ok, 1500));
    return fetch(url, { ...init, cache: "no-store" });
  },
  process.env.COINGECKO_PLAN,
  true,
);

async function cached<T>(key: string, ttl: number, load: () => Promise<T>, complete: (v: T) => boolean): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const value = await load();
  // Only complete answers are cached, so a throttled call is retried on the next request.
  if (complete(value)) {
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return value;
}

const json = (body: unknown, maxAge: number, status = 200) =>
  Response.json(
    { ...(body as object), attribution: COINGECKO_ATTRIBUTION },
    { status, headers: { "Cache-Control": maxAge > 0 ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}` : "no-store" } },
  );

/** Price nearest to `ts` (unix seconds), from CoinGecko's 5-minute data around it. */
function nearest(series: Series, ts: number): { usd: number; time: number } | null {
  let best: [number, number] | null = null;
  for (const p of series) if (!best || Math.abs(p[0] - ts * 1000) < Math.abs(best[0] - ts * 1000)) best = p;
  return best && Math.abs(best[0] - ts * 1000) <= 30 * 60_000 ? { usd: best[1], time: Math.round(best[0] / 1000) } : null;
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind");

  if (kind === "history") {
    const symbols = [...new Set((q.get("symbols") ?? "").split(",").map((s) => s.trim().toUpperCase()))].filter((s) => COIN_IDS[s]).sort().slice(0, 8);
    const days = Number(q.get("days") ?? 30);
    if (!DAYS.has(days)) return json({ error: "days must be 7, 30 or 90" }, 0, 400);
    if (!symbols.length) return json({ series: {}, missing: [] }, 3600);
    const series: Record<string, Series> = {};
    for (const s of symbols) {
      const one = await cached(`h:${s}:${days}`, HISTORY_TTL_MS, () => client.history([s], days), (v) => !!v[s]);
      if (one[s]) series[s] = one[s];
    }
    const missing = symbols.filter((s) => !series[s]);
    return json({ series, missing }, missing.length ? 30 : 600);
  }

  if (kind === "at") {
    const symbol = (q.get("symbol") ?? "").toUpperCase();
    const ts = Math.floor(Number(q.get("ts")));
    const now = Date.now() / 1000;
    if (!COIN_IDS[symbol]) return json({ error: "unsupported symbol" }, 0, 400);
    if (!Number.isFinite(ts) || ts < now - 365 * 86_400 || ts > now - 60) return json({ error: "ts must be a past unix time within a year" }, 0, 400);
    const point = await cached(`a:${symbol}:${ts}`, AT_TTL_MS, async () => {
      const s = await client.range(symbol, ts - 3600, ts + 3600);
      return s ? nearest(s, ts) : null;
    }, (v) => !!v);
    return point ? json({ symbol, ...point }, 86_400) : json({ symbol, error: "unavailable" }, 30, 503);
  }

  if (kind === "structure") {
    // Market structure: perp open interest and funding (/derivatives) and Solana DEX liquidity (/onchain).
    const symbols = [...new Set((q.get("symbols") ?? "").split(",").map((s) => s.trim().toUpperCase()))]
      .filter((s) => PERP_UNDERLYINGS[s] || SOLANA_MINTS[s]).sort().slice(0, 8);
    if (!symbols.length) return json({ perps: {}, dex: {}, missing: [] }, 3600);
    const perps: Record<string, PerpSummary> = {};
    const noPerps: string[] = [];
    for (const s of symbols.filter((s) => PERP_UNDERLYINGS[s])) {
      // An answer listing no perps for this underlying is complete too ("none listed").
      const one = await cached(`p:${s}`, STRUCTURE_TTL_MS, () => client.perps([s]), (v) => s in v);
      if (one[s]) perps[s] = one[s]!;
      else if (s in one) noPerps.push(s);
    }
    const mints = symbols.filter((s) => SOLANA_MINTS[s]);
    const dex = mints.length
      ? await cached(`d:${mints.join(",")}`, STRUCTURE_TTL_MS, () => client.dexLiquidity(mints), (v) => mints.every((s) => s in v))
      : ({} as Record<string, DexLiquidity | null>);
    const missing = symbols.filter((s) => PERP_UNDERLYINGS[s] && !perps[s] && !noPerps.includes(s));
    return json({ perps, noPerps, dex, dexKeyed: !!process.env.COINGECKO_API_KEY, missing }, missing.length ? 30 : 300);
  }

  return json({ error: "kind must be history, at or structure" }, 0, 400);
}
