// Tokenized-stock mappings, perp funding/open interest and Solana DEX liquidity from the CoinGecko API.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COIN_IDS, COINGECKO_ATTRIBUTION, PERP_UNDERLYINGS, SOLANA_MINTS, CoinGeckoEvidence, bookFundingCarry, coinNote,
  parseDexLiquidity, summarizePerps,
} from "../packages/client/src/coingecko.ts";
import { evaluateRisk } from "../packages/client/src/evidence.ts";
import { MARKET_UNIVERSE, EVIDENCE_SYMBOLS } from "../packages/client/src/markets.ts";
import { exampleEvidence, FIXTURE_TIME as now } from "../packages/client/src/evidence-fixtures.ts";

test("every listed market has a CoinGecko price ID, a perp underlying and a Solana mint where one exists", () => {
  for (const m of MARKET_UNIVERSE) {
    assert.ok(COIN_IDS[m.symbol], `${m.symbol} has a CoinGecko ID`);
    assert.ok(PERP_UNDERLYINGS[m.symbol], `${m.symbol} has a perp underlying`);
    if (m.assetType === "equity") {
      assert.match(COIN_IDS[m.symbol], /-xstock$/, `${m.symbol} prices off its Backed xStock`);
      assert.ok(SOLANA_MINTS[m.symbol]?.startsWith("Xs"), `${m.symbol} has its xStock mint`);
      assert.match(coinNote(m.symbol)!, /tokenized share on Solana/);
    }
  }
  assert.deepEqual([...EVIDENCE_SYMBOLS], MARKET_UNIVERSE.map((m) => m.symbol));
  assert.equal(COINGECKO_ATTRIBUTION.text, "Data by CoinGecko API");
  // Wrapped variants exist on CoinGecko; the mapping uses the canonical xStock IDs.
  assert.ok(Object.values(COIN_IDS).every((id) => !id.startsWith("wrapped-")));
});

const ticker = (o: Record<string, unknown>) => ({
  market: "Venue", contract_type: "perpetual", coin_id: "bitcoin", rwa_id: null, funding_rate: 0.01, open_interest: 1e9, volume_24h: 2e9, ...o,
});

test("perp summary: exact underlying only, OI-weighted median funding, totals and top venue", () => {
  const s = summarizePerps([
    ticker({ market: "A", funding_rate: 0.01, open_interest: 5e9 }),
    ticker({ market: "B", funding_rate: 0.05, open_interest: 1e9 }),
    ticker({ market: "C", funding_rate: -0.02, open_interest: 1e9 }),
    ticker({ market: "Expired", contract_type: "futures", open_interest: 9e9 }),
    ticker({ market: "Other coin", coin_id: "tether-gold", open_interest: 9e9 }),
    ticker({ market: "No OI", open_interest: null }),
    ticker({ market: "No funding", funding_rate: null, open_interest: 1e9, volume_24h: "bad" }),
  ], "bitcoin")!;
  assert.equal(s.venues, 4);
  assert.equal(s.openInterestUsd, 8e9);
  assert.equal(s.volume24hUsd, 6e9);
  assert.equal(s.fundingRatePct, 0.01); // A holds 5/7 of funded OI, so the weighted median is A's rate
  assert.equal(s.topVenue, "A");
  // RWA underlyings (gold, equities) match on rwa_id.
  assert.equal(summarizePerps([ticker({ coin_id: null, rwa_id: "nvidia", funding_rate: 0 })], "nvidia")!.fundingRatePct, 0);
  assert.equal(summarizePerps([], "bitcoin"), null);
  assert.equal(summarizePerps({ error: "x" }, "bitcoin"), null);
  assert.equal(summarizePerps([ticker({ funding_rate: null })], "bitcoin")!.fundingRatePct, null);
});

test("book funding carry: longs pay positive funding, shorts earn it, coverage counts gross weight", () => {
  const perps = { BTC: { venues: 1, openInterestUsd: 1, volume24hUsd: 1, fundingRatePct: 0.01, topVenue: "A" } };
  const long = bookFundingCarry([{ symbol: "BTC", weight: 1 }], perps);
  assert.ok(Math.abs(long.carryPct - 10.95) < 1e-9); // 0.01% × 3 × 365
  assert.equal(long.coverage, 1);
  const hedged = bookFundingCarry([{ symbol: "BTC", weight: -0.5 }, { symbol: "NVDA", weight: 0.5 }], perps);
  assert.ok(Math.abs(hedged.carryPct + 5.475) < 1e-9);
  assert.equal(hedged.coverage, 0.5);
  assert.deepEqual(bookFundingCarry([], perps), { carryPct: 0, coverage: 0 });
});

test("DEX liquidity parses GeckoTerminal strings, tolerates key case and drops empty pools", () => {
  const nvda = SOLANA_MINTS.NVDA, jup = SOLANA_MINTS.JUP, sol = SOLANA_MINTS.SOL;
  const raw = { data: { attributes: {
    token_prices: { [nvda]: "125.19", [jup.toLowerCase()]: "0.194", [sol]: "58" },
    total_reserve_in_usd: { [nvda]: "3663613.33", [jup.toLowerCase()]: "3152857.4", [sol]: "0" },
    h24_volume_usd: { [nvda]: "10354085.2" },
  } } };
  const d = parseDexLiquidity(raw, ["NVDA", "JUP", "SOL", "BTC"]);
  assert.deepEqual(Object.keys(d).sort(), ["JUP", "NVDA", "SOL"]);
  assert.equal(d.SOL, null); // answered, but no pools with liquidity
  assert.equal(d.NVDA!.reserveUsd, 3663613.33);
  assert.equal(d.NVDA!.volume24hUsd, 10354085.2);
  assert.equal(d.JUP!.volume24hUsd, null);
  assert.deepEqual(parseDexLiquidity({ status: { error_code: 401 } }, ["NVDA"]), {});
  assert.deepEqual(parseDexLiquidity(null, ["NVDA"]), {});
});

test("structure collection: one /derivatives call per underlying, one on-chain call, keys only in headers", async () => {
  const seen: string[] = [];
  const keys: (string | null)[] = [];
  const fake = (async (url, init) => {
    const u = String(url);
    seen.push(u);
    keys.push(new Headers(init?.headers).get("x-cg-pro-api-key"));
    if (u.includes("/simple/price")) return Response.json({ solana: { usd: 200, usd_24h_vol: 1e9, last_updated_at: now - 20 }, "nvidia-xstock": { usd: 125, usd_24h_vol: 1e7, last_updated_at: now - 20 } });
    if (u.includes("/market_chart")) return Response.json({ prices: exampleEvidence().history });
    if (u.includes("/derivatives")) return Response.json(u.includes("coin_ids=solana") ? [ticker({ coin_id: "solana", funding_rate: 0.04 })] : []);
    if (u.includes("/onchain/")) return Response.json({ data: { attributes: { token_prices: { [SOLANA_MINTS.SOL]: "200" }, total_reserve_in_usd: { [SOLANA_MINTS.SOL]: "1000000" }, h24_volume_usd: {} } } });
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  const ev = await new CoinGeckoEvidence("private-test-key", fake, "pro").collect(["SOL", "NVDA"], now, { structure: true });
  assert.equal(seen.filter((u) => u.includes("/derivatives")).length, 2);
  assert.ok(seen.some((u) => u.includes("rwa_ids=nvidia&contract_type=perpetual")));
  assert.equal(seen.filter((u) => u.includes("/onchain/")).length, 1);
  assert.ok(keys.every((k) => k === "private-test-key") && seen.every((u) => !u.includes("private-test-key")));
  const sol = ev.find((e) => e.symbol === "SOL")!, nvda = ev.find((e) => e.symbol === "NVDA")!;
  assert.equal(sol.perp!.fundingRatePct, 0.04);
  assert.equal(sol.dex!.reserveUsd, 1e6);
  assert.equal(nvda.perp, undefined); // CoinGecko listed no perps
  assert.equal(nvda.coinId, "nvidia-xstock");
  assert.ok(sol.sources.some((s) => s.includes("/derivatives?coin_ids=solana")) && sol.sources.some((s) => s.includes("/onchain/")));
  assert.ok(!JSON.stringify(ev).includes("private-test-key"));

  // Advisory checks are recorded but never change the outcome: a long into +0.04% funding that is 1% of the pool.
  const report = evaluateRisk({ now, evidence: [sol], current: [], proposed: [{ symbol: "SOL", qty: 50_000_000 }], oraclePrices: { SOL: 200 } });
  assert.equal(report.outcome, "approved");
  assert.equal(report.checks[0].dexReserveSharePct, 1);
  assert.equal(report.checks[0].advisories?.length, 1); // funding is against the long; 1% of reserves is at, not above, the line
  const big = evaluateRisk({ now, evidence: [sol], current: [], proposed: [{ symbol: "SOL", qty: -400_000_000 }], oraclePrices: { SOL: 200 } });
  assert.equal(big.checks[0].advisories?.length, 1); // short earns funding; 8% of the pool is flagged
  assert.match(big.checks[0].advisories![0], /Solana DEX reserves/);
  assert.equal(big.outcome, "approved");
});

test("structure lookups degrade to nothing on failure or without access", async () => {
  const fail = (async () => new Response("nope", { status: 401 })) as typeof fetch;
  const c = new CoinGeckoEvidence("k", fail, "demo");
  assert.deepEqual(await c.perps(["BTC"]), {});
  assert.deepEqual(await c.dexLiquidity(["NVDA"]), {});
  const never = (async () => { throw new Error("must not fetch"); }) as typeof fetch;
  assert.deepEqual(await new CoinGeckoEvidence(undefined, never).perps(["BTC"]), {});
  // Keyless public access: perps answered with an empty list means "none listed" (null), not a failure.
  const empty = (async () => Response.json([])) as typeof fetch;
  assert.deepEqual(await new CoinGeckoEvidence(undefined, empty, undefined, true).perps(["BTC"]), { BTC: null });
});
