/** Read-only live check. No signing key, model call or transaction is needed. */
import { HermesClient } from "@pythnetwork/hermes-client";
import { evaluateRisk, MARKET_UNIVERSE, normFeedId } from "@thesis-desk/client";
import { CoinGeckoEvidence, COIN_IDS } from "./coingecko.js";
import { env } from "./env.js";

async function main() {
  if (!env.coingeckoApiKey) throw new Error("Set COINGECKO_API_KEY in agent/.env. Do not paste it into chat or use NEXT_PUBLIC_*.");
  const markets = MARKET_UNIVERSE.filter((m) => COIN_IDS[m.symbol]);
  const evidence = await new CoinGeckoEvidence(env.coingeckoApiKey, fetch, process.env.COINGECKO_PLAN).collect(markets.map((m) => m.symbol));
  const data = await new HermesClient(env.hermesUrl).getLatestPriceUpdates(markets.map((m) => m.feedId), { parsed: true });
  const now = Math.floor(Date.now() / 1000);
  const prices = new Map(data.parsed?.map((p) => [normFeedId(p.id), p.price]));
  const oraclePrices = Object.fromEntries(markets.map((m) => {
    const p = prices.get(normFeedId(m.feedId));
    const usd = p && now - p.publish_time <= 20 && p.publish_time <= now + 30 ? Number(p.price) * 10 ** p.expo : NaN;
    return [m.symbol, usd];
  }));
  const report = evaluateRisk({ policy: env.riskPolicy, now, evidence, current: [], oraclePrices,
    proposed: markets.map((m) => ({ symbol: m.symbol, qty: Math.round(10_000 / oraclePrices[m.symbol] * 1e6) })),
  });
  console.log("Read-only live evidence check. Each proposal is a hypothetical $10,000 paper position.");
  for (const c of report.checks) console.log(`${c.symbol}: ${c.passed ? "PASS" : "BLOCKED"} — ${c.reasons.join("; ")}`);
  console.log("Data by CoinGecko API. No transactions submitted; no model invoked.");
  if (report.outcome === "blocked") process.exitCode = 1;
}

main().catch(() => {
  // Network SDK error bodies can contain sensitive operational details.
  console.error(env.coingeckoApiKey ? "Live data check failed. Verify provider connectivity and API access." : "Set COINGECKO_API_KEY in agent/.env before running the live check.");
  process.exitCode = 1;
});
