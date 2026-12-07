"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ComputeBudgetProgram, PublicKey } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useWallet } from "@solana/wallet-adapter-react";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN, configPda, launchMarketAccounts, mktAuthPda, pmYesPrice, randomMarketId } from "@thesis-desk/client";
import { COLLATERAL_MINT, IS_MAINNET, PM_AMM_ID, explorer, paramsOf, useProgram, type ThesisAcc } from "@/lib/desk";

const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";

export function MarketPanel({ pk, t, question, onChange }: { pk: PublicKey; t: ThesisAcc; question: string; onChange: () => void }) {
  const { program, provider, connected } = useProgram();
  const { publicKey } = useWallet();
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

  if (!hasMarket) {
    return (
      <div className="panel">
        <h2>Prediction market</h2>
        <p className="muted">{question}</p>
        <p className="muted" style={{ fontSize: 14 }}>
          No market yet. Anyone can open one once the book is live (~0.06 SOL rent). Its authority is a program-owned address, so it can only be resolved by the on-chain settlement.
        </p>
        <button onClick={launch} disabled={!connected || !!busy || !("live" in t.status)}>
          {busy ?? ("live" in t.status ? "Open market" : "Waiting for the agent's first book")}
        </button>
        {msg && <p className="notice">{msg}</p>}
      </div>
    );
  }

  return (
    <div className="panel">
      <h2>Prediction market</h2>
      <p style={{ marginTop: -4 }}>{question}</p>
      <div className="row" style={{ alignItems: "center" }}>
        <div className="stat"><b className="pos">{(yes * 100).toFixed(1)}%</b><span>YES</span></div>
        <div className="stat"><b className="neg">{((1 - yes) * 100).toFixed(1)}%</b><span>NO</span></div>
      </div>
      <div className="bar" style={{ margin: "10px 0 14px" }}><i style={{ width: `${yes * 100}%` }} /><em /></div>
      {m?.resolved ? (
        <>
          <p className="notice">Resolved {m.winningSide === 1 ? "YES" : "NO"} by on-chain settlement.</p>
          <button disabled={!connected || !!busy} onClick={() => run("Claim winnings", () => pm.send.claimWinnings(t.pmMarket))}>Claim winnings</button>
        </>
      ) : ended ? (
        <p className="notice">Trading closed. Settles from the first oracle prints after the deadline.</p>
      ) : (
        <>
          <label htmlFor="amt">Amount ({IS_MAINNET ? "USDC" : "mUSDC"})</label>
          <input id="amt" type="number" min={1} value={amt} onChange={(e) => setAmt(Number(e.target.value))} />
          {empty && (
            <p className="notice">This market has no liquidity yet. The keeper seeds new markets within a minute, or add some below.</p>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <button className="yes" disabled={!connected || !!busy || empty} onClick={() => buy("yes")}>Back the agent (YES)</button>
            <button className="no" disabled={!connected || !!busy || empty} onClick={() => buy("no")}>Fade it (NO)</button>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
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
        <p className="mono muted" style={{ marginTop: 12 }}>
          you: {bal.usdc.toFixed(2)} {IS_MAINNET ? "USDC" : "mUSDC"} · {bal.yes.toFixed(2)} YES · {bal.no.toFixed(2)} NO
        </p>
      )}
      {publicKey?.equals(t.creator) && (
        <button
          className="ghost"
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
