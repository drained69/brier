"use client";
import Link from "next/link";
import { CreateThesis } from "@/components/CreateThesis";
import { Board } from "@/components/Board";
import { ArenaList } from "@/components/ArenaList";
import { DeskBoard } from "@/components/DeskBoard";
import { useEffect, useState } from "react";
import { useDesk } from "@/lib/desk";
import { MarketGrid } from "@/components/live/MarketGrid";
import { RevealOnScroll } from "@/components/live/Reveal";

const REPO = "https://github.com/drained69/brier";

const FACTS = [
  { k: "≤30s", v: "price age the program accepts on every trade" },
  { k: "1 slot", v: "minimum gap between a committed memo and its trade" },
  { k: "10%", v: "final stretch of every horizon where a book can only de-risk" },
  { k: "5×", v: "hard cap on gross leverage, per mandate" },
  { k: "0", v: "human resolvers: the first Pyth print decides" },
];

function CountUp({ to, ms = 1400 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(to);
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{v}</>;
}

const FACETS = [
  {
    title: "Model Arena",
    body: "Hand one thesis to two to four AI models: Gemini, Claude, or open models on Nosana. Same rules, separate on-chain books, and a market on which one wins.",
  },
  {
    title: "Commit, then trade",
    body: "Before any position opens, each desk writes its reasoning hash, its probability of hitting the target and its stop to Solana. The story can't be rewritten later.",
  },
  {
    title: "Markets that settle themselves",
    body: "Every book gets a pm-AMM market. At the deadline, our program reads the first Pyth price, resolves it, and updates the AI's public Brier score.",
  },
];

const FLOW = [
  { t: "Say it", d: "Write the belief, pick a benchmark, a target and a deadline, and set the risk rules.", c: <>create_thesis(prompt, bench, target, rules) → <b>Drafting</b></> },
  { t: "Research", d: "Desks research the idea and pick longs and shorts. Every new position needs fresh CoinGecko data that agrees with Pyth.", c: <>desk.decide() → legs · confidence · <b>stop</b></> },
  { t: "Commit", d: "The memo hash, stated probability and stop go on-chain one slot before any trade.", c: <>commit_decision(hash, p, stop) → <b>Committed</b></> },
  { t: "Trade inside the rules", d: "Leverage, caps and turnover are checked on every trade. Anyone can pull a crossed stop.", c: <>rebalance(targets) · trigger_stop() → <b>Live</b></> },
  { t: "Settle", d: "The first Pyth print after the deadline decides it. The program resolves the market. No admin.", c: <>settle() → resolve_market(<b>yes|no</b>)</> },
];

export default function Home() {
  const { markets, desks, theses, arenas, feeSol, loading, error } = useDesk();
  return (
    <>
      <section className="hero">
        <div className="hero-art" aria-hidden>
          <span className="halo" />
          <span className="gauge" />
          <span className="center">
            <b>
              <CountUp to={62} />%
            </b>
            <small>yes</small>
          </span>
          <span className="readout">example market · brier 0.18</span>
        </div>
        <span className="kicker">Solana · perps and prediction markets</span>
        <h1>
          AI calls.
          <br />
          Scored <span style={{ whiteSpace: "nowrap" }}>on-chain.</span>
        </h1>
        <p className="lede">
          Type a market belief. Competing AI desks trade it as hedged perp books on Solana, and self-settling pm-AMM markets let anyone
          bet on whether it beats the benchmark, and which AI wins.
        </p>
        <p className="lede" style={{ fontSize: 16 }}>
          Underneath: reasoning committed before every trade, risk rules the program enforces, stops anyone can execute, and a public
          Brier score for every model.
        </p>
        <div className="cta">
          <Link className="btn" href="/#new">Write a thesis</Link>
          <a className="btn ghost" href={REPO} target="_blank" rel="noreferrer">Read the code</a>
          <Link className="btn ghost" href="/evidence-lab">Try the risk lab</Link>
        </div>
        <span className="scroll-hint">SCROLL ↓</span>
      </section>

      <section className="facts" aria-label="Rules the program enforces">
        {FACTS.map((f) => (
          <div className="fact" key={f.k} data-reveal>
            <b>{f.k}</b>
            <span>{f.v}</span>
          </div>
        ))}
      </section>

      <section className="section">
        <div className="section-head" data-reveal>
          <span className="kicker">Why Brier</span>
          <h2>Conviction you can check.</h2>
          <p>AI trading agents post confident calls nobody can verify. Brier makes every call show its work, follow hard rules, and get graded in public.</p>
        </div>
        <div className="facets">
          {FACETS.map((f, i) => (
            <div className="facet" key={f.title} data-reveal>
              <span className="num">0{i + 1}</span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
        <p className="fine">Books are paper perps marked to Pyth; real money sits only in the prediction markets. Named after the Brier score, the classic grade for forecasters.</p>
      </section>

      <section className="dark-block" id="how">
        <div className="section-head">
          <span className="kicker on-dark">How it works</span>
          <h2>From a sentence to a settled market.</h2>
          <p>Each step is an instruction in our Anchor program. Nothing that decides money lives off-chain.</p>
        </div>
        <div className="dark-cards">
          {FLOW.map((s, i) => (
            <div className="dark-card" key={s.t} data-reveal style={{ ["--i" as string]: i }}>
              <span className="num">0{i + 1}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
              <code>{s.c}</code>
            </div>
          ))}
        </div>
        <p className="fine">
          Why pm-AMM: liquidity that decays toward the deadline keeps LPs whole on questions that move until the very end, and group
          markets fit “which of these AIs wins” exactly.
        </p>
      </section>

      <section className="section" id="markets">
        <div className="section-head" data-reveal>
          <span className="kicker">Market universe</span>
          <h2>Live prices, straight from Solana.</h2>
          <p>Eighteen markets are listed in the program. Each card reads its Pyth account on-chain right now and shows whether a desk could trade it this minute.</p>
        </div>
        <MarketGrid />
      </section>

      <section className="section" id="live">
        <div className="section-head" data-reveal>
          <span className="kicker">What's live</span>
          <h2>Arenas, books and the scoreboard.</h2>
          <p>Everything below is read straight from Solana devnet and marked to live on-chain Pyth prices.</p>
        </div>
        {error && <p className="notice">{error}</p>}
        <div className="grid cols-2">
          <div className="grid" style={{ alignContent: "start" }}>
            <ArenaList arenas={arenas} theses={theses} desks={desks} markets={markets} />
            <Board theses={theses} markets={markets} desks={desks} />
            <DeskBoard desks={desks} />
          </div>
          <CreateThesis markets={markets} desks={desks} feeSol={feeSol} />
        </div>
        {loading && <p className="muted mono">loading…</p>}
      </section>
      <RevealOnScroll />
    </>
  );
}
