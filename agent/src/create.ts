/**
 * Create a thesis (one desk) or a Model Arena (2-4 desks) from the command line,
 * the same transactions the web form sends.
 *
 *   pnpm --filter @thesis-desk/agent run create -- --title "SOL over ETH" \
 *     --prompt "Solana activity keeps outpacing Ethereum this week" \
 *     --hours 6 --bench BTC --target 0.5 --lev 2 --legs 3 --desks 0
 *   (--desks 0,1 creates an arena; --bench CASH for absolute return)
 */
import { parseArgs } from "node:util";
import { BENCH_CASH, arenaPda, configPda, deskPda, thesisPda } from "@thesis-desk/client";
import { Chain, bn } from "./chain.js";
import { env } from "./env.js";

const { values: a } = parseArgs({
  options: {
    title: { type: "string" },
    prompt: { type: "string" },
    hours: { type: "string", default: "6" },
    bench: { type: "string", default: "CASH" },
    target: { type: "string", default: "0" }, // excess return needed for YES, in %
    lev: { type: "string", default: "2" },
    legs: { type: "string", default: "3" },
    turnover: { type: "string", default: "50" }, // % of NAV per rebalance
    interval: { type: "string", default: "1800" }, // seconds between rebalances
    desks: { type: "string", default: "0" },
  },
});
if (!a.title || !a.prompt) throw new Error("--title and --prompt are required");

const chain = new Chain(env.adminKeypair());
const me = chain.signer.publicKey;
const cfg = await chain.config();
const markets = chain.markets(cfg);
const bench = a.bench!.toUpperCase() === "CASH" ? BENCH_CASH : markets.find((m) => m.symbol === a.bench!.toUpperCase())?.index;
if (bench === undefined) throw new Error(`unknown benchmark ${a.bench}`);

const params = {
  endTs: bn(Math.floor(Date.now() / 1000) + Math.round(Number(a.hours) * 3600)),
  benchmarkMarket: bench,
  targetExcessBps: Math.round(Number(a.target) * 100),
  maxLeverageBps: Math.round(Number(a.lev) * 10_000),
  maxLegs: Number(a.legs),
  maxTurnoverBps: Math.round(Number(a.turnover) * 100),
  minRebalanceInterval: bn(Number(a.interval)),
};
const desks = a.desks!.split(",").map(Number);
const id = cfg.thesisCount.toNumber();

if (desks.length === 1) {
  const sig = await chain.program.methods
    .createThesis(a.title, a.prompt, params, desks[0])
    .accountsPartial({ creator: me, config: configPda(), treasury: cfg.treasury, desk: deskPda(desks[0]), thesis: thesisPda(id) })
    .rpc();
  console.log(`thesis #${id} created: ${thesisPda(id).toBase58()}\n  tx ${sig}`);
} else {
  const aid = cfg.arenaCount.toNumber();
  const arena = arenaPda(aid);
  const joins = await Promise.all(
    desks.map((_, slot) =>
      chain.program.methods.joinArena(slot).accountsPartial({ payer: me, config: configPda(), arena, thesis: thesisPda(id + slot) }).instruction(),
    ),
  );
  const sig = await chain.program.methods
    .createArena(a.title, a.prompt, params, Buffer.from(desks))
    .accountsPartial({ creator: me, config: configPda(), treasury: cfg.treasury, arena })
    .remainingAccounts(desks.map((d) => ({ pubkey: deskPda(d), isSigner: false, isWritable: false })))
    .postInstructions(joins)
    .rpc();
  console.log(`arena #${aid} created with books #${id}-#${id + desks.length - 1}: ${arena.toBase58()}\n  tx ${sig}`);
}
