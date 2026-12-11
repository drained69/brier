/** Read-only live check. Needs a CoinGecko key; no signing key, model call or transaction. */
import { HermesClient } from "@pythnetwork/hermes-client";
import { Connection } from "@solana/web3.js";
import { evaluateRisk, MARKET_UNIVERSE, normFeedId, onchainPrices } from "@thesis-desk/client";
import { CoinGeckoEvidence, COIN_IDS } from "./coingecko.js";
import { env } from "./env.js";

async function main() {
  if (!env.coingeckoApiKey) throw new Error("Set COINGECKO_API_KEY in agent/.env. Do not paste it into chat or use NEXT_PUBLIC_*.");
  const markets = MARKET_UNIVERSE.filter((m) => COIN_IDS[m.symbol]);
  const evidence = await new CoinGeckoEvidence(env.coingeckoApiKey, fetch, process.env.COINGECKO_PLAN).collect(markets.map((m) => m.symbol), undefined, { structure: true });
  // Same price source as the desks: Hermes with PYTH_API_KEY (Pyth gates it behind a key since Aug 2026),
  // otherwise Pyth's sponsored on-chain accounts, which need no key.
  const feeds = markets.map((m) => m.feedId);
  const prices = new Map<string, { usd: number; publishTime: number }>();
  if (env.pythApiKey) {
    const hermes = new HermesClient(env.hermesUrl, { headers: { Authorization: `Bearer ${env.pythApiKey}` } });
    const data = await hermes.getLatestPriceUpdates(feeds.map((f) => "0x" + normFeedId(f)), { parsed: true });
    for (const p of data.parsed ?? []) prices.set(normFeedId(p.id), { usd: Number(p.price.price) * 10 ** p.price.expo, publishTime: p.price.publish_time });
  } else {
    for (const [id, p] of await onchainPrices(new Connection(env.rpcUrl, "confirmed"), feeds)) prices.set(normFeedId(id), p);
  }
  const now = Math.floor(Date.now() / 1000);
  // A price older than 60 s counts as unavailable (sponsored devnet accounts print every 5 to 35 s).
  const oraclePrices = Object.fromEntries(markets.map((m) => {
    const p = prices.get(normFeedId(m.feedId));
    return [m.symbol, p && now - p.publishTime <= 60 && p.publishTime <= now + 30 ? p.usd : NaN];
  }));
  const priced = markets.filter((m) => Number.isFinite(oraclePrices[m.symbol]));
  const report = evaluateRisk({ policy: env.riskPolicy, now, evidence, current: [], oraclePrices,
    proposed: priced.map((m) => ({ symbol: m.symbol, qty: Math.round(10_000 / oraclePrices[m.symbol] * 1e6) })),
  });
  console.log("Read-only live evidence check. Each proposal is a hypothetical $10,000 paper position.");
  for (const c of report.checks) {
    console.log(`${c.symbol}: ${c.passed ? "PASS" : "BLOCKED"} — ${c.reasons.join("; ")}`);
    for (const note of c.advisories ?? []) console.log(`  advisory: ${note}`);
  }
  // Market structure recorded with the evidence (perp positioning, Solana DEX liquidity) for every market.
  const usdM = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${(n / 1e3).toFixed(1)}K`);
  for (const e of evidence) {
    const perp = e.perp ? `perp OI ${usdM(e.perp.openInterestUsd)} on ${e.perp.venues} venues, funding ${e.perp.fundingRatePct === null ? "n/a" : `${e.perp.fundingRatePct.toFixed(4)}%`}/interval` : "no perp data";
    const dex = e.dex ? `Solana DEX reserves ${usdM(e.dex.reserveUsd)}` : "no Solana DEX liquidity";
    console.log(`  ${e.symbol} (${e.coinId}): ${perp}; ${dex}`);
  }
  for (const m of markets.filter((x) => !priced.includes(x))) console.log(`${m.symbol}: SKIPPED — no fresh Pyth price right now, so a desk couldn't trade it either`);
  console.log(`Oracle prices from ${env.pythApiKey ? "Pyth Hermes" : "Pyth on-chain accounts"}. Data by CoinGecko API. No transactions submitted; no model invoked.`);
  if (report.outcome === "blocked") process.exitCode = 1;
}

main().catch(() => {
  // Network SDK error bodies can contain sensitive operational details.
  console.error(env.coingeckoApiKey ? "Live data check failed. Verify provider connectivity and API access." : "Set COINGECKO_API_KEY in agent/.env before running the live check.");
  process.exitCode = 1;
});
