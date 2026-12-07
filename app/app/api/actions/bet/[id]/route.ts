/**
 * Solana Action (Blink): bet YES/NO on a thesis market straight from a post.
 * GET returns the card; POST returns an unsigned transaction for `account`.
 */
import { PublicKey, Transaction, ComputeBudgetProgram } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { mktAuthPda } from "@thesis-desk/client";
import { ACTIONS_CORS, COLLATERAL, loadThesisCard, serverClients } from "@/lib/server";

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
    return json({
      type: "action",
      icon: `${origin}/api/og/${id}`,
      title: `${c.title}: ${q}`,
      description: `“${c.prompt}” An AI desk trades this as an on-chain perp book; the market settles itself from Pyth prices.${
        c.yes !== null ? ` Market: ${(c.yes * 100).toFixed(0)}% YES.` : ""
      }`,
      label: "Bet",
      disabled: !open,
      ...(open ? {} : { error: { message: c.market ? "Trading closed" : "No market open yet" } }),
      links: {
        actions: [
          { type: "transaction", label: "Back YES · 10", href: `${base}?side=yes&amount=10` },
          { type: "transaction", label: "Fade NO · 10", href: `${base}?side=no&amount=10` },
          {
            type: "transaction",
            label: "Back YES",
            href: `${base}?side=yes&amount={amount}`,
            parameters: [{ type: "number", name: "amount", label: "USDC amount", required: true, min: 1 }],
          },
        ],
      },
    });
  } catch (e) {
    return json({ message: `thesis not found: ${(e as Error).message}` }, 404);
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
  try {
    const c = await loadThesisCard(Number(id));
    if (!c.market || c.market.resolved || Date.now() / 1000 >= c.endTs) return json({ message: "market is not open" }, 400);
    const { connection, pm } = serverClients();
    const m = c.t.pmMarket;
    const yesMint = pm.yesMint(m), noMint = pm.noMint(m);
    const p = side === "yes" ? c.yes! : 1 - c.yes!;
    const minOut = Math.floor(((amount * 0.98) / Math.max(p, 0.01)) * 0.9 * 1e6); // 2% fee, 10% slippage
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), // pm-AMM swaps can use >400k CUs
      createAssociatedTokenAccountIdempotentInstruction(account, getAssociatedTokenAddressSync(COLLATERAL, account), account, COLLATERAL),
      createAssociatedTokenAccountIdempotentInstruction(account, getAssociatedTokenAddressSync(yesMint, account), account, yesMint),
      createAssociatedTokenAccountIdempotentInstruction(account, getAssociatedTokenAddressSync(noMint, account), account, noMint),
      await pm.ix.swap({
        signer: account,
        market: m,
        direction: side === "yes" ? "usdcToYes" : "usdcToNo",
        amountIn: Math.round(amount * 1e6),
        minOutput: minOut,
        creatorAuthority: mktAuthPda(c.pk),
      }),
    );
    tx.feePayer = account;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    return json({
      type: "transaction",
      transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
      message: `${side === "yes" ? "Backed" : "Faded"} “${c.title}” with ${amount} USDC`,
    });
  } catch (e) {
    return json({ message: (e as Error).message.split("\n")[0] }, 500);
  }
}
