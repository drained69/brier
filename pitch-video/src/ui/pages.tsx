/**
 * Screens rebuilt from the real components, with their real copy:
 * CreateThesis, t/[id] (book, journal, MarketPanel), DeskBoard, a/[id], home hero.
 * Coordinates are page px inside the 1280x706 area under the app header.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { EX } from "../data";
import { fmtInt, fmtPct, fmtUsd, prog } from "../lib/anim";
import { font, light } from "../tokens";
import { Abs, Bar, Btn, Chip, Field, H1Title, Kicker, Label, Mono, Muted, Notice, Panel, Stat, Table, Td, Th } from "./kit";
import { Caret } from "../components/Cards";
import { Logo } from "../components/Logo";

const T = light;
const th = EX.thesis;

/* ------------------------------------------------------------ CreateThesis */
export type FormState = {
  scroll?: number;
  mode?: "solo" | "arena";
  title?: string;
  prompt?: string;
  caret?: boolean;
  focus?: "prompt" | "bench" | "target" | "horizon" | "desk" | null;
  bench?: string;
  target?: string;
  horizon?: string;
  deskOpen?: number; // 0..1 dropdown
  desk?: string;
  arenaPicked?: number; // how many pills lit
  submitPress?: number;
  busy?: boolean;
};

export const FORM = { x: 240, w: 800 };

export const CreateForm: React.FC<FormState> = ({
  scroll = 0, mode = "solo", title = "", prompt = "", caret, focus, bench = "BTC", target = "3", horizon = "7 days",
  deskOpen = 0, desk = "Claude · claude-sonnet · Brier 0.183", arenaPicked = 0, submitPress = 0, busy,
}) => {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  const arenaN = Math.max(arenaPicked, 0);
  return (
    <div style={{ position: "absolute", left: 0, top: -scroll, width: 1280, height: 900 }}>
      <Abs x={40} y={20} w={180}>
        <Kicker>New thesis</Kicker>
        <Muted size={13} style={{ marginTop: 10 }}>Paper perp book · Pyth marks · pm-AMM market</Muted>
      </Abs>
      <Panel x={FORM.x} y={20} w={FORM.w} h={786}>
        <div style={{ font: `600 22px ${font.display}`, letterSpacing: "-0.02em", color: T.ink }}>State a thesis</div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <Btn kind={mode === "solo" ? "ink" : "ghost"}>One AI desk</Btn>
          <Btn kind={mode === "arena" ? "ink" : "ghost"}>Model Arena</Btn>
        </div>
        <Muted style={{ marginTop: 12 }}>
          Say what you believe in plain words. The agent researches it, builds a hedged long/short book inside your limits, and a public market opens on whether it beats the benchmark.
        </Muted>
        <Label style={{ marginTop: 14 }}>Name ({bytes(title)}/64)</Label>
        <Field>{title || <span style={{ color: T.faint }}>Solana relative strength</span>}</Field>
        <Label style={{ marginTop: 16 }}>Your thesis ({bytes(prompt)}/280)</Label>
        <Field h={92} focus={focus === "prompt"} style={{ font: `400 17px/1.5 ${font.sans}` }}>
          {prompt ? prompt : !caret ? <span style={{ color: T.faint }}>Solana strengthens relative to Ethereum. What does the evidence support?</span> : null}
          {caret !== undefined && <Caret on={!!caret} h={20} />}
        </Field>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {["Solana relative strength", "DeFi conviction", "Bitcoin resilience"].map((x) => (
            <Btn key={x} kind="ghost" small>{x}</Btn>
          ))}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          {[
            ["Must beat", bench, "bench"],
            ["By at least (%)", target, "target"],
            ["Horizon", horizon, "horizon"],
          ].map(([l, v, k]) => (
            <div key={l} style={{ flex: 1 }}>
              <Label>{l}</Label>
              <Field select={k !== "target"} focus={focus === k}>{v}</Field>
            </div>
          ))}
        </div>
        {mode === "solo" ? (
          <div style={{ marginTop: 16, position: "relative" }}>
            <Label>AI desk</Label>
            <Field select focus={focus === "desk"}>{desk}</Field>
            {deskOpen > 0 && (
              <div style={{ position: "absolute", left: 0, right: 0, top: 70, zIndex: 5, background: T.panel, border: `1px solid ${T.lineStrong}`, borderRadius: 12, boxShadow: "0 12px 30px rgba(17,17,17,0.14)", overflow: "hidden", opacity: deskOpen, transform: `translateY(${(1 - deskOpen) * -8}px)` }}>
                {EX.desks.map((d, i) => (
                  <div key={d.name} style={{ padding: "11px 14px", font: `400 15px ${font.sans}`, color: T.ink, background: i === 0 && deskOpen > 0.99 ? T.chip : "transparent", borderTop: i ? `1px solid ${T.line}` : 0, display: "flex", justifyContent: "space-between" }}>
                    <span>{d.name} · {d.model}</span>
                    <Mono>Brier {d.brier.toFixed(3)}</Mono>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginTop: 16 }}>
            <Label>Competing desks (2-4): each runs its own book; a market asks which one wins</Label>
            <div style={{ display: "flex", gap: 8 }}>
              {EX.desks.map((d, i) => (
                <Btn key={d.name} kind={i < arenaN ? "ink" : "ghost"} small>{d.name}</Btn>
              ))}
            </div>
          </div>
        )}
        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          {[["Max gross leverage: 2x", 0.25], ["Max positions: 5", 0.5]].map(([l, v]) => (
            <div key={l as string} style={{ flex: 1 }}>
              <Label>{l}</Label>
              <div style={{ position: "relative", height: 20 }}>
                <div style={{ position: "absolute", top: 8, left: 0, right: 0, height: 4, borderRadius: 2, background: T.chip }} />
                <div style={{ position: "absolute", top: 8, left: 0, width: `${(v as number) * 100}%`, height: 4, borderRadius: 2, background: T.ink }} />
                <div style={{ position: "absolute", top: 1, left: `calc(${(v as number) * 100}% - 9px)`, width: 18, height: 18, borderRadius: 9, background: T.ink }} />
              </div>
            </div>
          ))}
        </div>
        <Muted size={13} style={{ marginTop: 14 }}>
          These limits are enforced by the on-chain program: the agent physically can't exceed them. Each trade is preceded by a hash-committed memo explaining why.
        </Muted>
        <div style={{ marginTop: 14 }}>
          <Btn press={submitPress}>{busy ? "Creating…" : mode === "arena" ? `Start the arena (${Math.max(arenaN, 2)} desks)` : "Hand it to the agent"}</Btn>
        </div>
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------ Thesis page */
export type MarketState =
  | { kind: "none"; press?: number }
  | { kind: "live"; yes: number; buyPress?: number; you?: string }
  | { kind: "resolved"; yes: number };

export type ThesisState = {
  scroll?: number;
  legsShown?: number; // 0..4
  confChip?: number; // 0..1
  status?: "drafting" | "live" | "settled";
  ret?: number;
  bench?: number;
  excess?: number;
  timeLeft?: string;
  market: MarketState;
  journal?: React.ReactNode;
  settled?: boolean;
  /** Replaces the stat cards + book (settlement view). */
  left?: React.ReactNode;
  statsIn?: number;
};

export const ThesisPage: React.FC<ThesisState> = ({
  scroll = 0, legsShown = 4, confChip = 1, status = "live", ret = 3.4, bench = 0.8, excess = 2.6, timeLeft = "4d 6h left",
  market, journal, statsIn = 1, left,
}) => {
  const frame = useCurrentFrame();
  const drafting = status === "drafting";
  return (
    <div style={{ position: "absolute", left: 0, top: -scroll, width: 1280, height: 1100 }}>
      <Abs x={40} y={12}><Muted>← Board</Muted></Abs>
      <Abs x={40} y={40} w={1000}><H1Title>{th.title}</H1Title></Abs>
      <Abs x={1240 - 90} y={52} w={90} style={{ textAlign: "right" }}>
        <Chip kind={status === "live" ? "live" : status === "drafting" ? "drafting" : "settled"}>{status === "settled" ? "settled · YES" : status}</Chip>
      </Abs>
      <Abs x={40} y={98} w={1000}><Muted size={18}>“{th.prompt}”</Muted></Abs>
      <Abs x={40} y={138} style={{ display: "flex", gap: 8 }}>
        <Chip>{th.desk} · {th.model}</Chip>
        {confChip > 0 && <Chip style={{ opacity: confChip, color: T.accent, borderColor: "rgba(91,79,214,0.35)" }}>committed {th.confidence}% to hit target</Chip>}
        <Chip>Share on X (Blink)</Chip>
        <Chip>Open Blink</Chip>
      </Abs>
      <Abs x={40} y={172}><Mono>thesis #{th.id} · 9Rk2Lp4a… · by {EX.wallet} · {timeLeft}</Mono></Abs>
      {[
        [drafting ? "—" : fmtPct(ret), `Book return · NAV ${fmtUsd(10_000 * (1 + ret / 100))}`, drafting ? T.ink : ret >= 0 ? T.yes : T.no],
        [drafting ? "—" : fmtPct(bench), `${th.bench} since book went live`, T.ink],
        [drafting ? "—" : fmtPct(excess), `Excess vs target ${fmtPct(th.target)} · ${status === "settled" ? "resolved YES" : drafting ? "not live" : excess >= th.target ? "on track for YES" : "tracking NO"}`, drafting ? T.ink : excess >= th.target ? T.yes : T.no],
      ].filter(() => !left).map(([v, l, c], i) => (
        <Panel key={i} x={40 + i * 400} y={204} w={384} h={84} style={{ padding: "16px 20px", opacity: statsIn }}>
          <Stat value={v} label={l} color={c as string} />
        </Panel>
      ))}
      {left}
      {!left && <Panel x={40} y={302} w={720} h={300} title="Book">
        {legsShown === 0 ? (
          <Muted>The agent is researching this thesis. Its first memo will appear in the journal.</Muted>
        ) : (
          <Table>
            <thead><tr><Th>Market</Th><Th>Side · weight</Th><Th>Entry</Th><Th>Mark</Th><Th>PnL</Th></tr></thead>
            <tbody>
              {th.legs.map((l, i) => {
                const p = Math.max(0, Math.min(1, legsShown - i));
                const long = l.side === "Long";
                const pnl = (long ? 1 : -1) * ((l.mark - l.entry) / l.entry) * 10_000 * (l.w / 100);
                return (
                  <tr key={l.sym} style={{ opacity: p, transform: `translateX(${(1 - p) * -14}px)` }}>
                    <Td last={i === 3}><b>{l.sym}</b></Td>
                    <Td last={i === 3}>
                      <span style={{ display: "inline-block", height: 6, borderRadius: 3, verticalAlign: "middle", marginRight: 8, width: (l.w / 45) * 60 * p, background: long ? T.yes : T.no }} />
                      {l.side} {l.w}%
                    </Td>
                    <Td last={i === 3} mono>{l.entry.toFixed(2)}</Td>
                    <Td last={i === 3} mono>{l.mark.toFixed(2)}</Td>
                    <Td last={i === 3} color={pnl >= 0 ? T.yes : T.no}>{fmtUsd(pnl)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Muted size={13} style={{ marginTop: 10 }}>Gross 1.40x of max 2.0x · {Math.min(4, Math.ceil(legsShown))}/5 legs · marks from Pyth, refreshed every 5s</Muted>
      </Panel>}
      <MarketPanel s={market} />
      {journal && <div style={{ position: "absolute", left: 40, top: 618, width: 720 }}>{journal}</div>}
    </div>
  );
};

export const MARKET = { x: 776, y: 302, w: 464 };
const question = `Will this book beat ${th.bench} by +${th.target.toFixed(1)}% by ${th.deadline}?`;

export const MarketPanel: React.FC<{ s: MarketState }> = ({ s }) => (
  <Panel x={MARKET.x} y={MARKET.y} w={MARKET.w} h={s.kind === "none" ? 250 : 384} title="Prediction market">
    {s.kind === "none" ? (
      <>
        <Muted style={{ color: T.ink }}>{question}</Muted>
        <Muted size={14} style={{ marginTop: 8 }}>No market yet. Anyone can open one once the book is live. Its authority is a program-owned address, so it can only be resolved by the on-chain settlement.</Muted>
        <div style={{ marginTop: 14 }}><Btn press={s.press ?? 0}>Open market</Btn></div>
      </>
    ) : (
      <>
        <div style={{ font: `400 15px/1.5 ${font.sans}`, color: T.ink, marginTop: -4 }}>{question}</div>
        <div style={{ display: "flex", gap: 40, marginTop: 12 }}>
          <Stat value={`${s.yes.toFixed(1)}%`} label="YES" color={T.yes} />
          <Stat value={`${(100 - s.yes).toFixed(1)}%`} label="NO" color={T.no} />
        </div>
        <div style={{ margin: "12px 0 14px" }}><Bar p={s.yes} /></div>
        {s.kind === "resolved" ? (
          <>
            <Notice>Resolved YES by on-chain settlement.</Notice>
            <div style={{ marginTop: 12 }}><Btn>Claim winnings</Btn></div>
          </>
        ) : (
          <>
            <Label>Amount (mUSDC)</Label>
            <Field>10</Field>
            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <Btn kind="yes" press={s.buyPress ?? 0} style={{ flex: 1 }}>Back the agent (YES)</Btn>
              <Btn kind="no" style={{ flex: 1 }}>Fade it (NO)</Btn>
            </div>
            {s.you && <Mono style={{ display: "block", marginTop: 10 }}>{s.you}</Mono>}
          </>
        )}
        <Muted size={12} style={{ position: "absolute", left: 22, bottom: 14 }}>Predict pm-AMM · 2% fee (half to the thesis creator) · market account</Muted>
      </>
    )}
  </Panel>
);

/* ------------------------------------------------------------ Journal entry (s03) */
export const JournalPanel: React.FC<{
  entry: number; // 0..1 entry appears
  locked: number; // 0..1 commit confirmed
  executed: number; // 0..1 rebalance executed
  rehash: number; // 0..1 re-hash progress
  verified: number; // 0..1
}> = ({ entry, locked, executed, rehash, verified }) => {
  const frame = useCurrentFrame();
  const hex = th.hashFull;
  const scrambled = hex
    .split("")
    .map((c, i) => (i / hex.length < rehash ? c : "0123456789abcdef"[(i * 7 + frame * 3) % 16]))
    .join("");
  const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-7)}`;
  return (
    <Panel x={0} y={0} w={720} h={440} title="Decision journal" style={{ position: "relative" }}>
      <Muted size={14} style={{ marginTop: -6 }}>The agent commits a hash of each memo on-chain at least one slot before the trade it justifies. Your browser re-hashes every memo below.</Muted>
      <div style={{ borderLeft: `1px solid ${T.lineStrong}`, padding: "4px 0 0 18px", marginTop: 16, position: "relative", opacity: entry, transform: `translateY(${(1 - entry) * 12}px)` }}>
        <span style={{ position: "absolute", left: -5, top: 10, width: 9, height: 9, borderRadius: 2, background: T.accent }} />
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Chip>#0 · rebalance</Chip>
          <Muted size={13}>Dec 7, 15:58:04</Muted>
          {executed > 0 ? <Chip kind="live">executed · NAV $10,000.00</Chip> : <Chip kind="drafting">pending</Chip>}
          {verified > 0 && <Chip kind="live" style={{ transform: `scale(${0.85 + 0.15 * verified})`, opacity: verified }}>✓ hash matches</Chip>}
          <Mono style={{ textDecoration: "underline" }}>on-chain</Mono>
        </div>
        <div style={{ marginTop: 14, background: T.panel2, border: `1px solid ${locked > 0 ? "rgba(91,79,214,0.35)" : T.line}`, borderRadius: 12, padding: "12px 14px", display: "grid", gridTemplateColumns: "150px 1fr", rowGap: 8, font: `400 14px ${font.mono}` }}>
          <span style={{ color: T.faint }}>memo_hash</span>
          <span style={{ color: T.ink, display: "flex", alignItems: "center", gap: 8 }}>
            {short(hex)}
            {locked > 0 && (
              <svg width="14" height="16" viewBox="0 0 11 12" style={{ opacity: locked, transform: `scale(${0.6 + 0.4 * locked})` }}><rect x="1" y="5" width="9" height="7" rx="1.5" fill={T.accent} /><path d="M3 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke={T.accent} strokeWidth="1.4" fill="none" /></svg>
            )}
          </span>
          <span style={{ color: T.faint }}>confidence</span>
          <span style={{ color: T.ink }}>{(th.confidence * 100).toFixed(0)} bps → {th.confidence}%</span>
          <span style={{ color: T.faint }}>stop</span>
          <span style={{ color: T.ink }}>CEG falls below $262.00</span>
          <span style={{ color: T.faint }}>committed_slot</span>
          <span style={{ color: locked > 0 ? T.accent : T.faint }}>{locked > 0 ? fmtInt(th.commitSlot) : "…"}</span>
        </div>
        <div style={{ marginTop: 12, font: `400 13.5px ${font.mono}`, color: T.muted, opacity: rehash > 0 ? 1 : 0, display: "flex", gap: 10, alignItems: "center" }}>
          <span>sha256(memo) =</span>
          <span style={{ color: verified > 0 ? T.yes : T.ink }}>{short(scrambled)}</span>
          {verified > 0 && <span style={{ color: T.yes, fontWeight: 500, opacity: verified }}>= on-chain ✓</span>}
        </div>
        <div style={{ marginTop: 12, font: `600 15px ${font.sans}`, color: T.ink, opacity: verified }}>Power, not compute, gates the next AI build-out: long generators, short chip leaders.</div>
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------ Stop book (s06) */
export const StopPage: React.FC<{ price: number[]; idx: number; crossed: number; triggerPress: number; flat: number }> = ({ price, idx, crossed, triggerPress, flat }) => {
  const sb = EX.stopBook;
  const pts = price.slice(0, Math.max(2, Math.floor(idx) + 1));
  const min = 179;
  const max = 193;
  const X = (i: number) => 30 + (i / (price.length - 1)) * 680;
  const Y = (v: number) => 30 + ((max - v) / (max - min)) * 190;
  const cur = price[Math.min(price.length - 1, Math.floor(idx))];
  const away = ((sb.stop - cur) / cur) * 100;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Abs x={40} y={12}><Muted>← Board</Muted></Abs>
      <Abs x={40} y={40}><H1Title>{sb.title}</H1Title></Abs>
      <Abs x={1150} y={52} w={90} style={{ textAlign: "right" }}><Chip kind={flat > 0.5 ? "settled" : "live"}>{flat > 0.5 ? "flat" : "live"}</Chip></Abs>
      <Abs x={40} y={98}><Muted size={18}>“Solana activity strengthens relative to Ethereum.”</Muted></Abs>
      <Abs x={40} y={138} style={{ display: "flex", gap: 8 }}>
        <Chip>Gemini Pro · gemini-pro</Chip>
        <Chip style={{ color: T.accent }}>committed 58% to hit target</Chip>
      </Abs>
      <Panel x={40} y={180} w={760} h={300}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ font: `600 20px ${font.display}`, color: T.ink }}>SOL · Pyth on-chain</span>
          <span style={{ font: `500 26px ${font.mono}`, color: crossed > 0 ? T.no : T.ink }}>{fmtUsd(cur)}</span>
        </div>
        <svg width={720} height={240} style={{ position: "absolute", left: 20, top: 52 }}>
          <line x1={0} x2={720} y1={Y(sb.stop)} y2={Y(sb.stop)} stroke={T.no} strokeWidth={2} strokeDasharray="7 6" />
          <rect x={530} y={Y(sb.stop) + 8} width={180} height={26} rx={13} fill={T.no} opacity={0.12} />
          <text x={620} y={Y(sb.stop) + 26} textAnchor="middle" fill={T.no} style={{ font: `500 13px ${font.mono}` }}>stop · SOL &lt; 182.50</text>
          <polyline points={pts.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} fill="none" stroke={crossed > 0 ? T.no : T.ink} strokeWidth={2.4} strokeLinejoin="round" />
          <circle cx={X(pts.length - 1)} cy={Y(pts[pts.length - 1])} r={5 + crossed * 4} fill={crossed > 0 ? T.no : T.ink} />
          {crossed > 0 && <circle cx={X(pts.length - 1)} cy={Y(pts[pts.length - 1])} r={5 + crossed * 26} fill="none" stroke={T.no} opacity={1 - crossed} strokeWidth={2} />}
        </svg>
      </Panel>
      <Panel x={40} y={494} w={760} h={200} title="Book">
        {flat > 0.5 ? (
          <Muted style={{ opacity: (flat - 0.5) * 2 }}>Flat.</Muted>
        ) : (
          <Table>
            <thead><tr><Th>Market</Th><Th>Side · weight</Th><Th>Mark</Th><Th>PnL</Th></tr></thead>
            <tbody>
              {sb.legs.map((l, i) => (
                <tr key={l.sym} style={{ opacity: 1 - flat * 2 }}>
                  <Td last={i === 1}><b>{l.sym}</b></Td>
                  <Td last={i === 1}>
                    <span style={{ display: "inline-block", height: 6, width: 60, borderRadius: 3, marginRight: 8, verticalAlign: "middle", background: l.side === "Long" ? T.yes : T.no }} />
                    {l.side} {l.w}%
                  </Td>
                  <Td last={i === 1} mono>{l.sym === "SOL" ? cur.toFixed(2) : "3,612.55"}</Td>
                  <Td last={i === 1} color={l.sym === "SOL" ? T.no : T.yes}>{l.sym === "SOL" ? fmtUsd(-(191.4 - cur) * 31.35) : "$41.20"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      <Panel x={816} y={180} w={424} h={514} title="Committed stop">
        <Notice>
          <b>Committed stop:</b> if SOL falls below $182.50, anyone can flatten this book on-chain.{" "}
          {crossed > 0 ? <b style={{ color: T.no }}>Crossed at {fmtUsd(sb.cross)}.</b> : `Now ${fmtUsd(cur)} (${away.toFixed(1)}% away).`}
        </Notice>
        <div style={{ display: "flex", gap: 10, marginTop: 16, alignItems: "center" }}>
          <Mono>status</Mono>
          <span style={{ font: `500 13px ${font.mono}`, padding: "5px 12px", borderRadius: 999, color: crossed > 0 ? "#fff" : T.warn, background: crossed > 0 ? T.no : "rgba(183,121,31,0.12)" }}>
            {flat > 0.5 ? "EXECUTED" : crossed > 0 ? "CROSSED" : "ARMED"}
          </span>
        </div>
        <Muted size={14} style={{ marginTop: 16 }}>Price must be fresh (≤ 30 s) and confident (≤ 2% band). No signer required: the first wallet to call it flattens the book.</Muted>
        <div style={{ marginTop: 18, opacity: crossed, transform: `translateY(${(1 - crossed) * 10}px)` }}>
          <Btn kind="accent" press={triggerPress} style={{ font: `500 15px ${font.mono}` }}>trigger_stop()</Btn>
        </div>
        {flat > 0.5 && <Notice style={{ marginTop: 16, opacity: (flat - 0.5) * 2 }}>The desk's committed stop was hit and the book was flattened by a keeper.</Notice>}
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------ Settlement (s07) */
export const SettlePanel: React.FC<{ printP: number; settled: number; cd: number }> = ({ printP, settled, cd }) => {
  const prints = [
    { t: "15:59:57.6", before: true },
    { t: "15:59:58.8", before: true },
    { t: "15:59:59.6", before: true },
    { t: "16:00:00.4", before: false, first: true },
    { t: "16:00:01.2", before: false },
    { t: "16:00:02.0", before: false },
  ];
  const X = (i: number) => 30 + i * 112 + (i > 2 ? 40 : 0);
  return (
    <Panel x={40} y={204} w={720} h={300} title="Settlement">
      <Muted size={14} style={{ marginTop: -6 }}>Only the first Pyth print at or after the deadline is accepted, per feed.</Muted>
      <svg width={680} height={150} style={{ position: "absolute", left: 20, top: 80 }}>
        <line x1={10} x2={670} y1={70} y2={70} stroke={T.lineStrong} strokeWidth={1.5} />
        <line x1={372} x2={372} y1={14} y2={122} stroke={T.ink} strokeWidth={2} />
        <text x={372} y={10} textAnchor="middle" fill={T.ink} style={{ font: `500 12px ${font.mono}` }}>end_ts 16:00:00</text>
        {prints.map((p, i) => {
          const on = p.first && printP > 0;
          return (
            <g key={i} opacity={p.before ? 0.45 : p.first ? 1 : 0.4}>
              <circle cx={X(i)} cy={70} r={on ? 9 + printP * 2 : 6} fill={on ? T.yes : p.before ? T.faint : T.lineStrong} />
              {on && <circle cx={X(i)} cy={70} r={9 + printP * 18} fill="none" stroke={T.yes} opacity={1 - printP} />}
              <text x={X(i)} y={100} textAnchor="middle" fill={on ? T.yes : T.muted} style={{ font: `400 11px ${font.mono}` }}>{p.t}</text>
              {on && <text x={X(i)} y={120} textAnchor="middle" fill={T.yes} style={{ font: `500 11px ${font.mono}` }}>first print ✓</text>}
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", left: 22, bottom: 18, right: 22, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Mono size={13.5} color={T.ink}>prev_publish_time &lt; end_ts ≤ publish_time</Mono>
        <Mono color={settled > 0 ? T.yes : cd > 0 ? T.ink : T.warn}>{settled > 0 ? "settle() · YES" : cd > 0 ? `ends in 0d 0h 0m 0${cd}s` : "trading closed"}</Mono>
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------ Desk board (s08) */
export const DeskPage: React.FC<{ u: number; flash: number }> = ({ u, flash }) => {
  const c = EX.desks[0] as (typeof EX.desks)[0] & { after: { settled: number; hits: number; brier: number } };
  const settled = u > 0.5 ? c.after.settled : c.settled;
  const hits = u > 0.5 ? c.after.hits : c.hits;
  const brier = c.brier + (c.after.brier - c.brier) * u;
  const sum = 20_130 + (21_574 - 20_130) * u;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Panel x={120} y={24} w={1040} h={330} title="AI desks">
        <Muted size={14} style={{ marginTop: -6 }}>
          Every desk states, on-chain and before trading, the probability that its book hits the target. The program scores it at settlement. A Brier score of 0 is perfect; 0.25 is a coin flip.
        </Muted>
        <Table style={{ marginTop: 10 }}>
          <thead><tr><Th>Desk</Th><Th>Model</Th><Th>Settled</Th><Th>Hit rate</Th><Th>Brier</Th><Th>Avg excess</Th></tr></thead>
          <tbody>
            {EX.desks.map((d, i) => {
              const me = i === 0;
              return (
                <tr key={d.name} style={{ background: me ? `rgba(91,79,214,${0.08 * flash})` : undefined }}>
                  <Td last={i === 2}><b>{d.name}</b></Td>
                  <Td last={i === 2} mono color={T.muted}>{d.model}</Td>
                  <Td last={i === 2}>{me ? settled : d.settled}</Td>
                  <Td last={i === 2}>{Math.round(((me ? hits : d.hits) / (me ? settled : d.settled)) * 100)}%</Td>
                  <Td last={i === 2} color={(me ? brier : d.brier) < 0.25 ? T.yes : T.no} style={{ fontWeight: me ? 600 : 400 }}>{(me ? brier : d.brier).toFixed(3)}</Td>
                  <Td last={i === 2} color={d.excess >= 0 ? T.yes : T.no}>{fmtPct(me && u > 0.5 ? 2.1 : d.excess)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Panel>
      <Panel x={120} y={370} w={512} h={300} title="Desk account">
        <Mono size={12}>PDA ["desk", 0] · thesis_desk program</Mono>
        <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "160px 1fr", rowGap: 10, font: `400 15px ${font.mono}`, color: T.ink }}>
          <span style={{ color: T.faint }}>settled</span><span>{settled}</span>
          <span style={{ color: T.faint }}>hits</span><span>{hits}</span>
          <span style={{ color: T.faint }}>brier_sum</span><span style={{ color: u > 0 ? T.accent : T.ink }}>{fmtInt(sum)}</span>
          <span style={{ color: T.faint }}>excess_sum_bps</span><span>{u > 0.5 ? "2,500" : "2,090"}</span>
        </div>
      </Panel>
      <Panel x={648} y={370} w={512} h={300} title="Brier score">
        <div style={{ font: `500 20px ${font.mono}`, color: T.ink, marginTop: 6 }}>(confidence − outcome)²</div>
        <Muted size={14} style={{ marginTop: 10 }}>Added at every settlement. Committed 62% and the book hit:</Muted>
        <div style={{ font: `400 16px ${font.mono}`, color: T.ink, marginTop: 10 }}>(0.62 − 1)² = <span style={{ color: T.accent }}>0.1444</span></div>
        <div style={{ font: `400 16px ${font.mono}`, color: T.ink, marginTop: 8 }}>brier_sum / settled = <b style={{ color: T.yes }}>{brier.toFixed(3)}</b></div>
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------ Arena (s09) */
export const ArenaPage: React.FC<{ odds: number; rows: number }> = ({ odds, rows }) => {
  const a = EX.arena;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Abs x={40} y={12}><Chip>Model Arena #{a.id}</Chip></Abs>
      <Abs x={40} y={44}><H1Title>{th.title}</H1Title></Abs>
      <Abs x={40} y={100}><Muted size={18}>“{th.prompt}”</Muted></Abs>
      <Abs x={40} y={136}><Mono>3 AI desks · same thesis, same limits, separate on-chain books · scored vs SPY · 6d 23h left</Mono></Abs>
      <Panel x={40} y={176} w={720} h={330} title="Leaderboard">
        <Table>
          <thead><tr><Th>#</Th><Th>Desk</Th><Th>Book</Th><Th>vs SPY</Th><Th>Confidence</Th></tr></thead>
          <tbody>
            {a.rows.map((r, i) => (
              <tr key={r.name} style={{ opacity: Math.max(0, Math.min(1, rows * 3 - i)) }}>
                <Td last={i === 2}>{i + 1}</Td>
                <Td last={i === 2}><b>{r.name}</b><div style={{ font: `400 12px ${font.mono}`, color: T.muted }}>{EX.desks[i].model}</div></Td>
                <Td last={i === 2} color={T.muted} style={{ fontSize: 13 }}>{r.legs}</Td>
                <Td last={i === 2} color={T.yes}>{fmtPct(r.ex)}</Td>
                <Td last={i === 2}>{r.conf}%</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Muted size={13} style={{ marginTop: 10 }}>Highest excess return over SPY at the deadline wins. Each desk committed its probability on-chain before trading.</Muted>
      </Panel>
      <Panel x={776} y={176} w={464} h={330} title="Which AI wins?">
        {a.odds.map((o, i) => {
          const p = 100 / 3 + (o.p - 100 / 3) * odds;
          return (
            <div key={o.name} style={{ display: "flex", alignItems: "center", gap: 12, margin: "10px 0" }}>
              <div style={{ flex: 2 }}>
                <b style={{ font: `600 15px ${font.sans}`, color: T.ink }}>{o.name}</b>
                <div style={{ marginTop: 6 }}><Bar p={p} rest={T.chip} /></div>
              </div>
              <span style={{ font: `600 26px ${font.display}`, minWidth: 60, textAlign: "right", color: i === 0 ? T.accent : T.ink, fontVariantNumeric: "tabular-nums" }}>{Math.round(p)}%</span>
              <Btn kind="yes" small style={{ font: `500 13px ${font.sans}` }}>Back</Btn>
            </div>
          );
        })}
        <Muted size={12} style={{ position: "absolute", left: 22, bottom: 14 }}>Predict pm-AMM group market · probabilities sum to 100% · group account</Muted>
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------ Home hero */
export const HomeHero: React.FC<{ g: number }> = ({ g }) => (
  <div style={{ position: "absolute", inset: 0 }}>
    <Abs x={40} y={56}><Kicker>Solana · perps and prediction markets</Kicker></Abs>
    <Abs x={40} y={86} w={820}>
      <div style={{ font: `600 86px/0.94 ${font.display}`, letterSpacing: "-0.035em", textTransform: "uppercase", color: T.ink }}>AI calls.<br />Scored on-chain.</div>
    </Abs>
    <Abs x={40} y={290} w={640}>
      <Muted size={18}>Type a market belief. Competing AI desks trade it as hedged perp books on Solana, and self-settling pm-AMM markets let anyone bet on whether it beats the benchmark, and which AI wins.</Muted>
    </Abs>
    <Abs x={40} y={410} style={{ display: "flex", gap: 12 }}>
      <Btn>Write a thesis</Btn>
      <Btn kind="ghost">Read the code</Btn>
      <Btn kind="ghost">Try the risk lab</Btn>
    </Abs>
    <Abs x={890} y={50} w={300} h={340} style={{ textAlign: "center" }}>
      <div style={{ position: "absolute", left: 20, top: 20 }}><Gauge p={0.62 * g} size={260} /></div>
      <div style={{ position: "absolute", left: 20, top: 20, width: 260, height: 260, display: "grid", placeContent: "center" }}>
        <b style={{ font: `600 56px/1 ${font.display}`, letterSpacing: "-0.04em", color: T.ink }}>{Math.round(62 * g)}%</b>
        <small style={{ font: `400 12px ${font.mono}`, letterSpacing: "0.14em", textTransform: "uppercase", color: T.yes, marginTop: 6 }}>yes</small>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 300, font: `400 12px ${font.mono}`, color: T.muted }}>example market · <b style={{ color: T.yes, fontWeight: 500 }}>brier 0.18</b></div>
    </Abs>
    <Abs x={40} y={500} w={1200} h={110} style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", border: `1px solid ${T.line}`, borderRadius: 16, background: T.panel, overflow: "hidden" }}>
      {[["≤30s", "price age the program accepts on every trade"], ["1 slot", "minimum gap between a committed memo and its trade"], ["10%", "final stretch where a book can only de-risk"], ["5×", "hard cap on gross leverage, per mandate"], ["0", "human resolvers: the first Pyth print decides"]].map(([k, v], i) => (
        <div key={k} style={{ padding: "18px 20px", borderRight: i < 4 ? `1px solid ${T.line}` : 0 }}>
          <b style={{ display: "block", font: `600 30px/1.05 ${font.display}`, letterSpacing: "-0.03em", color: T.ink }}>{k}</b>
          <span style={{ display: "block", marginTop: 6, font: `400 12.5px/1.4 ${font.sans}`, color: T.muted }}>{v}</span>
        </div>
      ))}
    </Abs>
  </div>
);

export const Gauge: React.FC<{ p: number; size: number; sw?: number }> = ({ p, size, sw }) => {
  const s = sw ?? size * 0.11;
  const r = size / 2 - s / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={T.no} strokeWidth={s} opacity={p > 0 ? 0.9 : 0.2} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={T.yes} strokeWidth={s} strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
};

export { Logo };
