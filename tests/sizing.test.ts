import { test } from "node:test";
import assert from "node:assert/strict";
import { size } from "../agent/src/sizing.ts";

const markets = new Map([
  ["BTC", { index: 1, usd: 100_000, maxLeverage: 3 }],
  ["NVDA", { index: 6, usd: 150, maxLeverage: 2 }],
  ["SOL", { index: 0, usd: 200, maxLeverage: 3 }],
]);
const base = { navUsd: 10_000, maxLeverage: 3, maxLegs: 4, maxTurnover: null as number | null, markets, current: [] };
const gross = (legs: { weight: number }[]) => legs.reduce((s, l) => s + Math.abs(l.weight), 0);

test("converts weights to micro quantities", () => {
  const { legs } = size({ ...base, targets: [{ symbol: "BTC", weight: 1 }, { symbol: "SOL", weight: -0.5 }] });
  assert.deepEqual(legs.map((l) => [l.symbol, l.qty]), [["BTC", 100_000], ["SOL", -25_000_000]]);
});

test("scales gross, clips per-leg caps, drops unknown symbols", () => {
  const { legs, notes } = size({ ...base, targets: [{ symbol: "NVDA", weight: 5 }, { symbol: "BTC", weight: 3 }, { symbol: "DOGE", weight: 1 }] });
  assert.ok(gross(legs) <= 3 * 0.97 + 1e-9);
  assert.ok(Math.abs(legs.find((l) => l.symbol === "NVDA")!.weight) <= 2 * 0.97);
  assert.ok(notes.some((n) => n.includes("DOGE")));
});

test("respects max legs", () => {
  const { legs } = size({ ...base, maxLegs: 2, targets: [{ symbol: "BTC", weight: 0.5 }, { symbol: "SOL", weight: -0.9 }, { symbol: "NVDA", weight: 0.1 }] });
  assert.deepEqual(legs.map((l) => l.symbol).sort(), ["BTC", "SOL"]);
});

test("turnover cap moves part of the way", () => {
  const { legs, notes } = size({ ...base, maxTurnover: 0.5, current: [{ market: 1, qty: 100_000 }], targets: [{ symbol: "BTC", weight: -1 }] });
  // traded notional must fit 50% * 0.97 of NAV
  const traded = (Math.abs(legs[0].qty - 100_000) / 1e6) * 100_000;
  assert.ok(traded <= 10_000 * 0.5 * 0.97 + 1);
  assert.ok(notes.some((n) => n.includes("turnover")));
});
