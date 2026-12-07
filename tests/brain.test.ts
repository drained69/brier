import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { OpenAICompatBrain, type DeskContext } from "../agent/src/brain.ts";

const ctx: DeskContext = {
  title: "Gold over tech",
  prompt: "Gold beats QQQ this month",
  benchmark: "QQQ",
  targetExcessPct: 2,
  daysLeft: 30,
  maxLeverage: 2,
  maxLegs: 3,
  maxTurnoverPct: 50,
  universe: [
    { symbol: "XAU", usd: 2650, maxLeverage: 3, sessionBound: false, open: true },
    { symbol: "QQQ", usd: 510, maxLeverage: 3, sessionBound: false, open: true },
  ],
  book: [],
  navUsd: 10_000,
  initialNavUsd: 10_000,
  benchReturnPct: null,
  isFirst: true,
  trackRecord: "no settled books yet",
};

const good = {
  action: "deploy",
  headline: "Long gold, short Nasdaq",
  thesis_view: "Real yields falling.",
  legs: [
    { symbol: "XAU", weight: 0.8, rationale: "core long" },
    { symbol: "QQQ", weight: -0.6, rationale: "hedge" },
  ],
  hedge_logic: "pair",
  bear_case: "Tech earnings beat.",
  risks: ["a", "b", "c"],
  invalidation: "gold below 2500",
  stop: { symbol: "XAU", price: 2500, trigger: "below" },
  confidence: 0.55,
  sources: [],
};

test("open-model desk: prompt carries schema + track record, invalid JSON is retried, result validated", async () => {
  const seen: { model: string; messages: { role: string; content: string }[] }[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body);
      seen.push(j);
      const content = seen.length === 1 ? "sure! {not json" : `Here you go:\n${JSON.stringify(good)}`;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content, reasoning_content: "thinking..." } }] }));
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as AddressInfo).port;
  try {
    const brain = new OpenAICompatBrain("qwen3.5", `http://127.0.0.1:${port}/v1`, "k");
    const { decision, research } = await brain.decide(ctx);
    assert.equal(seen.length, 2, "one retry after invalid JSON");
    assert.equal(seen[0].model, "qwen3.5");
    const user = seen[0].messages[1].content;
    assert.match(user, /<user_thesis>/);
    assert.match(user, /YOUR PUBLIC TRACK RECORD/);
    assert.match(user, /"bear_case"/, "JSON schema included");
    assert.equal(decision.stop?.trigger, "below");
    assert.equal(decision.legs.length, 2);
    assert.equal(research, "thinking...");
  } finally {
    server.close();
  }
});
