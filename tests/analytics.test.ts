import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alignSeries,
  annualizedVol,
  bookVol,
  correlation,
  covariance,
  historicalStopHitRate,
  maxDrawdown,
  replayBook,
  touchProbability,
  volTarget,
  type Series,
} from "../packages/client/src/index.ts";

const H = 3_600_000;
const series = (p: number[], t0 = 0, step = H): Series => p.map((x, i) => [t0 + i * step, x]);

test("alignSeries samples every series on one grid with last-known prices", () => {
  const a = series([1, 2, 3, 4]);
  const b: Series = [[0, 10], [2.5 * H, 20], [4 * H, 30]];
  const { t, prices } = alignSeries({ A: a, B: b }, H);
  assert.deepEqual(t, [0, H, 2 * H, 3 * H]);
  assert.deepEqual(prices.B, [10, 10, 10, 20]);
  assert.deepEqual(prices.A, [1, 2, 3, 4]);
});

test("volatility, correlation and drawdown match hand calculations", () => {
  // Alternating ±10% log moves: hourly stdev 0.1 (with n-1), annualized by sqrt(8760).
  const p = [100];
  for (let i = 0; i < 200; i++) p.push(p.at(-1)! * Math.exp(i % 2 ? -0.1 : 0.1));
  const v = annualizedVol(p, H);
  assert.ok(Math.abs(v - 0.1 * Math.sqrt(8760) * Math.sqrt(200 / 199)) < 1e-9, `vol ${v}`);
  assert.ok(Math.abs(correlation(p, p) - 1) < 1e-12);
  assert.ok(Math.abs(correlation(p, p.map((x) => 1 / x)) + 1) < 1e-12);
  assert.ok(Math.abs(maxDrawdown([100, 120, 90, 130, 117]) - 0.25) < 1e-12);
});

test("a perfectly hedged pair has zero book volatility; volTarget only scales down", () => {
  const p = [100, 110, 99, 120, 108];
  const { prices } = alignSeries({ A: series(p), B: series(p.map((x) => x * 2)) }, H);
  const covOf = covariance(prices, H);
  const hedged = [{ symbol: "A", weight: 1 }, { symbol: "B", weight: -1 }];
  assert.ok(bookVol(hedged, covOf) < 1e-9);
  const naked = [{ symbol: "A", weight: 2 }];
  const vol = bookVol(naked, covOf);
  const r = volTarget(naked, covOf, vol / 4);
  assert.ok(Math.abs(r.scale - 0.25) < 1e-9 && Math.abs(r.volAfter - vol / 4) < 1e-9);
  assert.equal(volTarget(naked, covOf, vol * 2).scale, 1, "never scales up");
});

test("replayBook: fixed-quantity book with entry fee, vs benchmark", () => {
  const aligned = alignSeries({ SOL: series([100, 110, 120]), ETH: series([1000, 1000, 900]) }, H);
  const r = replayBook([{ symbol: "SOL", weight: 1 }, { symbol: "ETH", weight: -0.5 }], aligned, "ETH", H, 5)!;
  // gross 1.5x pays 7.5 bps; SOL +20% on 1.0, ETH -10% on -0.5 => +25%
  assert.ok(Math.abs(r.returnPct - (25 - 0.075)) < 1e-9, `return ${r.returnPct}`);
  assert.ok(Math.abs(r.benchReturnPct + 10) < 1e-9);
  assert.ok(Math.abs(r.excessPct - (35 - 0.075)) < 1e-9);
  assert.equal(replayBook([{ symbol: "BTC", weight: 1 }], aligned, null, H), null, "missing history -> null");
});

test("stop statistics: model touch probability and historical hit rate", () => {
  // At the money: certain touch. Far away with tiny vol: ~0.
  assert.equal(touchProbability(100, 100, 0.5, 86_400), 1);
  assert.ok(touchProbability(100, 50, 0.01, 86_400) < 1e-9);
  // 1σ away over the horizon => 2·(1−Φ(1)) ≈ 0.3173
  const vol = 0.8, T = 30 * 86_400, d = vol * Math.sqrt(T / (365 * 86_400));
  assert.ok(Math.abs(touchProbability(100, 100 * Math.exp(-d), vol, T) - 0.3173) < 1e-3);
  const { hits, windows } = historicalStopHitRate([100, 90, 100, 100, 100], H, 0.05, false, 3600);
  assert.equal(windows, 4);
  assert.equal(hits, 1);
});
