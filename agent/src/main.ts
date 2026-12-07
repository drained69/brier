/**
 * Thesis Desk agent: watches every thesis, underwrites new ones with Claude,
 * commits memo hashes on-chain, rebalances within the mandate using freshly
 * posted Pyth prices, launches pm-AMM markets, and settles at the deadline.
 */
import { Chain } from "./chain.js";
import { Desk } from "./desk.js";
import { env } from "./env.js";
import { serveMemos } from "./memos.js";

const once = process.argv.includes("--once");
const chain = new Chain(env.agentKeypair());
const desk = new Desk(chain);
console.log(`[agent] ${chain.signer.publicKey.toBase58()} on ${env.rpcUrl} (model: ${env.offline ? "offline" : env.model})`);

if (!once) serveMemos();
for (;;) {
  try {
    await desk.tick();
  } catch (e) {
    console.error("[agent] tick failed:", (e as Error).message);
  }
  if (once) break;
  await new Promise((r) => setTimeout(r, env.pollSecs * 1000));
}
