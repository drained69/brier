"use client";
import Link from "next/link";
import { fixedStr } from "@thesis-desk/client";
import type { PublicKey } from "@solana/web3.js";
import { fmtPct, paramsOf, summarize, timeLeft, usePrices, type ArenaAcc, type DeskInfo, type Market, type ThesisAcc } from "@/lib/desk";

export function ArenaList({ arenas, theses, desks, markets }: { arenas: { pk: PublicKey; a: ArenaAcc }[]; theses: { pk: PublicKey; t: ThesisAcc }[]; desks: DeskInfo[]; markets: Market[] }) {
  const prices = usePrices(markets.map((m) => m.feedId));
  if (!arenas.length)
    return (
      <div className="panel" id="arenas">
        <h2>Model arenas</h2>
        <p className="muted" style={{ margin: 0 }}>No arenas yet. Start one from the form: pick “Model Arena” and two or more AI desks.</p>
      </div>
    );
  return (
    <div className="panel" id="arenas">
      <h2>Model arenas</h2>
      {arenas.map(({ a }) => {
        const books = a.theses.slice(0, a.deskCount).map((pk, slot) => {
          const t = theses.find((x) => x.pk.equals(pk))?.t;
          return { slot, desk: desks[a.desks[slot]], s: t ? summarize(t, markets, prices) : null };
        });
        const leader = books.filter((b) => b.s?.excess !== null && b.s).sort((x, y) => (y.s!.excess ?? -1e9) - (x.s!.excess ?? -1e9))[0];
        return (
          <Link key={a.id.toString()} href={`/a/${a.id}`} className="card" style={{ display: "block", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
            <b>{fixedStr(a.title)}</b>
            <span className="muted" style={{ fontSize: 13 }}> · {a.settled ? `winner: ${desks[a.desks[a.winner]]?.name}` : timeLeft(paramsOf(a).endTs.toNumber())}</span>
            <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              {books.map((b) => (
                <span key={b.slot} className={`chip ${leader && leader.slot === b.slot ? "live" : ""}`} style={{ flex: "none" }}>
                  {b.desk?.name ?? `desk ${a.desks[b.slot]}`} {b.s && b.s.status !== "drafting" ? fmtPct(b.s.excess) : "…"}
                </span>
              ))}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
