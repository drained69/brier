/**
 * Turn signed NAV weights into on-chain leg quantities that satisfy the
 * mandate the program enforces (with headroom for fees and price drift
 * between quote and execution).
 */
export interface SizingInput {
  navUsd: number;
  maxLeverage: number; // x
  maxLegs: number;
  maxTurnover: number | null; // fraction of NAV, null on first deploy
  markets: Map<string, { index: number; usd: number; maxLeverage: number }>;
  current: { market: number; qty: number }[]; // qty in micro base units
  targets: { symbol: string; weight: number }[];
}

export interface SizedLeg {
  market: number;
  symbol: string;
  qty: number; // micro base units (signed)
  weight: number;
}

const HEADROOM = 0.97;

export function size(input: SizingInput): { legs: SizedLeg[]; notes: string[] } {
  const notes: string[] = [];
  const bySymbol = new Map<string, number>();
  for (const t of input.targets) {
    const m = input.markets.get(t.symbol);
    if (!m) {
      notes.push(`dropped ${t.symbol}: not in universe`);
      continue;
    }
    if (!Number.isFinite(t.weight) || Math.abs(t.weight) < 0.005) continue;
    const cap = m.maxLeverage * HEADROOM;
    let w = t.weight;
    if (Math.abs(w) > cap) {
      notes.push(`clipped ${t.symbol} ${w.toFixed(2)} -> ${Math.sign(w) * cap}`);
      w = Math.sign(w) * cap;
    }
    bySymbol.set(t.symbol, (bySymbol.get(t.symbol) ?? 0) + w);
  }

  let weights = [...bySymbol.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (weights.length > input.maxLegs) {
    notes.push(`kept ${input.maxLegs} largest of ${weights.length} legs`);
    weights = weights.slice(0, input.maxLegs);
  }
  const gross = weights.reduce((s, [, w]) => s + Math.abs(w), 0);
  const grossCap = input.maxLeverage * HEADROOM;
  if (gross > grossCap) {
    const k = grossCap / gross;
    notes.push(`scaled gross ${gross.toFixed(2)}x -> ${grossCap.toFixed(2)}x`);
    weights = weights.map(([s, w]) => [s, w * k]);
  }

  const symbolOf = new Map([...input.markets.entries()].map(([s, m]) => [m.index, s]));
  const toQty = (sym: string, w: number) => {
    const m = input.markets.get(sym)!;
    return Math.round(((w * input.navUsd) / m.usd) * 1e6);
  };
  let legs: SizedLeg[] = weights.map(([sym, w]) => ({ market: input.markets.get(sym)!.index, symbol: sym, qty: toQty(sym, w), weight: w }));

  // Turnover cap: move only part of the way toward the target.
  if (input.maxTurnover !== null) {
    const priceOf = (market: number) => input.markets.get(symbolOf.get(market)!)!.usd;
    const all = new Set([...legs.map((l) => l.market), ...input.current.map((c) => c.market)]);
    const cur = new Map(input.current.map((c) => [c.market, c.qty]));
    const tgt = new Map(legs.map((l) => [l.market, l.qty]));
    let traded = 0;
    for (const m of all) traded += (Math.abs((tgt.get(m) ?? 0) - (cur.get(m) ?? 0)) / 1e6) * priceOf(m);
    const cap = input.maxTurnover * input.navUsd * HEADROOM;
    if (traded > cap) {
      const a = cap / traded;
      notes.push(`turnover ${((traded / input.navUsd) * 100).toFixed(0)}% > cap; moving ${(a * 100).toFixed(0)}% of the way`);
      legs = [...all]
        .map((m) => {
          const q = Math.round((cur.get(m) ?? 0) + a * ((tgt.get(m) ?? 0) - (cur.get(m) ?? 0)));
          const sym = symbolOf.get(m)!;
          return { market: m, symbol: sym, qty: q, weight: ((q / 1e6) * priceOf(m)) / input.navUsd };
        })
        .filter((l) => l.qty !== 0)
        .slice(0, input.maxLegs);
    }
  }
  return { legs: legs.filter((l) => l.qty !== 0), notes };
}
