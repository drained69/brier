"use client";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { JumpToAction } from "@/components/ThesisMeta";
import { PublicKey } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { arenaAuthPda, arenaPda, configPda, explainTxError, fixedStr, pmYesPrice } from "@thesis-desk/client";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { buyShares, fmtShares, sendIxs, unclaimedFees } from "@/lib/trade";
import { requestFaucet, useFaucetStatus } from "@/lib/faucet";
import { COLLATERAL_MINT, IS_MAINNET, PM_AMM_ID, explorer, fmtPct, fmtUsd, paramsOf, summarize, useDesk, usePrices, useProgram } from "@/lib/desk";
import { Countdown, MandateStrip } from "@/components/ThesisMeta";


export default function ArenaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Ids are on-chain counters; anything else (a typo, an address) shows "not found" instead of crashing.
  const pk = useMemo(() => (/^\d{1,15}$/.test(id) ? arenaPda(Number(id)) : PublicKey.default), [id]);
  const { markets, theses, arenas, desks, loading } = useDesk(10_000);
  const prices = usePrices(markets.map((m) => m.feedId), 5_000);
  const { program, provider, connected } = useProgram();
  const { setVisible } = useWalletModal();
  const pm = useMemo(
    () => (connected ? PmAmmClient.fromProvider(provider as never, PM_AMM_ID, COLLATERAL_MINT) : PmAmmClient.readOnly(provider.connection, PM_AMM_ID, COLLATERAL_MINT)),
    [connected, provider],
  );
  const row = arenas.find((x) => x.pk.equals(pk));
  const a = row?.a;
  const [odds, setOdds] = useState<number[]>([]);
  const [amt, setAmt] = useState(10);
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);
  const faucetStatus = useFaucetStatus(!IS_MAINNET);
  const [held, setHeld] = useState<number[]>([]); // the connected wallet's YES tokens per leg (mUSDC payout if that desk wins)
  const [fees, setFees] = useState(0); // arena creator's unclaimed share of swap fees, held by the arena PDA

  const legs = useMemo(() => (a ? a.legMarkets.slice(0, a.deskCount) : []), [a]);
  const refreshOdds = useCallback(async () => {
    const out = await Promise.all(legs.map(async (l) => (l.equals(PublicKey.default) ? NaN : pmYesPrice((await pm.fetchMarket(l))!))));
    setOdds(out);
    if (connected && provider.wallet?.publicKey) {
      const mine = await pm.flows.findClaimableLegs(legs.map((l) => (l.equals(PublicKey.default) ? null : l)), provider.wallet.publicKey);
      setHeld(legs.map((_, i) => (mine.find((c) => c.legIndex === i)?.yesBalance ?? 0) / 1e6));
      if (a && provider.wallet.publicKey.equals(a.creator)) setFees(await unclaimedFees(provider.connection, arenaAuthPda(pk), COLLATERAL_MINT));
    } else setHeld([]);
  }, [legs, pm, connected, provider, a, pk]);
  useEffect(() => {
    if (!legs.length) return;
    refreshOdds().catch(() => {});
    const i = setInterval(() => refreshOdds().catch(() => {}), 10_000);
    return () => clearInterval(i);
  }, [legs, refreshOdds]);

  if (!a) return <EmptyState loading={loading} what="arena" id={id} />;
  const p = paramsOf(a);
  const bench = p.benchmarkMarket === 255 ? "cash" : markets[p.benchmarkMarket]?.symbol;
  const books = a.theses.slice(0, a.deskCount).map((tpk, slot) => {
    const t = theses.find((x) => x.pk.equals(tpk));
    return { slot, tpk, id: t?.t.id.toNumber(), desk: desks[a.desks[slot]], s: t ? summarize(t.t, markets, prices) : null };
  });
  const ranked = [...books].sort((x, y) => (y.s?.excess ?? -1e9) - (x.s?.excess ?? -1e9));
  const ended = Date.now() / 1000 >= p.endTs.toNumber();
  const sum = odds.filter((x) => !Number.isNaN(x)).reduce((s, x) => s + x, 0);

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(undefined);
    try {
      setMsg(await fn());
      await refreshOdds();
    } catch (e) {
      setMsg(explainTxError(e));
    } finally {
      setBusy(false);
    }
  };
  const buy = (slot: number) =>
    act(async () => {
      if (!Number.isFinite(amt) || amt <= 0) throw new Error("Enter an amount above 0.");
      const leg = await pm.fetchMarket(legs[slot]);
      if (!leg) throw new Error("This desk's market isn't open yet.");
      const q = await buyShares(provider, pm as never, { market: legs[slot], side: "yes", amountIn: Math.round(amt * 1e6), collateral: leg.collateralMint, creatorAuthority: leg.authority });
      return `Backed ${books[slot].desk?.name}: ${fmtShares(q.out)} shares for ${amt} ${IS_MAINNET ? "USDC" : "mUSDC"}`;
    });
  const claim = () =>
    act(async () => {
      const { legsClaimed } = await pm.flows.claimAllGroupWinnings({ legMarkets: legs.map((l) => (l.equals(PublicKey.default) ? null : l)) });
      return legsClaimed ? "Winnings claimed to your wallet" : "Nothing to claim for this wallet";
    });
  const faucet = () => act(() => requestFaucet(provider.wallet!.publicKey.toBase58()));
  const claimFees = () =>
    act(async () => {
      const me = provider.wallet.publicKey;
      const amount = fees;
      await sendIxs(provider, [
        createAssociatedTokenAccountIdempotentInstruction(me, getAssociatedTokenAddressSync(COLLATERAL_MINT, me), me, COLLATERAL_MINT),
        await program.methods
          .claimArenaFees()
          .accountsPartial({
            config: configPda(),
            arena: pk,
            arenaAuth: arenaAuthPda(pk),
            feeAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, arenaAuthPda(pk), true),
            creatorAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, a.creator),
          })
          .instruction(),
      ]);
      setFees(0);
      return `${amount.toFixed(2)} ${IS_MAINNET ? "USDC" : "mUSDC"} of creator fees sent to your wallet`;
    });
  const isCreator = connected && provider.wallet.publicKey.equals(a.creator);
  const winnings = a.settled && a.winner < a.deskCount ? held[a.winner] ?? 0 : 0;

  return (
    <>
      <Link href="/#arenas" className="back-link">← Arenas</Link>
      <div className="chips" style={{ marginTop: 16 }}><span className="chip live">Model Arena #{id}</span></div>
      <h1 className="title">{fixedStr(a.title)}</h1>
      <p className="lede">“{fixedStr(a.prompt)}”</p>
      <p className="mono muted" style={{ overflowWrap: "anywhere" }}>
        {a.deskCount} AI desks · same thesis, same limits, separate on-chain books · scored vs {bench} · <Countdown endTs={p.endTs.toNumber()} />{ended ? "" : " left"} ·{" "}
        <a href={explorer(pk.toBase58())} target="_blank" rel="noreferrer">{pk.toBase58().slice(0, 8)}…</a>
      </p>

      <MandateStrip
        benchSymbol={bench ?? "cash"}
        targetPct={p.targetExcessBps / 100}
        endTs={p.endTs.toNumber()}
        maxLeverage={p.maxLeverageBps / 10_000}
        maxLegs={p.maxLegs}
        maxTurnoverPct={p.maxTurnoverBps / 100}
        minIntervalSecs={p.minRebalanceInterval.toNumber()}
      />

      <div className="grid cols-2 detail-grid" style={{ marginTop: 20 }}>
        <div className="panel" style={{ overflowX: "auto" }}>
          <h2>Leaderboard</h2>
          <table className="stack-table">
            <thead><tr><th>#</th><th>Desk</th><th>Book</th><th>Return</th><th>vs {bench}</th><th>Confidence</th><th>NAV</th></tr></thead>
            <tbody>
              {ranked.map((b, i) => (
                <tr key={b.slot}>
                  <td data-label="Rank">{a.settled ? (b.slot === a.winner ? "🏆" : i + 1) : i + 1}</td>
                  <td data-label="Desk">
                    {b.id !== undefined ? <Link href={`/t/${b.id}`}><b>{b.desk?.name}</b></Link> : <b>{b.desk?.name}</b>}
                    <div className="mono muted" style={{ fontSize: 12 }}>{b.desk?.model}</div>
                  </td>
                  <td data-label="Book" className="muted" style={{ fontSize: 13 }}>{b.s?.legs.map((l) => `${l.weight >= 0 ? "+" : "−"}${l.symbol}`).join(" ") || "researching…"}</td>
                  <td data-label="Return" className={(b.s?.ret ?? 0) >= 0 ? "pos" : "neg"}>{b.s && b.s.status !== "drafting" ? fmtPct(b.s.ret) : "—"}</td>
                  <td data-label="vs bench" className={(b.s?.excess ?? 0) >= 0 ? "pos" : "neg"}>{fmtPct(b.s?.excess ?? null)}</td>
                  <td data-label="Confidence">{b.s?.confidence ? `${Math.round(b.s.confidence * 100)}%` : "—"}</td>
                  <td data-label="NAV">{b.s ? fmtUsd(b.s.nav) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted" style={{ fontSize: 13 }}>
            Highest excess return over {bench} at the deadline wins. Each desk committed its probability on-chain before trading;
            the program scores it with a Brier score.
          </p>
        </div>

        <div className="panel action" id="trade">
          <div className="action-head">
            <span className="kicker">Your move</span>
            <h2>Which AI wins?</h2>
          </div>
          {a.groupMarket.equals(PublicKey.default) ? (
            <div className="action-wait">
              <span className="spinner" aria-hidden />
              <div>
                <b>Desks are building their books</b>
                <p>The keeper opens a multi-outcome market on the winner once every desk has a book.</p>
              </div>
            </div>
          ) : (
            <>
              {books.map((b) => {
                const raw = odds[b.slot];
                const o = sum > 0 && !Number.isNaN(raw) ? raw / sum : raw; // implied chance, normalized across desks
                return (
                  <div key={b.slot} className="row arena-pick" style={{ alignItems: "center" }}>
                    <div style={{ flex: 2 }}>
                      <b>{b.desk?.name}</b>
                      {held[b.slot] > 0 && <span className="mono muted" style={{ fontSize: 12 }}> · you hold {held[b.slot].toFixed(2)} YES</span>}
                      <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${(o || 0) * 100}%` }} /><em style={{ background: "var(--chip)" }} /></div>
                    </div>
                    <div className="stat" style={{ flex: "none", minWidth: 88, textAlign: "right" }}>
                      <b>{Number.isNaN(o) || o === undefined ? "—" : `${(o * 100).toFixed(0)}%`}</b>
                      {!Number.isNaN(raw) && raw !== undefined && <span>price {(raw * 100).toFixed(0)}¢</span>}
                    </div>
                    {!a.settled && !ended && (
                      <button className="yes" style={{ flex: "none" }} disabled={busy || legs[b.slot].equals(PublicKey.default)} onClick={() => (connected ? buy(b.slot) : setVisible(true))}>
                        Back
                      </button>
                    )}
                  </div>
                );
              })}
              {!a.settled && !ended && (
                <>
                  <label htmlFor="amt">Amount per bet ({IS_MAINNET ? "USDC" : "mUSDC"})</label>
                  <div className="amount">
                    <input id="amt" type="number" inputMode="decimal" min={1} step="any" value={Number.isFinite(amt) ? amt : ""} onChange={(e) => setAmt(e.target.value === "" ? NaN : Number(e.target.value))} />
                    <div className="quick" role="group" aria-label="Quick amounts">
                      {[10, 25, 50, 100].map((v) => (
                        <button type="button" key={v} className={amt === v ? "" : "ghost"} aria-pressed={amt === v} onClick={() => setAmt(v)}>{v}</button>
                      ))}
                    </div>
                  </div>
                  {!connected && <p className="muted action-hint">Tap Back to connect a devnet wallet.</p>}
                </>
              )}
              {!a.settled && !ended && (
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  {!IS_MAINNET && (
                    <button className="ghost" disabled={!connected || busy || faucetStatus === "offline"} onClick={faucet} title={faucetStatus === "offline" ? "pm-AMM's devnet faucet is offline right now" : undefined}>
                      {faucetStatus === "offline" ? "Faucet offline" : "Get 1,000 test mUSDC"}
                    </button>
                  )}
                </div>
              )}
              {!a.settled && ended && <p className="notice">Betting closed. The program settles every book from the first oracle prints after the deadline.</p>}
              {a.settled && (
                <>
                  <p className="notice">
                    {a.winner < a.deskCount ? `Resolved by the program: ${desks[a.desks[a.winner]]?.name} won.` : "No winner: the group market was cancelled and stakes can be refunded."}
                    {connected && winnings > 0 ? ` You can claim ${winnings.toFixed(2)} ${IS_MAINNET ? "USDC" : "mUSDC"}.` : ""}
                  </p>
                  <button disabled={!connected || busy} onClick={claim}>Claim winnings</button>
                </>
              )}
              <p className="muted" style={{ fontSize: 12 }}>
                Predict pm-AMM group market · chances normalized across desks · each winning share pays 1 {IS_MAINNET ? "USDC" : "mUSDC"} · 2% fee on each trade, half to the arena creator ·{" "}
                <a href={explorer(a.groupMarket.toBase58())} target="_blank" rel="noreferrer">group account</a>
              </p>
            </>
          )}
          {isCreator && !a.groupMarket.equals(PublicKey.default) && (
            <button className="ghost creator-fees" disabled={busy || fees <= 0} title="Half of every 2% swap fee on this arena's markets is yours as its creator" onClick={claimFees}>
              {fees > 0 ? `Claim ${fees.toFixed(2)} ${IS_MAINNET ? "USDC" : "mUSDC"} creator fees` : "No creator fees to claim yet"}
            </button>
          )}
          {msg && <p className="notice">{msg}</p>}
        </div>
      </div>
      <JumpToAction label={a.settled ? "See the result" : ended ? "Market status" : "Back an AI"} />
    </>
  );
}
