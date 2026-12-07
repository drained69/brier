"use client";
import { useEffect, useRef, useState } from "react";
import { MARKET_UNIVERSE, normFeedId } from "@thesis-desk/client";
import { usePrices } from "@/lib/desk";

const fmt = (usd: number) =>
  usd >= 1000 ? usd.toLocaleString("en-US", { maximumFractionDigits: 0 }) : usd >= 1 ? usd.toFixed(2) : usd.toPrecision(3);

const ageLabel = (age: number) => (age <= 90 ? `${Math.max(age, 0)}s` : age < 5400 ? `${Math.round(age / 60)}m` : `${Math.round(age / 3600)}h`);

/** Scrolling strip of live Pyth prices read from Solana; each price flashes when it moves. */
export function LiveTicker() {
  const prices = usePrices(MARKET_UNIVERSE.map((m) => m.feedId), 4_000);
  const prev = useRef(new Map<string, number>());
  const [dir, setDir] = useState(new Map<string, 1 | -1>());
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const d = new Map<string, 1 | -1>();
    for (const [k, v] of prices) {
      const p = prev.current.get(k);
      if (p !== undefined && p !== v.usd) d.set(k, v.usd > p ? 1 : -1);
      prev.current.set(k, v.usd);
    }
    setDir(d);
  }, [prices]);

  const items = MARKET_UNIVERSE.flatMap((m) => {
    const p = prices.get(normFeedId(m.feedId));
    return p ? [{ m, p }] : [];
  });
  if (!items.length)
    return (
      <div className="ticker">
        <span className="ticker-label">PYTH · ON-CHAIN</span>
        <div className="ticker-empty">connecting to Pyth on Solana…</div>
      </div>
    );
  const row = (copy: number) =>
    items.map(({ m, p }) => {
      const age = now - p.publishTime;
      const d = dir.get(normFeedId(m.feedId));
      return (
        <span key={`${copy}-${m.symbol}`} className={`tick ${d === 1 ? "up" : d === -1 ? "down" : ""}`} aria-hidden={copy === 1}>
          <b>{m.symbol}</b>
          <span className="tick-px">${fmt(p.usd)}</span>
          <span className={`tick-age ${age <= 30 ? "fresh" : ""}`}>{ageLabel(age)}</span>
        </span>
      );
    });
  return (
    <div className="ticker" aria-label="Live Pyth prices on Solana">
      <span className="ticker-label">PYTH · ON-CHAIN</span>
      <div className="ticker-track">
        <div className="ticker-run">
          {row(0)}
          {row(1)}
        </div>
      </div>
    </div>
  );
}
