"use client";
import Link from "next/link";
import { fmtPct, fmtUsd, summarize, timeLeft, usePrices, type DeskInfo, type Market, type ThesisAcc } from "@/lib/desk";
import type { PublicKey } from "@solana/web3.js";

export function Board({ theses, markets, desks }: { theses: { pk: PublicKey; t: ThesisAcc }[]; markets: Market[]; desks: DeskInfo[] }) {
  const prices = usePrices(markets.map((m) => m.feedId));
  if (!theses.length)
    return (
      <div className="panel" id="board">
        <h2>Board</h2>
        <p className="muted" style={{ margin: 0 }}>No theses yet. Be the first.</p>
      </div>
    );
  const rows = theses.map(({ pk, t }) => ({ pk, id: t.id.toNumber(), s: summarize(t, markets, prices) }));
  return (
    <div className="panel" id="board" style={{ overflowX: "auto" }}>
      <h2>Board</h2>
      <table className="stack-table">
        <thead>
          <tr>
            <th>Thesis</th>
            <th>Status</th>
            <th>Book</th>
            <th>vs bench</th>
            <th>Target</th>
            <th>NAV</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, s }) => (
            <tr key={id}>
              <td data-label="Thesis" style={{ minWidth: 170 }}>
                <Link href={`/t/${id}`}><b>{s.title}</b></Link>
                <span className="chip" style={{ marginLeft: 6 }}>{desks[s.desk]?.name ?? `desk ${s.desk}`}</span>
                <div className="muted" style={{ fontSize: 13 }}>{s.legs.map((l) => `${l.weight >= 0 ? "+" : "−"}${l.symbol}`).join(" ") || "awaiting agent"}</div>
              </td>
              <td data-label="Status" className="num"><span className={`chip ${s.status}`}>{s.status === "settled" ? (s.outcome === 1 ? "settled · YES" : "settled · NO") : s.status}</span></td>
              <td data-label="Book" className={`num ${s.ret >= 0 ? "pos" : "neg"}`}>{s.status === "drafting" ? "—" : fmtPct(s.ret)}</td>
              <td data-label="vs bench" className={`num ${(s.excess ?? 0) >= 0 ? "pos" : "neg"}`}>{fmtPct(s.excess)}</td>
              <td data-label="Target" className="num muted">{fmtPct(s.target, 1)} vs {s.benchSymbol}</td>
              <td data-label="NAV" className="num">{fmtUsd(s.nav)}</td>
              <td data-label="Time" className="num muted">{timeLeft(s.endTs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
