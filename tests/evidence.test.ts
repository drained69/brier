import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateRisk, DEFAULT_RISK_POLICY } from "../packages/client/src/evidence.ts";
import { exampleEvidence, FIXTURE_TIME as now } from "../packages/client/src/evidence-fixtures.ts";
import { CoinGeckoEvidence } from "../agent/src/coingecko.ts";

const base = () => ({ now, evidence: [exampleEvidence()], current: [] as { symbol: string; qty: number }[], proposed: [{ symbol: "SOL", qty: 50_000_000 }], oraclePrices: { SOL: 200 } });

test("healthy observations pass; actual target exposure is recorded", () => {
  const report = evaluateRisk(base());
  assert.equal(report.outcome, "approved");
  assert.equal(report.checks[0].notionalUsd, 10_000);
  assert.equal(report.checks[0].volumeCapUsd, 100_000);
  assert.equal(report.checks[0].oraclePriceUsd, 200);
  assert.equal(report.checks[0].coingeckoPriceUsd, 200);
});

test("unsafe observations block long and short exposure", () => {
  for (const mutate of [
    (e: ReturnType<typeof exampleEvidence>) => { e.updatedAt = now - 301; },
    (e: ReturnType<typeof exampleEvidence>) => { e.fetchedAt = now + 31; },
    (e: ReturnType<typeof exampleEvidence>) => { e.updatedAt = now + 31; },
    (e: ReturnType<typeof exampleEvidence>) => { e.priceUsd = 220; },
    (e: ReturnType<typeof exampleEvidence>) => { e.priceUsd = NaN; },
    (e: ReturnType<typeof exampleEvidence>) => { e.volume24hUsd = 1_000_000; },
    (e: ReturnType<typeof exampleEvidence>) => { e.volume24hUsd = 0; },
    (e: ReturnType<typeof exampleEvidence>) => { e.history = []; },
    (e: ReturnType<typeof exampleEvidence>) => { e.history = e.history!.slice(-2); },
    (e: ReturnType<typeof exampleEvidence>) => { e.history!.splice(20, 5); },
    (e: ReturnType<typeof exampleEvidence>) => { e.history = e.history!.map(([t], i) => [t, i < 80 ? 400 : 200]); },
  ]) for (const sign of [1, -1]) {
    const input = base(); mutate(input.evidence[0]); input.proposed[0].qty *= sign;
    assert.equal(evaluateRisk(input).outcome, "blocked");
  }
});

test("missing data permits reductions and closes but blocks increases and flips", () => {
  for (const [old, qty, expected] of [[50, 0, "approved"], [50, 20, "approved"], [-50, -20, "approved"], [50, 50, "approved"], [50, 51, "blocked"], [50, -1, "blocked"], [-50, 1, "blocked"]] as const) {
    const input = { ...base(), evidence: [], current: [{ symbol: "SOL", qty: old * 1e6 }], proposed: qty ? [{ symbol: "SOL", qty: qty * 1e6 }] : [] };
    assert.equal(evaluateRisk(input).outcome, expected);
  }
});

test("one unsafe leg blocks the entire multi-asset proposal; unsupported assets fail closed", () => {
  const input = base(); input.proposed.push({ symbol: "NVDA", qty: 1_000_000 });
  const report = evaluateRisk(input);
  assert.equal(report.outcome, "blocked");
  assert.equal(report.checks[0].passed, true);
  assert.equal(report.checks[1].passed, false);
});

test("execution-time evaluation expires an otherwise approved commitment", () => {
  const input = base();
  assert.equal(evaluateRisk(input).outcome, "approved");
  input.now += 301;
  assert.equal(evaluateRisk(input).outcome, "blocked");
});

test("invalid policies, prices and quantities cannot authorize new positions", () => {
  assert.equal(evaluateRisk({ ...base(), policy: { ...DEFAULT_RISK_POLICY, maxAgeSecs: NaN } }).outcome, "blocked");
  assert.equal(evaluateRisk({ ...base(), oraclePrices: { SOL: 0 } }).outcome, "blocked");
  assert.equal(evaluateRisk({ ...base(), proposed: [{ symbol: "SOL", qty: NaN }] }).outcome, "blocked");
});

test("collector uses exact IDs, keeps credentials in headers, and preserves provider observations", async () => {
  const seen: { url: string; key: string | null }[] = [];
  const fake = (async (url, init) => {
    seen.push({ url: String(url), key: new Headers(init?.headers).get("x-cg-pro-api-key") });
    return Response.json(String(url).includes("/simple/price")
      ? { solana: { usd: 200, usd_24h_vol: 1e9, last_updated_at: now - 20 } }
      : { prices: exampleEvidence().history });
  }) as typeof fetch;
  const evidence = await new CoinGeckoEvidence("private-test-key", fake).collect(["SOL", "SOL", "DOGE"], now);
  assert.equal(seen.length, 2);
  assert.ok(seen[0].url.includes("ids=solana"));
  assert.ok(seen.every((s) => s.key === "private-test-key" && !s.url.includes("private-test-key")));
  assert.equal(evidence[0].updatedAt, now - 20);
  assert.equal(evidence[1].status, "unsupported");
  assert.ok(!JSON.stringify(evidence).includes("private-test-key"));
  assert.equal(evaluateRisk({ ...base(), evidence }).outcome, "approved");
});

test("collector handles missing key, HTTP failure, invalid JSON and missing history without bypass", async () => {
  const never = (async () => { throw new Error("must not fetch"); }) as typeof fetch;
  assert.equal((await new CoinGeckoEvidence(undefined, never).collect(["SOL"], now))[0].status, "unavailable");
  for (const fake of [
    (async () => new Response("private-test-key", { status: 429 })) as typeof fetch,
    (async () => new Response("not-json")) as typeof fetch,
    (async () => Response.json({})) as typeof fetch,
  ]) {
    const evidence = await new CoinGeckoEvidence("private-test-key", fake).collect(["SOL"], now);
    assert.equal(evaluateRisk({ ...base(), evidence }).outcome, "blocked");
    assert.ok(!JSON.stringify(evidence).includes("private-test-key"));
  }
});

test("collector falls back to the free Demo API when the key isn't a Pro key, and remembers it", async () => {
  const seen: { url: string; pro: string | null; demo: string | null }[] = [];
  const fake = (async (url, init) => {
    const h = new Headers(init?.headers);
    seen.push({ url: String(url), pro: h.get("x-cg-pro-api-key"), demo: h.get("x-cg-demo-api-key") });
    if (String(url).startsWith("https://pro-api.")) return new Response("{}", { status: 401 });
    return Response.json(String(url).includes("/simple/price")
      ? { solana: { usd: 200, usd_24h_vol: 1e9, last_updated_at: now - 20 } }
      : { prices: exampleEvidence().history });
  }) as typeof fetch;
  const evidence = await new CoinGeckoEvidence("demo-test-key", fake).collect(["SOL"], now);
  assert.equal(evidence[0].status, "available");
  // pro attempt, demo retry for price, then the chart goes straight to demo
  assert.deepEqual(seen.map((s) => (s.url.startsWith("https://pro-api.") ? "pro" : "demo")), ["pro", "demo", "demo"]);
  assert.equal(seen[2].demo, "demo-test-key");
  assert.ok(evidence[0].sources.every((u) => u.startsWith("https://api.coingecko.com/")));
});
