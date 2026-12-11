/**
 * Solana Action (Blink): copy a desk's book straight from a post.
 * POST returns an unsigned `copy_book` transaction for `account`; the copy then
 * follows every later desk trade on-chain (paper USD, like the book). The bet
 * Blink (/api/actions/bet/<id>) shows the copy buttons next to YES / NO.
 */
import { PublicKey, Transaction } from "@solana/web3.js";
import { MAX_COPY_USD, MIN_COPY_USD, copyBookIxs, explainTxError } from "@thesis-desk/client";
import { ACTIONS_CORS, ThesisNotFound, loadThesisCard, serverClients } from "@/lib/server";

export const dynamic = "force-dynamic";
// Waits up to ~15 s for a fresh Pyth print before building the transaction.
export const maxDuration = 30;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: ACTIONS_CORS });

// The copy buttons live on the bet card, so a wallet that fetches this URL directly gets that same card.
export { GET } from "../../bet/[id]/route";

export async function OPTIONS() {
  return new Response(null, { headers: ACTIONS_CORS });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const amount = Number(new URL(req.url).searchParams.get("amount"));
  if (!Number.isFinite(amount) || amount < MIN_COPY_USD || amount > MAX_COPY_USD) {
    return json({ message: `Copy size must be between $${MIN_COPY_USD} and $${MAX_COPY_USD.toLocaleString()} (paper)` }, 400);
  }
  let account: PublicKey;
  try {
    account = new PublicKey(((await req.json()) as { account: string }).account);
  } catch {
    return json({ message: "invalid account" }, 400);
  }
  try {
    const c = await loadThesisCard(Number(id));
    if (c.status !== "live" || Date.now() / 1000 >= c.endTs) return json({ message: "This book isn't live, so it can't be copied" }, 400);
    const { connection, program } = serverClients();
    const tx = new Transaction().add(...(await copyBookIxs(program, connection, c.pk, account, amount)));
    tx.feePayer = account;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    // Fail here with a readable reason instead of handing the wallet a doomed transaction.
    const sim = await connection.simulateTransaction(tx);
    if (sim.value.err) return json({ message: explainTxError(sim.value.err, sim.value.logs ?? []) }, 400);
    return json({
      type: "transaction",
      transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
      message: `Copying “${c.title}” with $${amount.toLocaleString()} paper. Your copy now follows every trade the desk makes.`,
    });
  } catch (e) {
    if (e instanceof ThesisNotFound) return json({ message: e.message }, 404);
    return json({ message: explainTxError(e) }, 500);
  }
}
