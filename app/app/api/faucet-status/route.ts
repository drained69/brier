// Server-side reachability check for pm-AMM's devnet faucet. Browsers can't probe it directly
// (it sends no CORS headers on GET), so the client asks this route instead.
export const dynamic = "force-dynamic";

const FAUCET_URL = process.env.NEXT_PUBLIC_FAUCET_URL || "https://pm-amm-devnet.vercel.app/api/faucet";

export async function GET() {
  let online = false;
  try {
    const r = await fetch(FAUCET_URL, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(8_000) });
    online = r.status !== 402 && r.status < 500;
  } catch {
    online = false;
  }
  return Response.json({ online }, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=30" } });
}
