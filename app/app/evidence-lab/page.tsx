"use client";
import { useState } from "react";
import { evaluateRisk, type MarketEvidence } from "@thesis-desk/client";
import { exampleEvidence, FIXTURE_TIME } from "../../../packages/client/src/evidence-fixtures";
import { EvidencePanel } from "@/components/EvidencePanel";

const scenarios = {
  healthy: { name: "Healthy evidence", detail: "Fresh prices agree. The $10,000 proposal is below the $100,000 volume-based cap." },
  disagreement: { name: "Price disagreement", detail: "The provider reports $220 while Pyth reports $200. A 10% gap exceeds the 3% limit." },
  stale: { name: "Stale data", detail: "The observation is one hour old. The agent cannot open new exposure on it." },
  volume: { name: "Low reported volume", detail: "Reported daily volume falls to $1 million. The volume-based cap drops to $100, blocking the $10,000 proposal." },
  drawdown: { name: "Historical drawdown", detail: "A 50% peak-to-trough drawdown exceeds the 25% policy limit." },
  missing: { name: "Provider unavailable", detail: "An API failure blocks new exposure. It never silently enables an unchecked position." },
  exit: { name: "Exit during outage", detail: "The same provider outage does not prevent reducing an existing position to zero." },
};

export default function EvidenceLab() {
  const [scenario, setScenario] = useState<keyof typeof scenarios>("healthy");
  const e: MarketEvidence = exampleEvidence();
  if (scenario === "disagreement") e.priceUsd = 220;
  if (scenario === "stale") e.updatedAt = FIXTURE_TIME - 3600;
  if (scenario === "volume") e.volume24hUsd = 1_000_000;
  if (scenario === "drawdown") e.history = e.history!.map(([t], i) => [t, i < 84 ? 400 : 200]);
  if (scenario === "missing" || scenario === "exit") { e.status = "unavailable"; e.reason = "Synthetic provider outage"; delete e.priceUsd; delete e.history; delete e.volume24hUsd; delete e.updatedAt; }
  const risk = evaluateRisk({ now: FIXTURE_TIME, evidence: [e], oraclePrices: { SOL: 200 },
    current: scenario === "exit" ? [{ symbol: "SOL", qty: 50_000_000 }] : [],
    proposed: scenario === "exit" ? [] : [{ symbol: "SOL", qty: 50_000_000 }],
  });
  return <section>
    <span className="kicker" style={{ marginTop: 40, display: "inline-flex" }}>Risk lab · synthetic data</span>
    <h1>See what changes a decision.</h1>
    <p className="lede">Choose a scenario to run the same deterministic policy used by the agent. These are invented test observations, not live market data, trading results or onchain transactions.</p>
    <div className="lab-scenarios" role="group" aria-label="Scenarios">
      {(Object.keys(scenarios) as (keyof typeof scenarios)[]).map((key) => <button key={key} type="button" className={key === scenario ? "" : "ghost"} aria-pressed={key === scenario} onClick={() => setScenario(key)}>{scenarios[key].name}</button>)}
    </div>
    <p className="notice">{scenarios[scenario].detail}</p>
    <EvidencePanel evidence={[e]} risk={risk} simulated />
    <p className="muted">In a real decision, these observations and the report are stored in the memo. Its hash is committed before a rebalance; execution rechecks freshness and price agreement. A blocked proposal leaves the existing book unchanged.</p>
    <a href="/" className="back-link">← Back to Brier</a>
  </section>;
}
