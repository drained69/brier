import { COINGECKO_ATTRIBUTION, type MarketEvidence, type RiskReport } from "@thesis-desk/client";

const usd = (n: number | undefined) => typeof n === "number" && Number.isFinite(n)
  ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n) : "—";
const compact = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n);

export function EvidencePanel({ evidence, risk, simulated = false }: { evidence: MarketEvidence[]; risk: RiskReport; simulated?: boolean }) {
  const visible = evidence.filter((e) => risk.checks.length ? risk.checks.some((c) => c.symbol === e.symbol) : e.status === "available");
  // Memos committed before perp/DEX evidence existed simply don't show these columns.
  const hasPerp = visible.some((e) => e.perp), hasDex = visible.some((e) => e.dex);
  return (
    <section className="evidence-panel" aria-label="Decision evidence and risk checks">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>Evidence before exposure</h3>
        <span className={`chip ${risk.outcome === "approved" ? "live" : "drafting"}`} style={{ flex: "0 0 auto" }}>{risk.outcome === "approved" ? "Checks passed" : "Proposal blocked · book unchanged"}</span>
      </div>
      <p className="muted">{new Date(risk.evaluatedAt * 1000).toISOString().slice(0, 19).replace("T", " ")} UTC · Agent-side policy v{risk.version}. Solana separately enforces the trading mandate.</p>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>Asset / exact ID</th><th>CoinGecko price</th><th>Reported 24h volume</th><th>Provider updated</th>{hasPerp && <th>Perp OI · funding</th>}{hasDex && <th>Solana DEX liquidity</th>}</tr></thead>
          <tbody>{visible.map((e) => (
            <tr key={e.symbol}>
              <td data-label="Asset / exact ID"><b>{e.symbol}</b><div className="muted">{e.coinId ?? "No mapping"}</div></td>
              <td data-label="CoinGecko price">{usd(e.priceUsd)}{e.status !== "available" && <div className="muted">{e.reason ?? e.status}</div>}</td>
              <td data-label="Reported 24h volume">{usd(e.volume24hUsd)}</td>
              <td data-label="Provider updated">{e.updatedAt ? `${new Date(e.updatedAt * 1000).toISOString().slice(11, 19)} UTC` : "Unavailable"}</td>
              {hasPerp && <td data-label="Perp OI · funding">{e.perp ? <>{compact(e.perp.openInterestUsd)}<div className="muted">{e.perp.fundingRatePct === null ? "no funding" : `${e.perp.fundingRatePct >= 0 ? "+" : ""}${e.perp.fundingRatePct.toFixed(4)}%`} · {e.perp.venues} venues</div></> : "—"}</td>}
              {hasDex && <td data-label="Solana DEX liquidity">{e.dex ? <>{compact(e.dex.reserveUsd)}<div className="muted">{e.dex.volume24hUsd !== null ? `${compact(e.dex.volume24hUsd)} 24h` : "reserves"}</div></> : "—"}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {risk.checks.map((c) => (
        <div key={c.symbol} className="risk-result">
          <b className={c.passed ? "pos" : "neg"}>{c.passed ? "✓" : "✕"} {c.symbol}</b>
          <span className="muted"> · {c.increasesExposure ? "New or increased exposure" : "No increased exposure"}</span>
          <p>{c.reasons.join(". ")}</p>
          <div className="muted">
            {c.oraclePriceUsd !== undefined && <span>CoinGecko {usd(c.coingeckoPriceUsd)} / Pyth {usd(c.oraclePriceUsd)} · </span>}
            {c.divergencePct !== undefined && <span>Price gap {c.divergencePct.toFixed(2)}% · </span>}
            {c.drawdownPct !== undefined && <span>7-day max drawdown {c.drawdownPct.toFixed(2)}% · </span>}
            {c.notionalUsd !== undefined && <span>Proposed {usd(c.notionalUsd)} / volume-based cap {usd(c.volumeCapUsd)}</span>}
            {c.dexReserveSharePct !== undefined && <span> · {c.dexReserveSharePct < 0.01 ? "<0.01" : c.dexReserveSharePct.toFixed(2)}% of Solana DEX reserves</span>}
          </div>
          {c.advisories?.map((a) => <p key={a} className="muted" style={{ margin: "4px 0 0" }}>⚠ Advisory: {a}</p>)}
        </div>
      ))}
      <details>
        <summary>Policy and source requests</summary>
        <p>Maximum age {risk.policy.maxAgeSecs}s · maximum price gap {risk.policy.maxDivergencePct}% · maximum 7-day drawdown {risk.policy.maxDrawdownPct}% · exposure cap {(risk.policy.maxVolumeParticipation * 100).toFixed(3)}% of reported global daily volume.</p>
        <p>The volume cap is a conservative heuristic. It does not measure executable liquidity, market depth or slippage.</p>
        {risk.policy.maxDexReserveShare !== undefined && <p>Advisory, never blocking: exposure above {(risk.policy.maxDexReserveShare * 100).toFixed(1)}% of the token&apos;s Solana DEX reserves, and perp funding of 0.03% or more per interval against the trade&apos;s side, are flagged in the memo.</p>}
        {visible.filter((e) => e.coinId).map((e) => <div key={e.symbol}><b>{e.symbol}</b> {e.sources.map((s, i) => {
          // Public evidence must never turn into an arbitrary clickable URL.
          try { const u = new URL(s); return ["https://pro-api.coingecko.com", "https://api.coingecko.com"].includes(u.origin) && !u.username && !u.password && !u.searchParams.has("x_cg_pro_api_key") ? <a key={s} href={u.href} target="_blank" rel="noreferrer" style={{ marginLeft: 12 }}>API request {i + 1}</a> : null; } catch { return null; }
        })}</div>)}
        <p className="muted">API requests require your own key. The memo records observations; its onchain hash proves commitment and byte integrity, not independent authentication by CoinGecko.</p>
      </details>
      <p className="muted" style={{ marginBottom: 0 }}>{simulated ? "Synthetic illustration of the CoinGecko API response format. No live data in this lab. " : ""}<a href={COINGECKO_ATTRIBUTION.url} target="_blank" rel="noreferrer">{COINGECKO_ATTRIBUTION.text}</a></p>
    </section>
  );
}
