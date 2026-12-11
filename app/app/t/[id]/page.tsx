"use client";
import { use, useMemo } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { thesisPda } from "@thesis-desk/client";
import { Journal } from "@/components/Journal";
import { EmptyState } from "@/components/EmptyState";
import { MarketPanel } from "@/components/MarketPanel";
import { RiskPanel } from "@/components/RiskPanel";
import { CopyPanel } from "@/components/CopyPanel";
import { explorer, fmtPct, fmtUsd, paramsOf, summarize, useDesk, usePrices } from "@/lib/desk";
import { Countdown, JumpToAction, Lifecycle, MandateStrip } from "@/components/ThesisMeta";

export default function ThesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Ids are on-chain counters; anything else (a typo, an address) shows "not found" instead of crashing.
  const pk = useMemo(() => (/^\d{1,15}$/.test(id) ? thesisPda(Number(id)) : PublicKey.default), [id]);
  const { markets, theses, desks, arenas, loading, reload } = useDesk(10_000);
  const prices = usePrices(markets.map((m) => m.feedId), 5_000);
  const row = theses.find((x) => x.pk.equals(pk));
  if (!row) return <EmptyState loading={loading} what="thesis" id={id} />;
  const { t } = row;
  const s = summarize(t, markets, prices);
  const question = `Will this book beat ${s.benchSymbol} by ${fmtPct(s.target, 1)} by ${new Date(s.endTs * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}?`;
  const maxW = Math.max(0.01, ...s.legs.map((l) => Math.abs(l.weight)));
  const p = paramsOf(t);
  const ended = Date.now() / 1000 >= s.endTs;
  const live = s.status !== "drafting";
  const steps = [
    { label: "Created", hint: "thesis on-chain", done: true },
    { label: "Research", hint: live ? "memo committed" : "agent is working", done: live },
    { label: "Book live", hint: live ? `${s.rebalances} trade${s.rebalances === 1 ? "" : "s"}` : "first trade", done: live },
    { label: "Market open", hint: s.hasMarket ? "bet YES / NO" : "opens after first trade", done: s.hasMarket },
    { label: "Settled", hint: s.status === "settled" ? (s.outcome === 1 ? "resolved YES" : "resolved NO") : ended ? "settling…" : "at deadline", done: s.status === "settled" },
  ];

  return (
    <>
      <Link href="/#board" className="back-link">← Board</Link>
      <h1 className="title">{s.title}</h1>
      <p className="lede">“{s.prompt}”</p>
      <div className="chips">
        <span className={`chip ${s.status}`}>{s.status}</span>
        <span className="chip" style={{ flex: "none" }}>{desks[s.desk]?.name ?? `desk ${s.desk}`} · {desks[s.desk]?.model}</span>
        {s.confidence > 0 && <span className="chip" style={{ flex: "none" }}>committed {Math.round(s.confidence * 100)}% to hit target</span>}
        {s.arena && (() => {
          const ar = arenas.find((x) => x.pk.equals(s.arena!));
          return ar ? <Link className="chip live" style={{ flex: "none" }} href={`/a/${ar.a.id}`}>in Model Arena #{ar.a.id.toString()} →</Link> : null;
        })()}
        {s.frozen && s.status === "live" && <span className="chip drafting" style={{ flex: "none" }}>final window: de-risk only</span>}
        {(s.hasMarket || (s.status === "live" && !ended)) && typeof window !== "undefined" && (() => {
          const action = `solana-action:${window.location.origin}/api/actions/bet/${id}`;
          const blink = `https://dial.to/?action=${encodeURIComponent(action)}`;
          const text = `"${s.title}": an AI desk runs this paper portfolio with decisions committed on Solana. Back it, fade it or copy it:`;
          return (
            <>
              <a className="chip" style={{ flex: "none" }} href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(window.location.href)}`} target="_blank" rel="noreferrer">Share on X (Blink)</a>
              <a className="chip" style={{ flex: "none" }} href={blink} target="_blank" rel="noreferrer">Open Blink</a>
            </>
          );
        })()}
      </div>
      <p className="mono muted" style={{ overflowWrap: "anywhere" }}>
        thesis #{id} · <a href={explorer(pk.toBase58())} target="_blank" rel="noreferrer">{pk.toBase58().slice(0, 8)}…</a> · by {t.creator.toBase58().slice(0, 4)}…{t.creator.toBase58().slice(-4)} · <Countdown endTs={s.endTs} />{ended ? "" : " left"}
      </p>

      <Lifecycle steps={steps} />

      <div className="grid cols-3 stats-row">
        <div className="panel stat">
          <span className="stat-k">Book return</span>
          <b className={!live ? "muted" : s.ret >= 0 ? "pos" : "neg"}>{live ? fmtPct(s.ret) : "Awaiting trade"}</b>
          <span>NAV {fmtUsd(s.nav)}</span>
        </div>
        <div className="panel stat">
          <span className="stat-k">{s.benchSymbol === "cash" ? "Benchmark" : `${s.benchSymbol} since start`}</span>
          <b className={!live ? "muted" : ""}>{live ? fmtPct(s.benchRet) : "Not started"}</b>
          <span>{s.benchSymbol === "cash" ? "absolute return target" : "benchmark move since the book went live"}</span>
        </div>
        <div className={`panel stat ${live ? (s.onTrack ? "stat-yes" : "stat-no") : ""}`}>
          <span className="stat-k">Excess vs target {fmtPct(s.target, 1)}</span>
          <b className={!live ? "muted" : s.onTrack ? "pos" : "neg"}>{live ? fmtPct(s.excess) : "—"}</b>
          <span>{s.status === "settled" ? (s.outcome === 1 ? "resolved YES" : "resolved NO") : !live ? "starts when the book goes live" : s.onTrack ? "on track for YES" : "tracking NO"}</span>
        </div>
      </div>

      <MandateStrip
        benchSymbol={s.benchSymbol}
        targetPct={s.target}
        endTs={s.endTs}
        maxLeverage={s.maxLeverage}
        leverage={s.leverage}
        maxLegs={s.maxLegs}
        legs={s.legs.length}
        maxTurnoverPct={p.maxTurnoverBps / 100}
        minIntervalSecs={p.minRebalanceInterval.toNumber()}
      />
      <p className="muted fine-note">Simulated portfolio · Pyth oracle marks · no live perp orders. CoinGecko risk checks apply to new agent decisions; Risk &amp; evidence below uses CoinGecko history.</p>

      <div className="grid cols-2 detail-grid">
        <div className="grid">
          <div className="panel" style={{ overflowX: "auto" }}>
            <h2>Book</h2>
            {s.legs.length === 0 ? (
              <p className="muted">{s.status === "drafting" ? "The agent is researching this thesis. Its first memo will appear in the journal." : "Flat."}</p>
            ) : (
              <table className="stack-table">
                <thead><tr><th>Market</th><th>Side · weight</th><th>Entry</th><th>Mark</th><th>PnL</th></tr></thead>
                <tbody>
                  {s.legs.map((l) => (
                    <tr key={l.market}>
                      <td data-label="Market"><b>{l.symbol}</b></td>
                      <td data-label="Side · weight">
                        <span className="weight" style={{ width: `${(Math.abs(l.weight) / maxW) * 60}px`, background: l.weight >= 0 ? "var(--yes)" : "var(--no)" }} />
                        {l.weight >= 0 ? "Long" : "Short"} {(Math.abs(l.weight) * 100).toFixed(0)}%
                      </td>
                      <td data-label="Entry" className="mono">{l.entryUsd.toPrecision(6)}</td>
                      <td data-label="Mark" className="mono">{l.priceUsd.toPrecision(6)}</td>
                      <td data-label="PnL" className={l.pnlUsd >= 0 ? "pos" : "neg"}>{fmtUsd(l.pnlUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {s.stop ? (
              <p className="notice" style={{ marginBottom: 8 }}>
                <b>Committed stop:</b> if {s.stop.symbol} {s.stop.above ? "rises above" : "falls below"} {fmtUsd(s.stop.usd)}, anyone can flatten this book
                on-chain. {(() => {
                  const m = markets[s.stop.market];
                  const cur = m && prices.get(m.feedId)?.usd;
                  return cur ? `Now ${fmtUsd(cur)} (${(((s.stop.usd - cur) / cur) * 100).toFixed(1)}% away).` : "";
                })()}
              </p>
            ) : s.stopsTriggered > 0 ? (
              <p className="notice" style={{ marginBottom: 8 }}>The desk's committed stop was hit and the book was flattened by a keeper.</p>
            ) : null}
            <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
              Gross {s.leverage.toFixed(2)}x of max {s.maxLeverage.toFixed(1)}x · {s.legs.length}/{s.maxLegs} legs · {s.rebalances} {s.rebalances === 1 ? "trade" : "trades"} · {fmtUsd(s.fees)} fees · marks from Pyth, refreshed every 5s
            </p>
          </div>
          <RiskPanel
            legs={s.legs.map((l) => ({ symbol: l.symbol, weight: l.weight }))}
            benchSymbol={s.benchSymbol}
            navUsd={s.nav}
            stop={s.stop}
            endTs={s.endTs}
            settled={s.status === "settled"}
            finalBenchUsd={s.status === "settled" && t.finalBenchmarkPrice.toNumber() > 0 ? t.finalBenchmarkPrice.toNumber() / 1e6 : null}
          />
          <Journal thesis={pk} count={t.journalCount} />
        </div>
        <div className="grid">
          <MarketPanel pk={pk} t={t} question={question} onChange={reload} />
          <CopyPanel
            pk={pk}
            title={s.title}
            deskName={desks[s.desk]?.name ?? `Desk ${s.desk}`}
            status={s.status}
            endTs={s.endTs}
            nav={s.nav}
            gross={s.gross}
            rebalances={s.rebalances}
          />
        </div>
      </div>
      <JumpToAction label={s.status === "settled" ? "See the result" : s.hasMarket ? "Bet on this" : "Market status"} />
    </>
  );
}
