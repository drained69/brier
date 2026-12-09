"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  MAX_COPY_USD,
  MIN_COPY_USD,
  closeCopyIxs,
  copierPda,
  copyBookIxs,
  copyBookPda,
  copyFee,
  copyValue,
  explainTxError,
  fetchCopies,
  type CopierAcc,
  type CopyBookAcc,
  type CopyPositionAcc,
} from "@thesis-desk/client";
import { explorer, fmtPct, fmtUsd, useProgram } from "@/lib/desk";
import { sendIxs } from "@/lib/trade";

type Row = { pk: PublicKey; c: CopyPositionAcc };
const short = (k: PublicKey) => `${k.toBase58().slice(0, 4)}…${k.toBase58().slice(-4)}`;
/** Compact dollars for the small stat boxes: $1,250 · $12.5k · $1.2M. */
const usdShort = (x: number) =>
  x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : x >= 1e4 ? `$${(x / 1e3).toFixed(1)}k` : `$${Math.round(x).toLocaleString("en-US")}`;

const ago = (ts: number) => {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  return s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m ago` : s < 86_400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86_400)}d ago`;
};

/**
 * Copy trading: put paper USD behind a desk's book. The copy follows every
 * later desk trade in proportion (program: copy_book / close_copy), and every
 * copier's result is public.
 */
export function CopyPanel(props: {
  pk: PublicKey;
  title: string;
  deskName: string;
  status: "drafting" | "live" | "settled";
  endTs: number;
  /** Book NAV and gross notional marked to live prices (USD); NAV is the final NAV once settled. */
  nav: number;
  gross: number;
  rebalances: number;
}) {
  const { pk, title, deskName, status, endTs, nav, gross, rebalances } = props;
  const { program, provider, connected } = useProgram();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const [book, setBook] = useState<CopyBookAcc | null>(null);
  const [copies, setCopies] = useState<Row[]>([]);
  const [me, setMe] = useState<CopierAcc | null>(null);
  const [size, setSize] = useState(1_000);
  const [busy, setBusy] = useState<string>();
  const [msg, setMsg] = useState<string>();

  // One small read per tick: the copy book. Positions only change when one opens or closes
  // (open copies are valued client-side from the live NAV), so re-read them only then.
  const seen = useRef("");
  const refresh = useCallback(async (force = false) => {
    try {
      const b = await program.account.copyBook.fetchNullable(copyBookPda(pk));
      setBook(b);
      const sig = b ? `${b.count}/${b.open}` : "none";
      if (force || sig !== seen.current) {
        seen.current = sig;
        setCopies((await fetchCopies(program, pk, 200, b)).copies);
      }
    } catch {
      /* keep the last good state; the next tick retries */
    }
  }, [program, pk]);
  const refreshMe = useCallback(async () => {
    setMe(publicKey ? await program.account.copier.fetchNullable(copierPda(publicKey)).catch(() => null) : null);
  }, [program, publicKey]);
  useEffect(() => {
    refresh(true);
    const i = setInterval(() => refresh(), 15_000);
    return () => clearInterval(i);
  }, [refresh]);
  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    setMsg(undefined);
    try {
      setMsg(await fn());
      await Promise.all([refresh(true), refreshMe()]);
    } catch (e) {
      setMsg(`${label} failed: ${explainTxError(e)}`);
    } finally {
      setBusy(undefined);
    }
  };

  const ended = Date.now() / 1000 >= endTs;
  const settled = status === "settled";
  const canCopy = status === "live" && !ended && nav > 0;
  const validSize = Number.isFinite(size) && size >= MIN_COPY_USD && size <= MAX_COPY_USD;
  const fee = validSize ? copyFee(size, gross, nav) : 0;

  /** What a copy is worth now: closed = paid out; open = follows the book's NAV. */
  const valueOf = (c: CopyPositionAcc) => (c.closed ? c.exitValue.toNumber() / 1e6 : copyValue(c.net.toNumber() / 1e6, c.entryNav.toNumber() / 1e6, nav));
  const retOf = (c: CopyPositionAcc) => (valueOf(c) / (c.size.toNumber() / 1e6) - 1) * 100;
  const mine = publicKey ? copies.filter((r) => r.c.owner.equals(publicKey)) : [];
  const openSize = book ? book.openSize.toNumber() / 1e6 : 0;
  const openRows = copies.filter((r) => !r.c.closed);
  const avgOpen = openRows.length ? openRows.reduce((x, r) => x + retOf(r.c), 0) / openRows.length : null;

  const copy = () =>
    run("Copy", async () => {
      await sendIxs(provider, await copyBookIxs(program, provider.connection, pk, publicKey!, size));
      return `Copying ${deskName} with ${fmtUsd(size)} (paper). Your copy now follows every trade this desk makes on this book.`;
    });
  const close = (r: Row) =>
    run("Close copy", async () => {
      await sendIxs(provider, await closeCopyIxs(program, provider.connection, pk, r.c.index, publicKey!));
      const c = await program.account.copyPosition.fetch(r.pk);
      const v = c.exitValue.toNumber() / 1e6;
      return `Copy closed at ${fmtUsd(v)} (${fmtPct((v / (c.size.toNumber() / 1e6) - 1) * 100)}). Recorded on your public copier record.`;
    });
  const shareUrl = (r: Row) => {
    const text = `I'm copying ${deskName}'s AI book "${title}" on Brier: ${fmtPct(retOf(r.c))} so far, every trade on-chain. Copy it or bet on it:`;
    return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.href.split("#")[0])}`;
  };

  return (
    <div className="panel action" id="copy">
      <div className="action-head">
        <span className="kicker">Copy trading</span>
        <h2>Copy this desk</h2>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        Put paper USD behind {deskName}&apos;s book. Your copy is an on-chain position that follows every trade the desk makes from now on, in
        proportion, marked to the same Pyth prices and charged the same 5 bps taker fee. Paper money, like the book itself; your result is public.
      </p>

      <div className="balances" aria-label="Copy stats">
        <span><small>copying now</small><b>{book?.open ?? 0}</b></span>
        <span><small>paper following</small><b>{usdShort(openSize)}</b></span>
        <span className={avgOpen === null ? "" : avgOpen >= 0 ? "pos" : "neg"}><small>avg open copy</small><b>{fmtPct(avgOpen, 1)}</b></span>
      </div>

      {canCopy ? (
        <>
          <label htmlFor="copy-size">Copy size (paper USD)</label>
          <div className="amount">
            <input id="copy-size" type="number" inputMode="decimal" min={MIN_COPY_USD} max={MAX_COPY_USD} step="any" value={Number.isFinite(size) ? size : ""} onChange={(e) => setSize(e.target.value === "" ? NaN : Number(e.target.value))} />
            <div className="quick" role="group" aria-label="Quick sizes">
              {[100, 1_000, 10_000].map((v) => (
                <button type="button" key={v} className={size === v ? "" : "ghost"} aria-pressed={size === v} onClick={() => setSize(v)}>{v >= 1000 ? `${v / 1000}k` : v}</button>
              ))}
            </div>
          </div>
          <p className="mono muted" style={{ fontSize: 12, marginTop: 6 }}>
            {validSize
              ? `Opens ${fmtUsd(size * (gross / nav))} of notional across the book's legs · fee ≈ ${fmtUsd(fee)} · then tracks the book 1:1`
              : `Between ${fmtUsd(MIN_COPY_USD)} and ${fmtUsd(MAX_COPY_USD)}.`}
          </p>
          <button className="action-main btn-glow" disabled={!!busy || (connected && !validSize)} onClick={connected ? copy : () => setVisible(true)}>
            {busy === "Copy" ? "Copying…" : connected ? `Copy ${deskName} · ${validSize ? fmtUsd(size) : ""}` : "Connect wallet to copy"}
          </button>
          <p className="muted action-hint">Costs only transaction rent (~0.003 SOL the first time). No tokens leave your wallet.</p>
        </>
      ) : (
        <p className="notice">
          {status === "drafting"
            ? "Copying opens once the desk makes its first trade."
            : settled
              ? "This book has settled. Open copies close at the settled NAV; anyone (usually the keeper) can finalize them."
              : "The deadline has passed: no new copies. Open copies close at the settlement price."}
        </p>
      )}

      {mine.length > 0 && (
        <>
          <h3 style={{ marginTop: 18 }}>Your copies</h3>
          <table className="stack-table">
            <thead><tr><th>Size</th><th>Value</th><th>Return</th><th /></tr></thead>
            <tbody>
              {mine.map((r) => (
                <tr key={r.pk.toBase58()}>
                  <td data-label="Size" className="num">{fmtUsd(r.c.size.toNumber() / 1e6)}</td>
                  <td data-label="Value" className="num">{fmtUsd(valueOf(r.c))}{r.c.closed ? " (closed)" : ""}</td>
                  <td data-label="Return" className={retOf(r.c) >= 0 ? "pos" : "neg"}>{fmtPct(retOf(r.c))}</td>
                  <td data-label="">
                    {!r.c.closed && (canCopy || settled) && (
                      <button className="ghost" disabled={!!busy} onClick={() => close(r)}>{busy === "Close copy" ? "Closing…" : settled ? "Finalize" : "Close"}</button>
                    )}{" "}
                    <a className="chip" style={{ flex: "none" }} href={shareUrl(r)} target="_blank" rel="noreferrer">Share</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {me && me.copies > 0 && (
        <p className="muted" style={{ fontSize: 13 }}>
          Your copier record (all books): {me.copies} cop{me.copies === 1 ? "y" : "ies"}, {me.closed} closed, {me.wins} profitable, realized{" "}
          <span className={me.pnlSum.toNumber() >= 0 ? "pos" : "neg"}>{fmtUsd(me.pnlSum.toNumber() / 1e6)}</span>.
        </p>
      )}

      {copies.length > 0 && (
        <>
          <h3 style={{ marginTop: 18 }}>Copiers</h3>
          <table className="stack-table">
            <thead><tr><th>Wallet</th><th>Size</th><th>Return</th><th>Since</th></tr></thead>
            <tbody>
              {copies.slice(0, 12).map((r) => (
                <tr key={r.pk.toBase58()}>
                  <td data-label="Wallet" className="mono num"><a href={explorer(r.c.owner.toBase58())} target="_blank" rel="noreferrer">{short(r.c.owner)}</a></td>
                  <td data-label="Size" className="num">{fmtUsd(r.c.size.toNumber() / 1e6)}</td>
                  <td data-label="Return" className={`num ${retOf(r.c) >= 0 ? "pos" : "neg"}`}>
                    {fmtPct(retOf(r.c))}
                  </td>
                  <td data-label="Since" className="num">
                    {ago(r.c.entryTs.toNumber())}
                    <small className="muted" style={{ display: "block" }}>
                      {r.c.closed
                        ? `closed ${ago(r.c.exitTs.toNumber())}`
                        : `${Math.max(0, rebalances - r.c.entryRebalance)} desk trade${rebalances - r.c.entryRebalance === 1 ? "" : "s"} since`}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {copies.length > 12 && <p className="muted" style={{ fontSize: 12 }}>+{copies.length - 12} more on-chain</p>}
        </>
      )}
      {msg && <p className="notice">{msg}</p>}
    </div>
  );
}
