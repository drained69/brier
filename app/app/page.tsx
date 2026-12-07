"use client";
import { CreateThesis } from "@/components/CreateThesis";
import { Board } from "@/components/Board";
import { ArenaList } from "@/components/ArenaList";
import { DeskBoard } from "@/components/DeskBoard";
import { useDesk } from "@/lib/desk";

export default function Home() {
  const { markets, desks, theses, arenas, feeSol, loading, error } = useDesk();
  return (
    <>
      <section>
        <h1>A market belief.<br />Evidence before exposure.</h1>
        <p className="lede">
          Turn a market thesis into a risk-checked paper portfolio. CoinGecko data informs the agent, deterministic checks gate
          new exposure, and Solana records the decision before the outcome is known.
        </p>
        <div className="steps" id="how">
          <div className="step"><h3>Say it</h3><p>“Solana strengthens relative to Ethereum.” Pick a benchmark, target and horizon.</p></div>
          <div className="step"><h3>Check the evidence</h3><p>CoinGecko prices, volume and history inform the agent. Stale data, price disagreement and excessive risk block new exposure.</p></div>
          <div className="step"><h3>Commit, then simulate</h3><p>The evidence and decision are hashed on Solana before paper positions change. Pyth marks the book; the program enforces limits.</p></div>
          <div className="step"><h3>Markets settle themselves</h3><p>"Will it beat SPY?" and "Which AI wins?" pm-AMM markets resolve from oracle prices. No human resolver, and every model gets a public Brier score.</p></div>
        </div>
        <p className="muted">Paper positions, not live perp execution. New exposure currently supports BTC, ETH, SOL, JUP and HYPE with valid evidence. <a href="/evidence-lab">Explore the risk checks →</a></p>
      </section>
      {error && <p className="notice">Couldn't load the desk: {error}</p>}
      <div className="grid cols-2">
        <div className="grid" style={{ alignContent: "start" }}>
          <ArenaList arenas={arenas} theses={theses} desks={desks} markets={markets} />
          <Board theses={theses} markets={markets} desks={desks} />
          <DeskBoard desks={desks} />
        </div>
        <CreateThesis markets={markets} desks={desks} feeSol={feeSol} />
      </div>
      {loading && <p className="muted">Loading…</p>}
    </>
  );
}
