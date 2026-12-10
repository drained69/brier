"use client";
// Risk & evidence: what 30 days of CoinGecko history says about the book the desk is holding now.
// Every number comes from the shared analytics in @thesis-desk/client, the same code the agent sizes with.
import { useEffect, useMemo, useState } from "react";
import {
  COIN_IDS, COINGECKO_ATTRIBUTION, alignSeries, annualizedVol, bookVol, correlation, covariance,
  historicalStopHitRate, maxDrawdown, replayBook, touchProbability, type Series,
} from "@thesis-desk/client";
import { fmtPct, fmtUsd } from "@/lib/desk";

type Leg = { symbol: string; weight: number };
type History = { series: Record<string, Series>; missing: string[] };

const DAYS = 30;
const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "—");
const num = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");

function useHistory(symbols: string[]) {
  const key = [...new Set(symbols)].filter((s) => COIN_IDS[s]).sort().join(",");
  const [state, setState] = useState<{ key: string; data: History | null; error: boolean }>({ key: "", data: null, error: false });
  useEffect(() => {
    if (!key) return;
    let dead = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The keyless CoinGecko API throttles bursts. The server caches every series it gets, so a retry
    // only asks for what is still missing; three tries, 15s apart.
    const load = (attempt: number) =>
      fetch(`/api/coingecko?kind=history&days=${DAYS}&symbols=${key}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: History) => {
          if (dead) return;
          setState({ key, data: d, error: false });
          if (d.missing.length && attempt < 3) timer = setTimeout(() => load(attempt + 1), 15_000);
        })
        .catch(() => {
          if (dead) return;
          if (attempt < 3) timer = setTimeout(() => load(attempt + 1), 15_000);
          else setState({ key, data: null, error: true });
        });
    load(1);
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [key]);
  return { key, loading: !!key && state.key !== key, data: state.key === key ? state.data : null, error: state.key === key && state.error };
}

function ReplayChart({ nav, bench, benchLabel }: { nav: number[]; bench: number[]; benchLabel: string }) {
  const all = [...nav, ...bench];
  const lo = Math.min(...all), hi = Math.max(...all);
  const span = hi - lo || 1;
  const path = (p: number[]) => p.map((v, i) => `${i ? "L" : "M"}${((i / (p.length - 1)) * 100).toFixed(2)},${(36 - ((v - lo) / span) * 32 - 2).toFixed(2)}`).join("");
  const base = 36 - ((1 - lo) / span) * 32 - 2;
  return (
    <figure className="risk-chart">
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" role="img" aria-label={`30-day replay of this book against ${benchLabel}`}>
        {base >= 0 && base <= 36 && <line x1="0" x2="100" y1={base} y2={base} className="risk-base" />}
        <path d={path(bench)} className="risk-bench" />
        <path d={path(nav)} className="risk-nav" />
      </svg>
      <figcaption className="muted">
        <span className="risk-key nav" /> this book · <span className="risk-key bench" /> {benchLabel}
      </figcaption>
    </figure>
  );
}

export function RiskPanel({
  legs, benchSymbol, stop, endTs, settled, finalBenchUsd,
}: {
  legs: Leg[];
  benchSymbol: string;
  stop: { symbol: string; usd: number; above: boolean } | null;
  endTs: number;
  settled: boolean;
  finalBenchUsd: number | null;
}) {
  const bench = benchSymbol === "cash" ? null : benchSymbol;
  const symbols = useMemo(() => [...legs.map((l) => l.symbol), ...(bench ? [bench] : []), ...(stop ? [stop.symbol] : [])], [legs, bench, stop]);
  const covered = symbols.filter((s) => COIN_IDS[s]);
  const uncovered = [...new Set(symbols.filter((s) => !COIN_IDS[s]))];
  const { loading, data, error } = useHistory(symbols);

  const stats = useMemo(() => {
    if (!data) return null;
    const aligned = alignSeries(data.series);
    if (aligned.t.length < 24) return null;
    const step = aligned.t[1] - aligned.t[0];
    const covOf = covariance(aligned.prices, step);
    const has = (s: string) => !!aligned.prices[s];
    const perLeg = [...new Set(symbols)].filter(has).map((s) => ({
      symbol: s,
      vol: annualizedVol(aligned.prices[s], step),
      dd: maxDrawdown(aligned.prices[s]),
      corr: bench && s !== bench && has(bench) ? correlation(aligned.prices[s], aligned.prices[bench]) : NaN,
      last: aligned.prices[s].at(-1)!,
    }));
    const bookCovered = legs.length > 0 && legs.every((l) => has(l.symbol));
    const replay = bookCovered && (!bench || has(bench)) ? replayBook(legs, aligned, bench, step) : null;
    const vol = bookCovered ? bookVol(legs, covOf) : NaN;
    let stopRisk: { model: number; hits: number; windows: number; horizonH: number } | null = null;
    const left = endTs - Date.now() / 1000;
    if (stop && has(stop.symbol) && !settled && left > 0) {
      const p = aligned.prices[stop.symbol];
      const last = p.at(-1)!;
      const horizon = Math.min(left, (DAYS * 86_400) / 3);
      const sigma = annualizedVol(p, step);
      const h = historicalStopHitRate(p, step, Math.abs(Math.log(stop.usd / last)), stop.above, horizon);
      stopRisk = { model: touchProbability(last, stop.usd, sigma, horizon), hits: h.hits, windows: h.windows, horizonH: horizon / 3600 };
    }
    return { perLeg, replay, vol, stopRisk, from: aligned.t[0], to: aligned.t.at(-1)! };
  }, [data, symbols, legs, bench, stop, endTs, settled]);

  return (
    <section className="evidence-panel risk-panel" aria-label="Risk and evidence from CoinGecko history">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0 }}>Risk &amp; evidence</h2>
        <a className="chip" style={{ flex: "0 0 auto" }} href={COINGECKO_ATTRIBUTION.url} target="_blank" rel="noreferrer">{COINGECKO_ATTRIBUTION.text}</a>
      </div>
      <p className="muted">
        {!legs.length ? "The benchmark" : settled ? "The book the desk held at settlement" : "The book the desk holds now"}, measured on {DAYS} days of hourly CoinGecko prices. Historical estimates, not forecasts.
      </p>

      {settled && bench && COIN_IDS[bench] && finalBenchUsd ? <SettlementCheck symbol={bench} ts={endTs} pythUsd={finalBenchUsd} /> : null}

      {!covered.length ? (
        <p className="muted">CoinGecko doesn't cover {uncovered.join(", ") || "these markets"}; risk stats need crypto or gold legs.</p>
      ) : loading ? (
        <p className="muted">Loading CoinGecko history…</p>
      ) : error || !stats ? (
        <p className="muted">CoinGecko history is unavailable right now (the public API is rate limited). Try again in a minute.</p>
      ) : (
        <>
          {legs.length > 0 && (
            <div className="grid cols-3 risk-stats">
              <div className="stat"><span className="stat-k">Book volatility</span><b>{pct(stats.vol)}</b><span>annualized, from leg covariance</span></div>
              <div className="stat">
                <span className="stat-k">{DAYS}d replay {bench ? `vs ${bench}` : ""}</span>
                <b className={stats.replay ? (stats.replay.excessPct >= 0 ? "pos" : "neg") : "muted"}>{stats.replay ? fmtPct(stats.replay.excessPct) : "—"}</b>
                <span>{stats.replay ? `book ${fmtPct(stats.replay.returnPct)} · max drawdown ${stats.replay.maxDrawdownPct.toFixed(1)}%` : "needs history for every leg"}</span>
              </div>
              <div className="stat">
                <span className="stat-k">{bench ? `Beta to ${bench}` : "Beta"}</span>
                <b>{stats.replay && bench ? num(stats.replay.beta) : "—"}</b>
                <span>{bench ? "1.00 moves with the benchmark; near 0 is hedged" : "cash benchmark: absolute return"}</span>
              </div>
            </div>
          )}
          {stats.replay && <ReplayChart nav={stats.replay.nav} bench={stats.replay.bench} benchLabel={bench ?? "cash"} />}
          {stats.stopRisk && stop && (
            <p className="notice">
              <b>Stop risk:</b> {stop.symbol} {stop.above ? "rising above" : "falling below"} {fmtUsd(stop.usd)} within {stats.stopRisk.horizonH.toFixed(0)} hours: {pct(stats.stopRisk.model, 0)} by a
              volatility model. Over the last {DAYS} days, a stop this far away was hit in {stats.stopRisk.hits} of {stats.stopRisk.windows} {stats.stopRisk.horizonH.toFixed(0)}-hour windows
              ({pct(stats.stopRisk.hits / Math.max(1, stats.stopRisk.windows), 0)}).
            </p>
          )}
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Asset</th><th>CoinGecko price</th><th>{DAYS}d volatility</th><th>{DAYS}d max drawdown</th><th>Correlation to {bench ?? "benchmark"}</th></tr></thead>
              <tbody>
                {stats.perLeg.map((r) => (
                  <tr key={r.symbol}>
                    <td data-label="Asset"><b>{r.symbol}</b><div className="muted">{COIN_IDS[r.symbol]}</div></td>
                    <td data-label="CoinGecko price">{fmtUsd(r.last)}</td>
                    <td data-label={`${DAYS}d volatility`}>{pct(r.vol)}</td>
                    <td data-label={`${DAYS}d max drawdown`}>{pct(r.dd)}</td>
                    <td data-label="Correlation">{Number.isFinite(r.corr) ? num(r.corr) : r.symbol === bench ? "benchmark" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted fine-note" style={{ marginTop: 10 }}>
            {new Date(stats.from).toISOString().slice(0, 16)}Z to {new Date(stats.to).toISOString().slice(0, 16)}Z UTC.
            {uncovered.length ? ` Not on CoinGecko: ${uncovered.join(", ")}.` : ""} {symbols.includes("XAU") ? " XAU uses PAX Gold (pax-gold), a token backed by one troy ounce of gold." : ""}
            {data?.missing.length ? ` Missing right now: ${data.missing.join(", ")}.` : ""}
          </p>
        </>
      )}
    </section>
  );
}

/** Independent check of the settlement: Pyth's benchmark close against CoinGecko's price at the deadline. */
function SettlementCheck({ symbol, ts, pythUsd }: { symbol: string; ts: number; pythUsd: number }) {
  const [cg, setCg] = useState<{ usd: number; time: number } | null | "error">(null);
  useEffect(() => {
    let dead = false;
    fetch(`/api/coingecko?kind=at&symbol=${symbol}&ts=${ts}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => !dead && setCg(typeof d.usd === "number" ? { usd: d.usd, time: d.time } : "error"))
      .catch(() => !dead && setCg("error"));
    return () => {
      dead = true;
    };
  }, [symbol, ts]);
  if (cg === null) return <p className="muted">Cross-checking the settlement price with CoinGecko…</p>;
  if (cg === "error") return <p className="muted">Settlement cross-check unavailable right now (CoinGecko is rate limited).</p>;
  const gap = (pythUsd / cg.usd - 1) * 100;
  const ok = Math.abs(gap) <= 3;
  return (
    <p className={`notice ${ok ? "" : "warn"}`}>
      <b>{ok ? "✓ Settlement cross-check:" : "⚠ Settlement cross-check:"}</b> the program settled {symbol} at {fmtUsd(pythUsd)} (Pyth). CoinGecko had {fmtUsd(cg.usd)} at{" "}
      {new Date(cg.time * 1000).toISOString().slice(0, 16)}Z, a {Math.abs(gap).toFixed(2)}% gap ({ok ? "within" : "outside"} the 3% evidence tolerance).
    </p>
  );
}
