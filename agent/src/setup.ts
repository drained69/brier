/**
 * One-time devnet setup: create the Config (agent key + collateral mint) and
 * write the market universe on-chain. Idempotent: re-run to sync markets.
 */
import { MARKET_UNIVERSE, configPda, deskPda } from "@thesis-desk/client";
import { Chain, bn } from "./chain.js";
import { PublicKey } from "@solana/web3.js";
import { env } from "./env.js";

const admin = env.adminKeypair();
const agent = env.agentKeypair().publicKey;
const chain = new Chain(admin);

const existing = await chain.program.account.config.fetchNullable(configPda());
if (!existing) {
  const sig = await chain.program.methods
    .initConfig(env.treasury ?? admin.publicKey, bn(Math.round(env.creationFeeSol * 1e9)))
    .accountsPartial({ admin: admin.publicKey, collateralMint: env.collateralMint })
    .rpc();
  console.log(`config created: ${sig}`);
} else {
  console.log(`config exists (${existing.deskCount} desks, ${existing.marketCount} markets)`);
}

// Desks: DESKS="Claude:claude-opus-5-5:<pubkey>,Qwen:nosana/qwen3.5:<pubkey>" (default: one Claude desk = agent key)
const defaultName = env.provider === "gemini" ? "Gemini" : env.provider === "anthropic" ? "Claude" : "Desk";
const deskSpecs = (process.env.DESKS ?? `${defaultName}:${env.model}:${agent.toBase58()}`).split(",").map((d) => {
  const [name, model, key] = d.split(":");
  return { name, model, key: new PublicKey(key) };
});
const cfgD = await chain.config();
for (const [i, d] of deskSpecs.entries()) {
  if (i < cfgD.deskCount) {
    const cur = await chain.program.account.desk.fetch(deskPda(i));
    if (!cur.key.equals(d.key) || !cur.active) {
      await chain.program.methods.updateDesk(d.key, true).accountsPartial({ admin: admin.publicKey, config: configPda(), desk: deskPda(i) }).rpc();
      console.log(`desk ${i} key -> ${d.key.toBase58()}`);
    }
    continue;
  }
  await chain.program.methods.addDesk(d.key, d.name, d.model).accountsPartial({ admin: admin.publicKey, config: configPda(), desk: deskPda(i) }).rpc();
  console.log(`desk ${i} added: ${d.name} (${d.model}) ${d.key.toBase58()}`);
}

const cfg0 = await chain.config();
const wantFee = Math.round(env.creationFeeSol * 1e9);
const wantTreasury = env.treasury ?? admin.publicKey;
if (cfg0.creationFeeLamports.toNumber() !== wantFee || !cfg0.treasury.equals(wantTreasury)) {
  await chain.program.methods.setFees(wantTreasury, bn(wantFee)).accountsPartial({ admin: admin.publicKey, config: configPda() }).rpc();
  console.log(`fees set: ${env.creationFeeSol} SOL -> ${wantTreasury.toBase58()}`);
}
const cfg = await chain.config();
const onchain = chain.markets(cfg);
for (const [i, m] of MARKET_UNIVERSE.entries()) {
  const cur = onchain[i];
  if (cur && cur.symbol === m.symbol && cur.feedId === m.feedId && cur.maxLeverageBps === m.maxLeverageBps && cur.active) continue;
  if (i > onchain.length) throw new Error("markets out of order");
  await chain.program.methods
    .upsertMarket(i, m.symbol, Array.from(Buffer.from(m.feedId, "hex")), m.maxLeverageBps, true)
    .accountsPartial({ admin: admin.publicKey, config: configPda() })
    .rpc();
  console.log(`market ${i} ${m.symbol} set`);
  onchain[i] = { index: i, symbol: m.symbol, feedId: m.feedId, maxLeverageBps: m.maxLeverageBps, active: true };
}
console.log("setup complete");
