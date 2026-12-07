import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { BN, BENCH_CASH, MICRO, normFeedId, memoHash } from "../packages/client/src/index.ts";
import { Desk } from "../agent/src/desk.ts";
import { env } from "../agent/src/env.ts";
import { exampleEvidence } from "../packages/client/src/evidence-fixtures.ts";
import { saveMemo } from "../agent/src/memos.ts";

test("desk commits fresh evidence-backed proposals, handles slow research and never executes a blocked one", async (testContext) => {
  const dir = mkdtempSync(join(tmpdir(), "thesis-evidence-"));
  const previous = env.memoDir;
  env.memoDir = dir;
  const now = Math.floor(Date.now() / 1000);
  let clock = now;
  testContext.mock.method(Date, "now", () => clock * 1000);
  const key = Keypair.generate();
  const pk = Keypair.generate().publicKey;
  let committed: unknown[] = [];
  let executions = 0;
  const feedId = "ab".repeat(32);
  const chain = {
    signer: key, connection: new Connection("http://127.0.0.1:8899"),
    latestPrices: async () => ({ prices: new Map([[normFeedId(feedId), { usd: 200, publishTime: clock }]]) }),
    program: { methods: { commitDecision: (...args: unknown[]) => {
      committed = args;
      return { accountsPartial: () => ({ rpc: async () => "synthetic-test-signature" }) };
    } } },
  };
  // Private orchestration is exercised with fake infrastructure; no RPC or model calls.
  const desk = new Desk(chain as never) as any;
  desk.brain = { model: "test", decide: async (ctx: any) => {
    assert.equal(ctx.evidence[0].coinId, "solana");
    return { research: "Synthetic test", decision: { action: "deploy", headline: "Test proposal", confidence: 0.5,
      legs: [{ symbol: "SOL", weight: 1 }], stop: null } };
  } };
  desk.evidence = { collect: async () => [{ ...exampleEvidence(now), priceUsd: 220 }] };
  desk.execute = async () => { executions++; };
  const thesis = {
    params: { benchmarkMarket: BENCH_CASH, endTs: new BN(now + 86400), targetExcessBps: 300, maxLeverageBps: 20000,
      maxLegs: 3, maxTurnoverBps: 5000, minRebalanceInterval: new BN(3600) },
    status: { drafting: {} }, title: Buffer.from("Test"), prompt: Buffer.from("Test thesis"), arena: PublicKey.default,
    legs: [], legCount: 0, cash: new BN(10_000 * MICRO), initialNav: new BN(10_000 * MICRO), desk: 0,
    freezeTs: new BN(now + 80000), journalCount: 0, pendingEntry: null,
  };
  try {
    await desk.underwrite(pk, thesis, [{ index: 0, symbol: "SOL", feedId, active: true, maxLeverageBps: 30000 }], [{ settled: 0 }], now);
    assert.deepEqual(committed[0], { hold: {} });
    assert.equal(executions, 0);
    const json = readFileSync(join(dir, pk.toBase58(), "0.json"), "utf8");
    const memo = JSON.parse(json);
    assert.equal(memo.risk.outcome, "blocked");
    assert.equal(memo.evidence[0].priceUsd, 220);
    assert.equal(memo.decision.action, "deploy", "original rejected decision is preserved");
    assert.equal(memo.proposed[0].qty, 50_000_000);
    assert.deepEqual(memo.sized, []);
    assert.deepEqual(committed[1], memoHash(json));
    desk.evidence = { collect: async () => [exampleEvidence(now)] };
    (chain.program as any).account = { thesis: { fetch: async () => thesis } };
    thesis.journalCount = 1;
    await desk.underwrite(pk, thesis, [{ index: 0, symbol: "SOL", feedId, active: true, maxLeverageBps: 30000 }], [{ settled: 0 }], now);
    assert.deepEqual(committed[0], { deploy: {} });
    assert.equal(executions, 1);
    const approvedJson = readFileSync(join(dir, pk.toBase58(), "1.json"), "utf8");
    assert.equal(JSON.parse(approvedJson).risk.outcome, "approved");
    assert.deepEqual(committed[1], memoHash(approvedJson));
    desk.evidence = { collect: async () => [exampleEvidence(clock)] };
    const decide = desk.brain.decide;
    desk.brain.decide = async (ctx: unknown) => { const result = await decide(ctx); clock += 601; return result; };
    thesis.journalCount = 2;
    await desk.underwrite(pk, thesis, [{ index: 0, symbol: "SOL", feedId, active: true, maxLeverageBps: 30000 }], [{ settled: 0 }], now);
    const slowMemo = JSON.parse(readFileSync(join(dir, pk.toBase58(), "2.json"), "utf8"));
    assert.equal(slowMemo.risk.outcome, "approved");
    assert.equal(slowMemo.evidence[0].fetchedAt - slowMemo.research_evidence[0].fetchedAt, 601);
    assert.equal(slowMemo.inputs.execution_oracle_marks[0].publish_time, clock);
    assert.equal(executions, 2);
  } finally { env.memoDir = previous; rmSync(dir, { recursive: true, force: true }); }
});

test("resumed execution rejects expired evidence and altered memos before any rebalance", async () => {
  const dir = mkdtempSync(join(tmpdir(), "thesis-resume-"));
  const previous = env.memoDir;
  env.memoDir = dir;
  const now = Math.floor(Date.now() / 1000);
  const pk = Keypair.generate().publicKey;
  const feedId = "ab".repeat(32);
  const sized = [{ symbol: "SOL", market: 0, qty: 50_000_000, weight: 1 }];
  const memo = { kind: "deploy", decision: {}, sized, evidence: [exampleEvidence(now - 301)] };
  const entry = { committedSlot: new BN(0), memoHash: saveMemo(pk.toBase58(), 0, memo).hash, stop: null };
  const chain = {
    signer: Keypair.generate(), connection: Object.assign(new Connection("http://127.0.0.1:8899"), { getSlot: async () => 1 }),
    entry: async () => entry,
    latestPrices: async () => ({ updateData: [], prices: new Map([[normFeedId(feedId), { usd: 200, publishTime: now }]]) }),
  };
  const desk = new Desk(chain as never) as any;
  let rebalances = 0;
  desk.postAndRebalance = async () => { rebalances++; return []; };
  const thesis = { legs: [], legCount: 0, status: { drafting: {} }, params: { benchmarkMarket: BENCH_CASH } };
  try {
    await assert.rejects(() => desk.execute(pk, thesis, [{ index: 0, symbol: "SOL", feedId }], 0, sized), /Execution risk check failed/);
    saveMemo(pk.toBase58(), 0, { ...memo, evidence: [exampleEvidence(now)] });
    await assert.rejects(() => desk.execute(pk, thesis, [{ index: 0, symbol: "SOL", feedId }], 0, sized), /does not match/);
    assert.equal(rebalances, 0);
  } finally { env.memoDir = previous; rmSync(dir, { recursive: true, force: true }); }
});
