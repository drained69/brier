"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { BENCH_CASH, BN, arenaPda, configPda, deskPda, thesisPda } from "@thesis-desk/client";
import { useProgram, type DeskInfo, type Market } from "@/lib/desk";

const EXAMPLES = [
  { title: "Solana relative strength", prompt: "Solana activity strengthens relative to Ethereum. Research a long SOL, short ETH paper portfolio using current market evidence." },
  { title: "DeFi conviction", prompt: "Jupiter benefits from stronger Solana trading activity. Assess a long JUP position hedged with SOL, and reject the proposal if the evidence is weak." },
  { title: "Bitcoin resilience", prompt: "Bitcoin holds up better than high-beta crypto. Research a long BTC, short ETH paper portfolio with explicit risks and invalidation." },
];

export function CreateThesis({ markets, desks, feeSol }: { markets: Market[]; desks: DeskInfo[]; feeSol: number }) {
  const { program, connected } = useProgram();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [bench, setBench] = useState<number>(-1);
  const [target, setTarget] = useState(3);
  const [days, setDays] = useState(7);
  const [lev, setLev] = useState(2);
  const [legs, setLegs] = useState(5);
  const [busy, setBusy] = useState(false);
  const activeDesks = desks.filter((d) => d.active);
  const [mode, setMode] = useState<"solo" | "arena">("solo");
  const [desk, setDesk] = useState(0);
  const [picked, setPicked] = useState<number[] | null>(null);
  const arenaDesks = picked ?? activeDesks.slice(0, 4).map((d) => d.index);
  const nBooks = mode === "arena" ? arenaDesks.length : 1;
  const [err, setErr] = useState<string>();

  const benchIndex = bench === -1 ? markets.findIndex((m) => m.symbol === "BTC") : bench;
  const bytes = (s: string) => new TextEncoder().encode(s).length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!connected || !publicKey) return setVisible(true);
    setErr(undefined);
    setBusy(true);
    try {
      const cfg = await program.account.config.fetch(configPda());
      const id = cfg.thesisCount.toNumber();
      const params = {
        endTs: new BN(Math.floor(Date.now() / 1000) + Math.round(days * 86_400)),
        benchmarkMarket: benchIndex < 0 ? BENCH_CASH : benchIndex,
        targetExcessBps: Math.round(target * 100),
        maxLeverageBps: Math.round(lev * 10_000),
        maxLegs: legs,
        maxTurnoverBps: 5_000, // max 50% of NAV traded per rebalance
        minRebalanceInterval: new BN(3_600), // at most hourly
      };
      if (mode === "solo") {
        await program.methods
          .createThesis(title.trim(), prompt.trim(), params, desk)
          .accountsPartial({ creator: publicKey, config: configPda(), treasury: cfg.treasury, desk: deskPda(desk), thesis: thesisPda(id) })
          .rpc();
        router.push(`/t/${id}`);
      } else {
        if (arenaDesks.length < 2) throw new Error("pick at least 2 desks");
        const aid = cfg.arenaCount.toNumber();
        const arena = arenaPda(aid);
        // Create the arena and every desk's book in one transaction.
        const joins = await Promise.all(
          arenaDesks.map((_, slot) =>
            program.methods.joinArena(slot).accountsPartial({ payer: publicKey, config: configPda(), arena, thesis: thesisPda(id + slot) }).instruction(),
          ),
        );
        await program.methods
          .createArena(title.trim(), prompt.trim(), params, Buffer.from(arenaDesks))
          .accountsPartial({ creator: publicKey, config: configPda(), treasury: cfg.treasury, arena })
          .remainingAccounts(arenaDesks.map((d) => ({ pubkey: deskPda(d), isSigner: false, isWritable: false })))
          .postInstructions(joins)
          .rpc();
        router.push(`/a/${aid}`);
      }
    } catch (e) {
      setErr((e as Error).message.split("\n")[0]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel action" onSubmit={submit} id="new">
      <div className="action-head">
        <span className="kicker">Start here</span>
        <h2>State a thesis</h2>
      </div>
      <div className="segmented" role="group" aria-label="Mode" data-mode={mode}>
        <span className="seg-thumb" aria-hidden />
        <button type="button" aria-pressed={mode === "solo"} onClick={() => setMode("solo")}>One AI desk</button>
        <button type="button" aria-pressed={mode === "arena"} onClick={() => setMode("arena")} disabled={activeDesks.length < 2}>
          Model Arena
        </button>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        Say what you believe in plain words. The agent researches it, builds a hedged long/short book inside your limits, and a public market opens on whether it beats the benchmark.
      </p>
      <label htmlFor="title">Name ({bytes(title)}/64)</label>
      <p className="muted hint">Paper portfolio. New exposure requires valid CoinGecko evidence: crypto, gold (PAX Gold) and equities (Backed xStocks on Solana) are covered.</p>
      <input id="title" value={title} maxLength={64} onChange={(e) => setTitle(e.target.value)} placeholder="Solana relative strength" required />
      <label htmlFor="prompt">Your thesis ({bytes(prompt)}/280)</label>
      <textarea id="prompt" value={prompt} maxLength={280} onChange={(e) => setPrompt(e.target.value)} placeholder="Solana strengthens relative to Ethereum. What does the evidence support?" required />
      <div className="examples" aria-label="Example theses">
        {EXAMPLES.map((x) => (
          <button type="button" className="ghost" key={x.title} onClick={() => (setTitle(x.title), setPrompt(x.prompt))}>
            {x.title}
          </button>
        ))}
      </div>
      <div className="row form-row">
        <div>
          <label htmlFor="bench">Must beat</label>
          <select id="bench" value={benchIndex} onChange={(e) => setBench(Number(e.target.value))}>
            <option value={-2}>Cash (absolute return)</option>
            {markets.map((m) => (
              <option key={m.index} value={m.index}>{m.symbol}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="target">By at least (%)</label>
          <input id="target" type="number" step="0.5" min={-50} max={500} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
        </div>
        <div>
          <label htmlFor="days">Horizon</label>
          <select id="days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[0.125, 1, 3, 7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>{d < 1 ? "3 hours" : `${d} day${d > 1 ? "s" : ""}`}</option>
            ))}
          </select>
        </div>
      </div>
      {mode === "solo" ? (
        <>
          <label htmlFor="desk">AI desk</label>
          <select id="desk" value={desk} onChange={(e) => setDesk(Number(e.target.value))}>
            {activeDesks.map((d) => (
              <option key={d.index} value={d.index}>
                {d.name} · {d.model}{d.brier !== null ? ` · Brier ${d.brier.toFixed(3)}` : ""}
              </option>
            ))}
          </select>
        </>
      ) : (
        <>
          <label>Competing desks (2-4): each runs its own book; a market asks which one wins</label>
          <div className="examples">
            {activeDesks.map((d) => {
              const on = arenaDesks.includes(d.index);
              return (
                <button
                  type="button"
                  key={d.index}
                  className={on ? "" : "ghost"}
                  onClick={() => setPicked(on ? arenaDesks.filter((x) => x !== d.index) : [...arenaDesks, d.index].slice(0, 4))}
                >
                  {d.name}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="sliders">
        <div className="slider">
          <label htmlFor="lev" className="slider-label">Max gross leverage <b>{lev}x</b></label>
          <input id="lev" type="range" min={1} max={5} step={0.5} value={lev} onChange={(e) => setLev(Number(e.target.value))} />
          <span className="slider-scale" aria-hidden><span>1x</span><span>5x</span></span>
        </div>
        <div className="slider">
          <label htmlFor="legs" className="slider-label">Max positions <b>{legs}</b></label>
          <input id="legs" type="range" min={2} max={8} value={legs} onChange={(e) => setLegs(Number(e.target.value))} />
          <span className="slider-scale" aria-hidden><span>2</span><span>8</span></span>
        </div>
      </div>
      <p className="muted hint">
        These limits are enforced by the on-chain program: the agent physically can't exceed them. Each trade is preceded by a hash-committed memo explaining why.
        {feeSol > 0 && ` Costs ${(feeSol * nBooks).toFixed(2)} SOL (${feeSol} per AI book), which pays for the agents' research.`}
      </p>
      {err && <p className="err">{err}</p>}
      <button className="submit btn-glow" disabled={connected && (busy || !title.trim() || !prompt.trim())}>{connected ? (busy ? "Creating…" : mode === "arena" ? `Start the arena (${arenaDesks.length} desks)` : "Hand it to the agent") : "Connect wallet"}</button>
    </form>
  );
}
