/**
 * Brier agent: watches every thesis, underwrites new ones with its model,
 * commits memo hashes on-chain, rebalances within the mandate using freshly
 * posted Pyth prices, launches pm-AMM markets, and settles at the deadline.
 */
import { Chain } from "./chain.js";
import { Desk } from "./desk.js";
import { env } from "./env.js";
import { checkMemoBaseUrl, serveMemos } from "./memos.js";

const once = process.argv.includes("--once");
// A dropped connection in a background request (websocket, keep-alive socket) must not kill the desk.
const msg = (e: unknown) => (e instanceof Error ? `${e.message}${e.cause instanceof Error ? ` (${e.cause.message})` : ""}` : String(e));
process.on("unhandledRejection", (e) => console.error(`[agent] unhandled rejection: ${msg(e)}`));
process.on("uncaughtException", (e) => console.error(`[agent] uncaught exception: ${msg(e)}`));
const chain = new Chain(env.agentKeypair());
const desk = new Desk(chain);
console.log(`[agent] ${chain.signer.publicKey.toBase58()} (model: ${env.offline ? "offline" : env.model}, prices: ${chain.priceSource})`);

for (const issue of checkMemoBaseUrl()) console.warn(`[memos] warning: ${issue}`);
if (!once) serveMemos();
for (;;) {
  try {
    await desk.tick();
  } catch (e) {
    console.error("[agent] tick failed:", (e as Error).message);
  }
  if (once) break;
  // Normal cadence, except around deadlines: on-chain Pyth accounts are
  // overwritten every few seconds, so settlement must catch the first print.
  const until = Date.now() + env.pollSecs * 1000;
  while (Date.now() < until) {
    const next = desk.nextDeadline();
    const now = Date.now() / 1000;
    if (env.keeper && next !== null && next - now < 20) {
      await desk.settleDue().catch((e) => console.error("[agent] settle loop:", (e as Error).message));
      await new Promise((r) => setTimeout(r, 1000));
    } else await new Promise((r) => setTimeout(r, 2000));
  }
}
