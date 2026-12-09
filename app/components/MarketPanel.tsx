"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ComputeBudgetProgram, PublicKey } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN, configPda, explainTxError, launchMarketAccounts, mktAuthPda, pmYesPrice, quotePmBuy, randomMarketId, type PmQuote } from "@thesis-desk/client";
import { COLLATERAL_MINT, IS_MAINNET, PM_AMM_ID, explorer, paramsOf, useProgram, type ThesisAcc } from "@/lib/desk";
import { buyShares, fmtShares, sendIxs, unclaimedFees } from "@/lib/trade";
import { FAUCET_SUPPORT, requestFaucet, useFaucetStatus } from "@/lib/faucet";


export function MarketPanel({ pk, t, question, onChange }: { pk: PublicKey; t: ThesisAcc; question: string; onChange: () => void }) {
  const { program, provider, connected } = useProgram();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  /** Without a wallet, action buttons open the wallet picker instead of looking dead. */
  const needWallet = (fn: () => unknown) => () => (connected ? fn() : setVisible(true));
  const hasMarket = !t.pmMarket.equals(PublicKey.default);
  const pm = useMemo(
    () => (connected ? PmAmmClient.fromProvider(provider as never, PM_AMM_ID, COLLATERAL_MINT) : PmAmmClient.readOnly(provider.connection, PM_AMM_ID, COLLATERAL_MINT)),
    [connected, provider],
  );
  const [m, setM] = useState<Awaited<ReturnType<typeof pm.fetchMarket>>>(null);
  const [bal, setBal] = useState({ usdc: 0, yes: 0, no: 0 });
  const [fees, setFees] = useState(0); // creator's unclaimed share of swap fees, held by the market PDA
  const [amt, setAmt] = useState(10);
  const [busy, setBusy] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const faucetStatus = useFaucetStatus(!IS_MAINNET);

  const refresh = useCallback(async () => {
    if (!hasMarket) return;
    const mk = await pm.fetchMarket(t.pmMarket);
    setM(mk);
    if (publicKey && mk) {
      const get = async (mint: PublicKey) => {
        const r = await provider.connection.getTokenAccountBalance(getAssociatedTokenAddressSync(mint, publicKey)).catch(() => null);
        return r ? Number(r.value.uiAmount ?? 0) : 0;
      };
      setBal({ usdc: await get(COLLATERAL_MINT), yes: await get(mk.yesMint), no: await get(mk.noMint) });
      if (publicKey.equals(t.creator)) setFees(await unclaimedFees(provider.connection, mktAuthPda(pk), COLLATERAL_MINT));
    }
  }, [hasMarket, pm, t.pmMarket, t.creator, pk, publicKey, provider]);
  useEffect(() => {
    refresh();
    const i = setInterval(refresh, 10_000);
    return () => clearInterval(i);
  }, [refresh]);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setMsg(undefined);
    try {
      const done = await fn();
      setMsg(typeof done === "string" && !/^[1-9A-HJ-NP-Za-km-z]{64,}$/.test(done) ? done : `${label}: done`);
      await refresh();
      onChange();
    } catch (e) {
      setMsg(`${label} failed: ${explainTxError(e)}`);
    } finally {
      setBusy(undefined);
    }
  };
  const ata = (mint: PublicKey, owner = publicKey!) => createAssociatedTokenAccountIdempotentInstruction(publicKey!, getAssociatedTokenAddressSync(mint, owner, true), owner, mint);

  const launch = () =>
    run("Launch market", async () => {
      const id = randomMarketId();
      await sendIxs(provider, [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
        // creator-fee account for the PDA authority (receives 50% of swap fees)
        ata(COLLATERAL_MINT, mktAuthPda(pk)),
        await program.methods.launchMarket(new BN(id)).accountsPartial({ payer: publicKey!, ...launchMarketAccounts(pk, id, COLLATERAL_MINT) }).instruction(),
      ]);
      return "Market opened. The keeper seeds liquidity within a minute.";
    });

  const yes = m ? pmYesPrice(m) : 0.5;
  const empty = !!m && !m.resolved && m.totalLpShares.isZero();
  const ended = Date.now() / 1000 >= paramsOf(t).endTs.toNumber();
  const unit = IS_MAINNET ? "USDC" : "mUSDC";
  const validAmt = Number.isFinite(amt) && amt > 0;
  const short = connected && validAmt && amt > bal.usdc + 1e-9;
  const tradable = !!m && !m.resolved && !ended && !empty;

  // Live quotes: simulate the real swap for both sides so the user sees what they'd get before signing.
  const [quotes, setQuotes] = useState<{ yes?: PmQuote | string; no?: PmQuote | string }>({});
  useEffect(() => {
    if (!publicKey || !m || !tradable || !validAmt || short) {
      setQuotes({});
      return;
    }
    let live = true;
    const h = setTimeout(async () => {
      const q = async (side: "yes" | "no") => {
        try {
          const r = await quotePmBuy(provider.connection, pm as never, { market: t.pmMarket, signer: publicKey, side, amountIn: Math.round(amt * 1e6), collateral: m.collateralMint, creatorAuthority: m.authority });
          return r.ok ? r.quote : r.error;
        } catch (e) {
          return explainTxError(e);
        }
      };
      const [y, n] = await Promise.all([q("yes"), q("no")]);
      if (live) setQuotes({ yes: y, no: n });
    }, 350);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [publicKey, m, tradable, validAmt, short, amt, provider, pm, t.pmMarket]);

  const buy = (side: "yes" | "no") =>
    run(`Buy ${side.toUpperCase()}`, async () => {
      const q = await buyShares(provider, pm as never, { market: t.pmMarket, side, amountIn: Math.round(amt * 1e6), collateral: m!.collateralMint, creatorAuthority: m!.authority });
      return `Bought ${fmtShares(q.out)} ${side.toUpperCase()} for ${amt} ${unit}. Each pays 1 ${unit} if ${side.toUpperCase()} wins.`;
    });
  const addLiquidity = () =>
    run("Add liquidity", async () => {
      await sendIxs(provider, [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
        ata(COLLATERAL_MINT),
        await pm.ix.depositLiquidity({ signer: publicKey!, market: t.pmMarket, amount: Math.round(amt * 1e6), collateralMint: COLLATERAL_MINT }),
      ]);
      return `Added ${amt} ${unit} of liquidity.`;
    });
  const claimWinnings = () =>
    run("Claim winnings", async () => {
      await sendIxs(provider, [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
        ata(COLLATERAL_MINT),
        ata(m!.yesMint),
        ata(m!.noMint),
        await pm.ix.claimWinnings({ signer: publicKey!, market: t.pmMarket, collateralMint: COLLATERAL_MINT }),
      ]);
      return "Winnings claimed to your wallet.";
    });
  const quoteLine = (side: "yes" | "no") => {
    const q = quotes[side];
    if (q === undefined) return null;
    if (typeof q === "string") return <span className="neg">{side.toUpperCase()}: {q}</span>;
    const moved = Math.abs(q.yesAfter - q.yesBefore) * 100;
    return (
      <span>
        {side.toUpperCase()}: ≈ {fmtShares(q.out)} shares · avg {q.avgPrice.toFixed(3)} · pays {fmtShares(q.out)} {unit} if right
        {moved >= 0.5 && ` · moves YES ${(q.yesBefore * 100).toFixed(1)}% → ${(q.yesAfter * 100).toFixed(1)}%`}
      </span>
    );
  };
  const impact = (["yes", "no"] as const).map((s) => quotes[s]).filter((q): q is PmQuote => typeof q === "object").reduce((x, q) => Math.max(x, Math.abs(q.yesAfter - q.yesBefore)), 0);

  const isLive = "live" in t.status;

  if (!hasMarket) {
    return (
      <div className="panel action" id="trade">
        <div className="action-head">
          <span className="kicker">Your move</span>
          <h2>Prediction market</h2>
        </div>
        <p className="action-q">{question}</p>
        {isLive ? (
          <p className="muted" style={{ fontSize: 14 }}>
            The book is live. Open its market so anyone can bet (~0.06 SOL rent). The market is owned by a program address, so only the on-chain settlement can resolve it.
          </p>
        ) : (
          <div className="action-wait">
            <span className="spinner" aria-hidden />
            <div>
              <b>{ended ? "This thesis ended before its first trade" : "The agent is researching"}</b>
              <p>{ended ? "It settles as NO without a market." : "Betting opens automatically after the agent's first trade, usually within a few minutes."}</p>
            </div>
          </div>
        )}
        <button className="action-main btn-glow" onClick={needWallet(launch)} disabled={!!busy || (connected && !isLive)}>
          {busy ?? (!connected ? "Connect wallet" : isLive ? "Open market" : "Waiting for the agent's first trade")}
        </button>
        {msg && <p className="notice">{msg}</p>}
        <ul className="action-steps">
          <li>Get test {unit} from the faucet once the market opens</li>
          <li>Back the agent with YES, or fade it with NO</li>
          <li>At the deadline the program settles and pays winners</li>
        </ul>
      </div>
    );
  }

  return (
    <div className="panel action" id="trade">
      <div className="action-head">
        <span className="kicker">Your move</span>
        <h2>Prediction market</h2>
      </div>
      <p className="action-q">{question}</p>
      <div className="odds">
        <div className="odds-side yes"><span>YES</span><b>{(yes * 100).toFixed(1)}%</b></div>
        <div className="odds-side no"><span>NO</span><b>{((1 - yes) * 100).toFixed(1)}%</b></div>
      </div>
      <div className="bar odds-bar"><i style={{ width: `${yes * 100}%` }} /><em /></div>
      {m?.resolved ? (
        <>
          <p className="notice">Resolved {m.winningSide === 1 ? "YES" : "NO"} by on-chain settlement.</p>
          <button className="action-main btn-glow" disabled={!!busy} onClick={needWallet(claimWinnings)}>{busy ?? (connected ? "Claim winnings" : "Connect wallet to claim")}</button>
        </>
      ) : ended ? (
        <p className="notice">Trading closed. Settles from the first oracle prints after the deadline.</p>
      ) : (
        <>
          <label htmlFor="amt">Amount ({unit})</label>
          <div className="amount">
            <input id="amt" type="number" inputMode="decimal" min={1} step="any" value={Number.isFinite(amt) ? amt : ""} onChange={(e) => setAmt(e.target.value === "" ? NaN : Number(e.target.value))} />
            <div className="quick" role="group" aria-label="Quick amounts">
              {[10, 25, 50, 100].map((v) => (
                <button type="button" key={v} className={amt === v ? "" : "ghost"} aria-pressed={amt === v} onClick={() => setAmt(v)}>{v}</button>
              ))}
            </div>
          </div>
          {empty && (
            <p className="notice">
              This market has no liquidity yet, so bets can&apos;t fill. Anyone can add some with <b>Add liquidity</b> below; the keeper also seeds new markets automatically whenever it holds test {unit}.
            </p>
          )}
          <div className="bet-row">
            <button className="yes bet" disabled={!!busy || (connected && (empty || !validAmt || short))} onClick={needWallet(() => buy("yes"))}>
              <b>{busy === "Buy YES" ? "Buying…" : "Back YES"}</b><small>wins if it hits</small>
            </button>
            <button className="no bet" disabled={!!busy || (connected && (empty || !validAmt || short))} onClick={needWallet(() => buy("no"))}>
              <b>{busy === "Buy NO" ? "Buying…" : "Fade NO"}</b><small>wins if it misses</small>
            </button>
          </div>
          <p className="muted action-hint">{connected ? `Each winning share pays 1 ${unit}.` : "Tap a side to connect a devnet wallet."}</p>
          {short && (
            <p className="neg action-hint">
              Not enough {unit}: you have {bal.usdc.toFixed(2)}.
              {!IS_MAINNET && (faucetStatus === "offline"
                ? <> pm-AMM&apos;s devnet faucet is offline right now; ask the pm-AMM team on <a href={FAUCET_SUPPORT} target="_blank" rel="noreferrer">Telegram</a>.</>
                : " Use the faucet below.")}
            </p>
          )}
          {(quotes.yes !== undefined || quotes.no !== undefined) && (
            <p className="mono muted" style={{ fontSize: 12, marginTop: 8, display: "grid", gap: 2 }}>
              {quoteLine("yes")}
              {quoteLine("no")}
            </p>
          )}
          {impact >= 0.05 && (
            <p className="notice" style={{ fontSize: 13 }}>
              Thin market: {amt} {unit} moves the price by {(impact * 100).toFixed(0)} points. A smaller amount gets a better price, and adding liquidity deepens the pool.
            </p>
          )}
          <div className="secondary-actions">
            <button className="ghost" disabled={!connected || !!busy || !validAmt || short} onClick={addLiquidity}>{busy === "Add liquidity" ? "Adding…" : `Add ${validAmt ? amt : ""} liquidity`}</button>
            {!IS_MAINNET && <button
              className="ghost"
              disabled={!connected || !!busy || faucetStatus === "offline"}
              title={faucetStatus === "offline" ? "pm-AMM's devnet faucet is offline right now" : undefined}
              onClick={() => run("Faucet", () => requestFaucet(publicKey!.toBase58()))}
            >
              {busy === "Faucet" ? "Requesting…" : faucetStatus === "offline" ? "Faucet offline" : `Get 1,000 test ${unit}`}
            </button>}
          </div>
        </>
      )}
      {connected && (
        <div className="balances" aria-label="Your balances">
          <span><small>{unit}</small><b>{bal.usdc.toFixed(2)}</b></span>
          <span className="pos"><small>YES</small><b>{bal.yes.toFixed(2)}</b></span>
          <span className="neg"><small>NO</small><b>{bal.no.toFixed(2)}</b></span>
        </div>
      )}
      {publicKey?.equals(t.creator) && (
        <button
          className="ghost creator-fees"
          disabled={!!busy || fees <= 0}
          title="Half of every 2% swap fee on this market is yours as the thesis creator"
          onClick={() =>
            run("Claim creator fees", async () => {
              await sendIxs(provider, [
                ata(COLLATERAL_MINT),
                await program.methods
                  .claimCreatorFees()
                  .accountsPartial({
                    config: configPda(),
                    thesis: pk,
                    mktAuth: mktAuthPda(pk),
                    feeAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, mktAuthPda(pk), true),
                    creatorAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, t.creator),
                  })
                  .instruction(),
              ]);
              return `${fees.toFixed(2)} ${unit} of creator fees sent to your wallet.`;
            })
          }
        >
          {busy === "Claim creator fees" ? "Claiming…" : fees > 0 ? `Claim ${fees.toFixed(2)} ${unit} creator fees` : "No creator fees to claim yet"}
        </button>
      )}
      {msg && <p className="notice">{msg}</p>}
      <p className="muted" style={{ fontSize: 12 }}>
        Predict pm-AMM · 2% fee on each trade, half to the thesis creator · <a href={explorer(t.pmMarket.toBase58())} target="_blank" rel="noreferrer">market account</a>
      </p>
    </div>
  );
}
