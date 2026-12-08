"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ComputeBudgetProgram, PublicKey } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN, configPda, launchMarketAccounts, mktAuthPda, pmYesPrice, randomMarketId } from "@thesis-desk/client";
import { COLLATERAL_MINT, IS_MAINNET, PM_AMM_ID, explorer, paramsOf, useProgram, type ThesisAcc } from "@/lib/desk";

const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";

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
  const [amt, setAmt] = useState(10);
  const [busy, setBusy] = useState<string>();
  const [msg, setMsg] = useState<string>();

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
    }
  }, [hasMarket, pm, t.pmMarket, publicKey, provider]);
  useEffect(() => {
    refresh();
    const i = setInterval(refresh, 10_000);
    return () => clearInterval(i);
  }, [refresh]);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setMsg(undefined);
    try {
      await fn();
      setMsg(`${label}: done`);
      await refresh();
      onChange();
    } catch (e) {
      setMsg(`${label} failed: ${(e as Error).message.split("\n")[0]}`);
    } finally {
      setBusy(undefined);
    }
  };

  const launch = () =>
    run("Launch market", async () => {
      const id = randomMarketId();
      await program.methods
        .launchMarket(new BN(id))
        .accountsPartial({ payer: publicKey!, ...launchMarketAccounts(pk, id, COLLATERAL_MINT) })
        .preInstructions([
          ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
          // creator-fee account for the PDA authority (receives 50% of swap fees)
          createAssociatedTokenAccountIdempotentInstruction(publicKey!, getAssociatedTokenAddressSync(COLLATERAL_MINT, mktAuthPda(pk), true), mktAuthPda(pk), COLLATERAL_MINT),
        ])
        .rpc();
    });

  const yes = m ? pmYesPrice(m) : 0.5;
  const empty = !!m && !m.resolved && m.totalLpShares.isZero();
  const ended = Date.now() / 1000 >= paramsOf(t).endTs.toNumber();
  const buy = (side: "yes" | "no") =>
    run(`Buy ${side.toUpperCase()}`, async () => {
      const p = side === "yes" ? yes : 1 - yes;
      const minOut = Math.floor(((amt * 0.98) / Math.max(p, 0.01)) * 0.9 * 1e6); // 2% fee, 10% slippage tolerance
      await pm.send.swap(t.pmMarket, side === "yes" ? "usdcToYes" : "usdcToNo", Math.round(amt * 1e6), minOut);
    });

  const unit = IS_MAINNET ? "USDC" : "mUSDC";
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
          <button className="action-main btn-glow" disabled={!!busy} onClick={needWallet(() => run("Claim winnings", () => pm.send.claimWinnings(t.pmMarket)))}>{connected ? "Claim winnings" : "Connect wallet to claim"}</button>
        </>
      ) : ended ? (
        <p className="notice">Trading closed. Settles from the first oracle prints after the deadline.</p>
      ) : (
        <>
          <label htmlFor="amt">Amount ({unit})</label>
          <div className="amount">
            <input id="amt" type="number" inputMode="decimal" min={1} value={amt} onChange={(e) => setAmt(Number(e.target.value))} />
            <div className="quick" role="group" aria-label="Quick amounts">
              {[10, 25, 50, 100].map((v) => (
                <button type="button" key={v} className={amt === v ? "" : "ghost"} aria-pressed={amt === v} onClick={() => setAmt(v)}>{v}</button>
              ))}
            </div>
          </div>
          {empty && <p className="notice">This market has no liquidity yet. The keeper seeds new markets within a minute, or add some below.</p>}
          <div className="bet-row">
            <button className="yes bet" disabled={!!busy || (connected && empty)} onClick={needWallet(() => buy("yes"))}>
              <b>Back YES</b><small>wins if it hits</small>
            </button>
            <button className="no bet" disabled={!!busy || (connected && empty)} onClick={needWallet(() => buy("no"))}>
              <b>Fade NO</b><small>wins if it misses</small>
            </button>
          </div>
          <p className="muted action-hint">{connected ? `Each winning share pays 1 ${unit}.` : "Tap a side to connect a devnet wallet."}</p>
          <div className="secondary-actions">
            <button className="ghost" disabled={!connected || !!busy} onClick={() => run("Add liquidity", () => pm.send.depositLiquidity(t.pmMarket, amt))}>Add {amt} liquidity</button>
            {!IS_MAINNET && <button
              className="ghost"
              disabled={!connected || !!busy}
              onClick={() =>
                run("Faucet", async () => {
                  const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: publicKey!.toBase58() }) });
                  if (!r.ok) throw new Error(`faucet ${r.status}`);
                })
              }
            >
              Get 1,000 test mUSDC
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
          disabled={!!busy}
          onClick={() =>
            run("Claim creator fees", () =>
              program.methods
                .claimCreatorFees()
                .accountsPartial({
                  config: configPda(),
                  thesis: pk,
                  mktAuth: mktAuthPda(pk),
                  feeAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, mktAuthPda(pk), true),
                  creatorAta: getAssociatedTokenAddressSync(COLLATERAL_MINT, t.creator),
                })
                .rpc(),
            )
          }
        >
          Claim your creator fees
        </button>
      )}
      {msg && <p className="notice">{msg}</p>}
      <p className="muted" style={{ fontSize: 12 }}>
        Predict pm-AMM · 2% fee (half to the thesis creator) · <a href={explorer(t.pmMarket.toBase58())} target="_blank" rel="noreferrer">market account</a>
      </p>
    </div>
  );
}
