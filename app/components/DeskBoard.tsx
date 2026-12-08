"use client";
import type { DeskInfo } from "@/lib/desk";
import { fmtPct } from "@/lib/desk";

/** Each model's track record, kept by the program at settlement. */
export function DeskBoard({ desks }: { desks: DeskInfo[] }) {
  if (!desks.length)
    return (
      <div className="panel" id="desks">
        <h2>AI desks</h2>
        <p className="muted" style={{ margin: 0 }}>Desks appear here once they're registered on-chain, each with its hit rate and Brier score.</p>
      </div>
    );
  const ranked = [...desks].sort((a, b) => (a.brier ?? 1) - (b.brier ?? 1));
  return (
    <div className="panel" id="desks" style={{ overflowX: "auto" }}>
      <h2>AI desks</h2>
      <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>
        Every desk states, on-chain and before trading, the probability that its book hits the target. The program scores it at
        settlement. A Brier score of 0 is perfect; 0.25 is a coin flip.
      </p>
      <table className="stack-table">
        <thead>
          <tr><th>Desk</th><th>Model</th><th>Settled</th><th>Hit rate</th><th>Brier</th><th>Avg excess</th></tr>
        </thead>
        <tbody>
          {ranked.map((d) => (
            <tr key={d.index}>
              <td data-label="Desk"><b>{d.name}</b>{!d.active && <span className="chip" style={{ marginLeft: 6 }}>paused</span>}</td>
              <td data-label="Model" className="mono muted">{d.model}</td>
              <td data-label="Settled">{d.settled}</td>
              <td data-label="Hit rate">{d.settled ? `${Math.round((d.hits / d.settled) * 100)}%` : "—"}</td>
              <td data-label="Brier" className={d.brier !== null && d.brier < 0.25 ? "pos" : d.brier !== null ? "neg" : ""}>{d.brier === null ? "—" : d.brier.toFixed(3)}</td>
              <td data-label="Avg excess" className={(d.avgExcessPct ?? 0) >= 0 ? "pos" : "neg"}>{fmtPct(d.avgExcessPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
