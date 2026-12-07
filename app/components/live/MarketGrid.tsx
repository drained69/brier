"use client";
import { useEffect, useState } from "react";
import { EVIDENCE_SYMBOLS, MARKET_NAMES, MARKET_UNIVERSE, normFeedId } from "@thesis-desk/client";
import { usePriceHistory, usePrices } from "@/lib/desk";

const MAX_AGE = 30; // the program rejects older prices

function Spark({ feedId }: { feedId: string }) {
  const h = usePriceHistory(feedId);
  if (h.length < 2)
    return (
      <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden>
        <line x1="0" y1="14" x2="100" y2="14" className="spark-flat" />
      </svg>
    );
  const xs = h.map((p) => p.t);
  const ys = h.map((p) => p.usd);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const pts = h
    .map((p) => `${((p.t - x0) / Math.max(x1 - x0, 1)) * 100},${y1 === y0 ? 14 : 26 - ((p.usd - y0) / (y1 - y0)) * 24}`)
    .join(" ");
  const up = ys[ys.length - 1] >= ys[0];
  return (
    <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} className={up ? "spark-up" : "spark-down"} />
    </svg>
  );
}

const STATUS = {
  live: "Tradeable now",
  noevidence: "Price live · no evidence feed",
  idle: "Oracle idle",
  none: "Needs Pyth API key",
} as const;

/** Every listed market with its live on-chain price and an honest, live tradeability status. */
export function MarketGrid() {
  const prices = usePrices(MARKET_UNIVERSE.map((m) => m.feedId), 4_000);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const rows = MARKET_UNIVERSE.map((m) => {
    const p = prices.get(normFeedId(m.feedId));
    const age = p ? now - p.publishTime : null;
    const fresh = age !== null && age <= MAX_AGE;
    const evidence = EVIDENCE_SYMBOLS.includes(m.symbol);
    const status: keyof typeof STATUS = !p ? "none" : fresh && evidence ? "live" : fresh ? "noevidence" : "idle";
    return { m, p, age, status };
  });
  const live = rows.filter((r) => r.status === "live").length;
  return (
    <div>
      <p className="market-summary">
        <span className="dot" /> <b>{live}</b> of {rows.length} markets tradeable right now. That takes a fresh on-chain Pyth price (≤{MAX_AGE}s) and
        CoinGecko evidence.
      </p>
      <div className="market-grid">
        {rows.map(({ m, p, age, status }) => (
          <div key={m.symbol} className={`market ${status}`}>
            <div className="market-top">
              <b>{m.symbol}</b>
              <span className="market-tag">
                {m.assetType === "crypto" ? "crypto" : m.assetType === "metal" ? "metal" : m.sessionBound ? "US hours" : "equity 24/7"}
              </span>
            </div>
            <div className="market-name">{MARKET_NAMES[m.symbol] ?? m.symbol}</div>
            <div className="market-px">
              {p ? `$${p.usd >= 1000 ? p.usd.toLocaleString("en-US", { maximumFractionDigits: 0 }) : p.usd.toFixed(p.usd >= 1 ? 2 : 4)}` : "—"}
            </div>
            <Spark feedId={m.feedId} />
            <div className="market-foot">
              <span className={`status ${status}`}>{STATUS[status]}</span>
              <span className="mono muted">
                {age === null ? "" : age <= 90 ? `${Math.max(age, 0)}s ago` : age < 5400 ? `${Math.round(age / 60)}m ago` : `${Math.round(age / 3600)}h ago`}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="fine">
        Prices come straight from Pyth's sponsored accounts on Solana devnet, the same accounts the program reads when a desk trades. Markets
        without one need a Pyth API key for signed updates. Sparklines start from the moment you opened this page.
      </p>
    </div>
  );
}
