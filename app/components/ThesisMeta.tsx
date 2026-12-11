"use client";
import { useEffect, useState } from "react";

/** Live countdown to a unix deadline: "2h 58m 12s", "3d 4h", "ended". */
export function Countdown({ endTs }: { endTs: number }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const s = endTs - now;
  if (s <= 0) return <>ended</>;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return <span className="tabular">{d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m ${sec}s` : `${m}m ${sec}s`}</span>;
}

export type Step = { label: string; hint: string; done: boolean };

/** Horizontal progress tracker; the first unfinished step is "current". */
export function Lifecycle({ steps }: { steps: Step[] }) {
  const current = steps.findIndex((s) => !s.done);
  return (
    <ol className="lifecycle" aria-label="Progress">
      {steps.map((s, i) => {
        const state = s.done ? "done" : i === current ? "current" : "todo";
        return (
          <li key={s.label} className={state} aria-current={state === "current" ? "step" : undefined}>
            <span className="lc-dot" aria-hidden>{s.done ? "✓" : i + 1}</span>
            <span className="lc-text">
              <b>{s.label}</b>
              <small>{s.hint}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const fmtInterval = (secs: number) =>
  secs <= 0 ? "any time" : secs < 3600 ? `${Math.round(secs / 60)} min` : secs < 86400 ? `${+(secs / 3600).toFixed(1)} h` : `${+(secs / 86400).toFixed(1)} d`;

/** The rules the program enforces for this book, always visible. */
export function MandateStrip(props: {
  benchSymbol: string;
  targetPct: number;
  endTs: number;
  maxLeverage: number;
  leverage?: number;
  maxLegs: number;
  legs?: number;
  maxTurnoverPct: number;
  minIntervalSecs: number;
}) {
  const { benchSymbol, targetPct, endTs, maxLeverage, leverage, maxLegs, legs, maxTurnoverPct, minIntervalSecs } = props;
  const items: { k: string; v: React.ReactNode; sub?: React.ReactNode; meter?: number }[] = [
    { k: "Must beat", v: benchSymbol === "cash" ? "Cash" : benchSymbol, sub: `by ${targetPct >= 0 ? "+" : ""}${targetPct.toFixed(1)}%` },
    { k: "Time left", v: <Countdown endTs={endTs} />, sub: new Date(endTs * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) },
    { k: "Max leverage", v: `${maxLeverage.toFixed(1)}x`, sub: leverage !== undefined ? `using ${leverage.toFixed(2)}x` : "gross", meter: leverage !== undefined ? leverage / maxLeverage : undefined },
    { k: "Max positions", v: String(maxLegs), sub: legs !== undefined ? `${legs} open` : "legs", meter: legs !== undefined ? legs / maxLegs : undefined },
    { k: "Turnover cap", v: `${maxTurnoverPct.toFixed(0)}%`, sub: "of NAV per trade" },
    { k: "Rebalance", v: fmtInterval(minIntervalSecs), sub: "minimum gap" },
  ];
  return (
    <section className="mandate" aria-label="Mandate enforced on-chain">
      <div className="mandate-head">
        <span className="kicker">Mandate · enforced on-chain</span>
      </div>
      <div className="mandate-grid">
        {items.map((it) => (
          <div className="mandate-item" key={it.k}>
            <span className="mi-k">{it.k}</span>
            <b className="mi-v">{it.v}</b>
            <span className="mi-sub">{it.sub}</span>
            {it.meter !== undefined && (
              <span className="mi-meter" aria-hidden>
                <i style={{ width: `${Math.min(100, Math.max(0, it.meter * 100))}%` }} />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Phone-only floating button that jumps to the action panel (#trade) while it is off-screen. */
export function JumpToAction({ label }: { label: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById("trade");
    if (!el || !("IntersectionObserver" in window)) return;
    // Only while the trade panel is still below the fold: once you've scrolled past it, the button would just cover the footer.
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top > 0), { rootMargin: "0px 0px -20% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <a href="#trade" className={`jump-cta ${show ? "show" : ""}`} aria-hidden={!show} tabIndex={show ? 0 : -1}>
      {label} <span aria-hidden>↓</span>
    </a>
  );
}
