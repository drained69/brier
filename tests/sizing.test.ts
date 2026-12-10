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

import { volTargetWeights } from "../agent/src/sizing.ts";

// Deterministic hourly series with a given per-step log-return pattern.
const series = (start: number, rets: number[]) => {
  let p = start;
  return [[0, p] as [number, number], ...rets.map((r, i) => [(i + 1) * 3_600_000, (p *= Math.exp(r))] as [number, number])];
};
const wiggle = (amp: number, n = 168) => Array.from({ length: n }, (_, i) => (i % 2 ? amp : -amp) * (1 + (i % 5) / 10));

test("vol target scales a hot book down to the target, never up", () => {
  const history = { SOL: series(60, wiggle(0.02)), BTC: series(90_000, wiggle(0.005)) };
  const hot = volTargetWeights([{ symbol: "SOL", weight: 2 }], history, 1);
  assert.ok(hot.scale < 1 && hot.volBefore! > 1, `scale ${hot.scale} vol ${hot.volBefore}`);
  assert.ok(Math.abs(hot.targets[0].weight - 2 * hot.scale) < 1e-12);
  assert.match(hot.notes[0], /scaled weights/);
  const calm = volTargetWeights([{ symbol: "BTC", weight: 0.5 }], history, 1);
  assert.equal(calm.scale, 1);
  assert.equal(calm.targets[0].weight, 0.5);
});

test("vol target leaves the book alone without history or when off", () => {
  const history = { SOL: series(60, wiggle(0.02)) };
  const missing = volTargetWeights([{ symbol: "SOL", weight: 2 }, { symbol: "NVDA", weight: 1 }], history, 1);
  assert.equal(missing.scale, 1);
  assert.match(missing.notes[0], /no CoinGecko history for NVDA/);
  assert.equal(volTargetWeights([{ symbol: "SOL", weight: 2 }], history, 0).scale, 1);
  assert.deepEqual(volTargetWeights([], history, 1).targets, []);
});
