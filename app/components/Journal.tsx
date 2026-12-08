"use client";
import { useEffect, useState } from "react";
import type { PublicKey } from "@solana/web3.js";
import { MICRO, createHash, entryPda, fixedStr, toHex } from "@thesis-desk/client";
import { explorer, fmtUsd, safeUrl, useProgram, type EntryAcc } from "@/lib/desk";
import type { MarketEvidence, RiskReport } from "@thesis-desk/client";
import { EvidencePanel } from "./EvidencePanel";

interface Memo {
  evidence?: MarketEvidence[];
  risk?: RiskReport;
  kind?: string;
  decision?: {
    action: string;
    headline: string;
    thesis_view: string;
    legs: { symbol: string; weight: number; rationale: string }[];
    hedge_logic: string;
    risks: string[];
    invalidation: string;
    confidence: number;
    sources: string[];
  };
  sizing_notes?: string[];
  model?: string;
}

/** Turn a failed memo fetch into a reason a reader (or the desk owner) can act on. */
function memoProblem(uri: string, err: Error): string {
  const u = safeUrl(uri);
  if (!u) return "The memo link stored on-chain is not a valid http(s) URL.";
  if (isPrivateHost(u.hostname)) return `The desk published this memo on a private address (${u.host}), so browsers can't reach it. The desk owner can publish it with MEMO_BASE_URL, NEXT_PUBLIC_MEMO_MIRRORS or MEMO_SERVER_URLS (see README → Memos).`;
  if (typeof window !== "undefined" && window.location.protocol === "https:" && u.protocol === "http:")
    return `Your browser blocked the memo because it is served over plain http (${u.host}) on an https page. The desk owner should serve memos over HTTPS or set NEXT_PUBLIC_MEMO_MIRRORS.`;
  if (err.name === "TimeoutError") return `The memo host (${u.host}) didn't answer in time. Try again later.`;
  if (err.message === "Memo request failed") return `The memo host (${u.host}) returned an error for this entry.`;
  return `Couldn't reach the memo host (${u.host}). It may be offline or not allow cross-site requests (CORS).`;
}

const isPrivateHost = (h: string) => /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(h);

/** Public mirrors of the desks' memo servers, e.g. "https://memos.example.com". */
const MIRRORS = (process.env.NEXT_PUBLIC_MEMO_MIRRORS ?? "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

/**
 * Where to look for a memo, in order: the URL committed on-chain (when this browser can
 * reach it), any configured public mirrors, then this app's own same-origin relay.
 * Every copy is re-hashed against the on-chain commitment, so a mirror can't forge one.
 */
function memoCandidates(uri: string, thesis: string, index: number): string[] {
  const u = safeUrl(uri);
  const out: string[] = [];
  const here = typeof window !== "undefined" ? window.location : undefined;
  const mixed = here?.protocol === "https:" && u?.protocol === "http:";
  const unreachable = u && isPrivateHost(u.hostname) && here && !isPrivateHost(here.hostname);
  if (u && !mixed && !unreachable) out.push(u.href);
  const path = `/memos/${thesis}/${index}.json`;
  for (const m of MIRRORS) out.push(m + path);
  out.push(`/api/memo/${thesis}/${index}`);
  return [...new Set(out)];
}

async function loadMemo(uri: string, thesis: string, index: number, hashHex: string) {
  let first: { text: string; verified: boolean } | undefined;
  let lastErr: Error = new Error("Memo request failed");
  for (const url of memoCandidates(uri, thesis, index)) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error("Memo request failed");
      const text = await r.text();
      const verified = toHex(createHash(text)) === hashHex;
      if (verified) return { text, verified };
      first ??= { text, verified };
    } catch (err) {
      lastErr = err as Error;
    }
  }
  if (first) return first; // reachable but altered: report the mismatch honestly
  throw lastErr;
}

type Row = { pk: PublicKey; e: EntryAcc; memo?: Memo; verified?: boolean; fetchErr?: string };

const shortHash = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;
const fmtWhen = (secs: number) =>
  new Date(secs * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Each entry's memo is fetched from its URI and re-hashed in the browser. */
export function Journal({ thesis, count }: { thesis: PublicKey; count: number }) {
  const { program } = useProgram();
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      // Entries live at PDA ["entry", thesis, index]; read them directly (no getProgramAccounts).
      const pdas = Array.from({ length: count }, (_, i) => entryPda(thesis, count - 1 - i));
      const accs = await program.account.journalEntry.fetchMultiple(pdas);
      const sorted = accs.flatMap((account, i) => (account ? [{ publicKey: pdas[i], account }] : []));
      const out: Row[] = await Promise.all(
        sorted.map(async ({ publicKey, account: e }) => {
          const uri = fixedStr(e.uri);
          try {
            const { text, verified } = await loadMemo(uri, thesis.toBase58(), e.index, toHex(e.memoHash));
            return { pk: publicKey, e, memo: JSON.parse(text) as Memo, verified };
          } catch (err) {
            return { pk: publicKey, e, fetchErr: memoProblem(uri, err as Error) };
          }
        }),
      );
      if (alive) setRows(out);
    })().catch((e) => console.warn("journal load failed", e));
    return () => {
      alive = false;
    };
  }, [program, thesis, count]);

  if (!rows.length) return <div className="panel muted">No decisions yet. The agent picks up new theses within a minute.</div>;
  return (
    <div className="panel">
      <h2>Decision journal</h2>
      <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>
        The agent commits a hash of each memo on-chain at least one slot before the trade it justifies. Your browser re-hashes every memo below.
      </p>
      {rows.map(({ pk, e, memo, verified, fetchErr }) => {
        const kind = Object.keys(e.kind)[0];
        const d = verified === true ? memo?.decision : undefined;
        return (
          <div className="entry" key={pk.toBase58()}>
            <div className="entry-head">
              <span className="chip">#{e.index} · {kind}</span>
              {e.superseded ? <span className="chip">superseded</span> : e.executed ? <span className="chip live">executed · NAV {fmtUsd(e.navAfter.toNumber() / MICRO)}</span> : kind !== "hold" ? <span className="chip drafting">pending</span> : null}
              {verified === true && <span className="chip live">✓ hash matches</span>}
              {verified === false && <span className="chip bad">✗ hash mismatch</span>}
              {fetchErr && <span className="chip warn">memo not loaded</span>}
              <span className="entry-meta">
                <time dateTime={new Date(e.committedTs.toNumber() * 1000).toISOString()}>{fmtWhen(e.committedTs.toNumber())}</time>
                <span className="mono" title="SHA-256 of the memo, committed on-chain">#{shortHash(toHex(e.memoHash))}</span>
                <a href={explorer(pk.toBase58())} target="_blank" rel="noreferrer">on-chain ↗</a>
              </span>
            </div>
            {fetchErr && <p className="entry-note">{fetchErr} The commitment hash above is still on-chain, so the memo can be verified once it's available.</p>}
            {verified === true && memo?.evidence && memo.risk && <EvidencePanel evidence={memo.evidence} risk={memo.risk} />}
            {verified === true && memo?.risk?.outcome === "blocked" && <p className="notice">The following is the agent's rejected proposal. No rebalance was authorized by this journal entry.</p>}
            {d && (
              <>
                <p style={{ margin: "8px 0 4px", fontWeight: 600 }}>{d.headline}</p>
                <p className="muted" style={{ margin: 0 }}>{d.thesis_view}</p>
                <details style={{ marginTop: 6 }}>
                  <summary className="muted">Legs, risks and sources</summary>
                  <ul>
                    {d.legs.map((l) => (
                      <li key={l.symbol}>
                        <b className={l.weight >= 0 ? "pos" : "neg"}>{l.weight >= 0 ? "Long" : "Short"} {l.symbol} {(Math.abs(l.weight) * 100).toFixed(0)}%</b> — {l.rationale}
                      </li>
                    ))}
                  </ul>
                  <p><b>Hedge logic.</b> {d.hedge_logic}</p>
                  <p><b>Risks.</b> {d.risks.join(" · ")}</p>
                  <p><b>Would exit if</b> {d.invalidation}</p>
                  <p className="muted">Confidence {(d.confidence * 100).toFixed(0)}% · model {memo?.model}</p>
                  {memo?.sizing_notes?.length ? <p className="muted">Sizing: {memo.sizing_notes.join("; ")}</p> : null}
                  {d.sources.length > 0 && (
                    <p className="muted" style={{ fontSize: 13 }}>
                      {d.sources.slice(0, 8).flatMap((s) => {
                        const u = safeUrl(s);
                        return u ? [<a key={s} href={u.href} target="_blank" rel="noreferrer nofollow" style={{ marginRight: 10 }}>{u.hostname}</a>] : [];
                      })}
                    </p>
                  )}
                </details>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
