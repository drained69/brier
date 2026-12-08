"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { ComputeBudgetProgram } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN, configPda, explainTxError, launchMarketAccounts, mktAuthPda, pmYesPrice, quotePmBuy, randomMarketId, type PmQuote } from "@thesis-desk/client";
import { COLLATERAL_MINT, IS_MAINNET, PM_AMM_ID, explorer, paramsOf, useProgram, type ThesisAcc } from "@/lib/desk";
import { buyShares, fmtShares, sendIxs } from "@/lib/trade";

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
          <button disabled={!connected || !!busy} onClick={claimWinnings}>{busy ?? "Claim winnings"}</button>
        </>
      ) : ended ? (
        <p className="notice">Trading closed. Settles from the first oracle prints after the deadline.</p>
      ) : (
        <>
          <label htmlFor="amt">Amount ({unit})</label>
          <input id="amt" type="number" min={1} step="any" value={Number.isFinite(amt) ? amt : ""} onChange={(e) => setAmt(e.target.value === "" ? NaN : Number(e.target.value))} />
          {empty && (
            <p className="notice">This market has no liquidity yet. The keeper seeds new markets within a minute, or add some below.</p>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <button className="yes" disabled={!connected || !!busy || empty || !validAmt || short} onClick={() => buy("yes")}>{busy === "Buy YES" ? "Buying…" : "Back the agent (YES)"}</button>
            <button className="no" disabled={!connected || !!busy || empty || !validAmt || short} onClick={() => buy("no")}>{busy === "Buy NO" ? "Buying…" : "Fade it (NO)"}</button>
          </div>
          {!connected && <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Connect a wallet to trade.</p>}
          {short && <p className="neg" style={{ fontSize: 13, marginTop: 8 }}>Not enough {unit}: you have {bal.usdc.toFixed(2)}.{!IS_MAINNET && " Use the faucet below."}</p>}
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
          <div className="row" style={{ marginTop: 10 }}>
            <button className="ghost" disabled={!connected || !!busy || !validAmt || short} onClick={addLiquidity}>{busy === "Add liquidity" ? "Adding…" : `Add ${validAmt ? amt : ""} liquidity`}</button>
            {!IS_MAINNET && <button
              className="ghost"
              disabled={!connected || !!busy}
              onClick={() =>
                run("Faucet", async () => {
                  const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: publicKey!.toBase58() }) });
                  if (!r.ok) throw new Error(r.status === 429 ? "the faucet is rate-limited, try again in a bit" : `faucet returned ${r.status}`);
                  return `1,000 test ${unit} sent to your wallet.`;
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
          you: {bal.usdc.toFixed(2)} {unit} · {bal.yes.toFixed(2)} YES · {bal.no.toFixed(2)} NO
        </p>
      )}
      {publicKey?.equals(t.creator) && (
        <button
          className="ghost"
          disabled={!!busy}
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
              return "Creator fees sent to your wallet.";
            })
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
