/**
 * Solana Action (Blink): bet YES/NO on a thesis market, or copy the desk, straight from a post.
 * GET returns the card; POST returns an unsigned transaction for `account`.
 */
import { PublicKey, Transaction } from "@solana/web3.js";
import { PM_BUY_SLIPPAGE, explainTxError, pmBuyIxs, quotePmBuy, type PmLike } from "@thesis-desk/client";
import { ACTIONS_CORS, COLLATERAL, ThesisNotFound, loadThesisCard, serverClients } from "@/lib/server";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: ACTIONS_CORS });

export async function OPTIONS() {
  return new Response(null, { headers: ACTIONS_CORS });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const origin = new URL(req.url).origin;
  try {
    const c = await loadThesisCard(Number(id));
    const q = `Will this book beat ${c.bench} by ${c.targetPct >= 0 ? "+" : ""}${c.targetPct.toFixed(1)}%?`;
    const base = `${origin}/api/actions/bet/${id}`;
    const open = c.market && !c.market.resolved && Date.now() / 1000 < c.endTs;
    // Copying needs a live book, not a market, so the card stays usable for copiers even before betting opens.
    const copyable = c.status === "live" && Date.now() / 1000 < c.endTs;
    const copy = `${origin}/api/actions/copy/${id}`;
    return json({
      type: "action",
      icon: `${origin}/api/og/${id}`,
      title: `${c.title}: ${q}`,
      description:
        c.status === "settled"
          ? `“${c.prompt}” Settled from Pyth prices: the book finished ${c.excessPct >= 0 ? "+" : ""}${c.excessPct.toFixed(2)}% against ${c.bench}, so the market resolved ${c.outcome === 1 ? "YES" : "NO"}. Winners claim on the thesis page.`
          : `“${c.prompt}” An AI desk trades this as an on-chain perp book; the market settles itself from Pyth prices. ${
              open ? "Bet on it, or copy the desk" : copyable ? "Copy the desk" : "Betting and copying are closed until it settles"
            }${open || copyable ? ": your copy follows its every trade on-chain." : "."}${c.yes !== null ? ` Market: ${(c.yes * 100).toFixed(0)}% YES.` : ""}`,
      label: "Bet",
      disabled: !open && !copyable,
      ...(open || copyable
        ? {}
        : { error: { message: c.status === "settled" ? `Settled: resolved ${c.outcome === 1 ? "YES" : "NO"}` : c.status === "drafting" ? "The desk hasn't opened this book yet" : "Awaiting settlement" } }),
      links: {
        actions: [
          ...(open
            ? [
                { type: "transaction", label: "Back YES · 10", href: `${base}?side=yes&amount=10` },
                { type: "transaction", label: "Fade NO · 10", href: `${base}?side=no&amount=10` },
                {
                  type: "transaction",
                  label: "Back YES",
                  href: `${base}?side=yes&amount={amount}`,
                  parameters: [{ type: "number", name: "amount", label: "USDC amount", required: true, min: 1 }],
                },
              ]
            : []),
          ...(copyable ? [{ type: "transaction", label: "Copy desk · $1k paper", href: `${copy}?amount=1000` }] : []),
        ],
      },
    });
  } catch (e) {
    if (e instanceof ThesisNotFound) return json({ message: e.message }, 404);
    return json({ message: explainTxError(e) }, 500);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const side = url.searchParams.get("side") === "no" ? "no" : "yes";
  const amount = Number(url.searchParams.get("amount"));
  if (!Number.isFinite(amount) || amount < 1 || amount > 100_000) return json({ message: "amount must be between 1 and 100000" }, 400);
  let account: PublicKey;
  try {
    account = new PublicKey(((await req.json()) as { account: string }).account);
  } catch {
    return json({ message: "invalid account" }, 400);
  }
  // Token accounts can only be derived for wallet (on-curve) addresses.
  if (!PublicKey.isOnCurve(account.toBytes())) return json({ message: "account must be a wallet address" }, 400);
  try {
    const c = await loadThesisCard(Number(id));
    if (!c.market) return json({ message: "This thesis has no prediction market yet. It opens after the desk's first trade." }, 400);
    if (c.market.resolved || c.status === "settled") return json({ message: "This market has settled, so it no longer takes bets." }, 400);
    if (Date.now() / 1000 >= c.endTs) return json({ message: "Betting closed at the deadline; the market resolves at settlement." }, 400);
    const { connection, pm } = serverClients();
    // Quote by simulating the exact swap, so min-output reflects real pool depth (not just the spot price).
    const buy = { market: c.t.pmMarket, signer: account, side, amountIn: Math.round(amount * 1e6), collateral: c.market.collateralMint, creatorAuthority: c.market.authority } as const;
    const q = await quotePmBuy(connection, pm as unknown as PmLike, buy);
    if (!q.ok) return json({ message: q.error }, 400);
    const tx = new Transaction().add(...(await pmBuyIxs(pm as unknown as PmLike, buy, q.quote.out * (1 - PM_BUY_SLIPPAGE))));
    tx.feePayer = account;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    return json({
      type: "transaction",
      transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
      message: `${side === "yes" ? "Backed" : "Faded"} “${c.title}”: ≈${(q.quote.out / 1e6).toFixed(2)} ${side.toUpperCase()} shares for ${amount} USDC`,
    });
  } catch (e) {
    if (e instanceof ThesisNotFound) return json({ message: e.message }, 404);
    return json({ message: explainTxError(e) }, 500);
  }
}
