/**
 * Same-origin memo relay. Journal entries store the memo URL the desk had when it
 * committed (often http://localhost:8787), which other browsers can't reach or block
 * as mixed content. This route fetches the memo server-side from the desk's memo
 * servers instead. The browser still re-hashes the body against the on-chain
 * commitment, so the relay can't alter a memo without the mismatch showing.
 */
export const dynamic = "force-dynamic";

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const servers = () =>
  (process.env.MEMO_SERVER_URLS ?? "http://localhost:8787,http://localhost:8788")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export async function GET(_req: Request, ctx: { params: Promise<{ thesis: string; index: string }> }) {
  const { thesis, index } = await ctx.params;
  if (!B58.test(thesis) || !/^\d{1,6}$/.test(index)) return new Response("bad request", { status: 400 });
  for (const base of servers()) {
    try {
      const r = await fetch(`${base}/memos/${thesis}/${index}.json`, { signal: AbortSignal.timeout(4000), cache: "no-store" });
      if (r.ok) {
        return new Response(await r.text(), {
          headers: { "content-type": "application/json", "cache-control": "public, max-age=300" },
        });
      }
    } catch {
      /* try the next server */
    }
  }
  return new Response("memo not found", { status: 404 });
}
