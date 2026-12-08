"use client";
import { useEffect, useState } from "react";

const R = 80;
const C = 2 * Math.PI * R;
const GAP = 10;

/**
 * Hero illustration: an example market's YES probability drifting like a live book.
 * Purely illustrative (labelled as an example); freezes under reduced motion.
 */
export function HeroGauge() {
  const [p, setP] = useState(0.62);
  const [shown, setShown] = useState(0);
  const [trend, setTrend] = useState<1 | -1>(1);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(62);
      return;
    }
    const t = setInterval(() => {
      setP((x) => {
        const n = Math.min(0.81, Math.max(0.44, x + (Math.random() - 0.47) * 0.07));
        setTrend(n >= x ? 1 : -1);
        return n;
      });
    }, 2600);
    return () => clearInterval(t);
  }, []);

  // Count the label toward the current probability.
  useEffect(() => {
    const to = Math.round(p * 100);
    if (shown === to) return;
    const id = setTimeout(() => setShown((s) => s + Math.sign(to - s)), shown === 0 ? 16 : 45);
    return () => clearTimeout(id);
  }, [p, shown]);

  const yes = p * C;
  const angle = -90 + 360 * p;

  return (
    <div className="hero-gauge" aria-hidden>
      <div className="hg-glow" />
      <svg viewBox="0 0 200 200" className="hg-svg">
        <defs>
          <linearGradient id="hg-yes" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--yes)" />
            <stop offset="1" stopColor="var(--accent)" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="96" className="hg-tick-ring" />
        <circle cx="100" cy="100" r={R} className="hg-track" />
        <g transform="rotate(-90 100 100)" fill="none" strokeWidth="14" strokeLinecap="round">
          <circle cx="100" cy="100" r={R} stroke="url(#hg-yes)" className="hg-arc" style={{ strokeDasharray: `${yes - GAP} ${C}`, strokeDashoffset: -GAP / 2 }} />
          <circle
            cx="100"
            cy="100"
            r={R}
            stroke="var(--no)"
            className="hg-arc"
            style={{ strokeDasharray: `${C - yes - GAP} ${C}`, strokeDashoffset: -(yes + GAP / 2) }}
          />
        </g>
        <g className="hg-needle" style={{ transform: `rotate(${angle + 90}deg)` }}>
          <circle cx="100" cy="20" r="9" />
        </g>
      </svg>
      <div className="hg-center">
        <b>{shown}%</b>
        <small>yes</small>
      </div>
      <span className="hg-pill hg-pill-a">
        <i className="dot" /> Desk committed {Math.round(p * 100 + 6)}%
      </span>
      <span className={`hg-pill hg-pill-b ${trend > 0 ? "up" : "down"}`}>{trend > 0 ? "▲" : "▼"} SOL / ETH book</span>
      <span className="hg-pill hg-pill-c">Brier 0.18</span>
      <span className="hg-readout">example market · not live data</span>
    </div>
  );
}
