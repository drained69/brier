import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import data from "../generated/data.json";
import { display, mono, sans } from "../fonts";
import { tokens, type Tokens } from "../theme";
import type { SceneId, TimedScene } from "../timeline";
import type { SnippetId } from "../snippets.spec";
import { CodePanel, panelHeight, snippet, type Callout, type Focus } from "../components/CodePanel";
import { Caption, Card, ExampleTag, Label, Logo, Mark, Pill, clamp, ease, lerp, window_ } from "../components/core";

// ------------------------------------------------------------------ layout helpers
const R = { x: 64, y: 230, w: 1792, h: 700 }; // visuals area once the caption has compacted

/** Line number of the first snippet line containing `token`. */
const ln = (id: SnippetId, token: string, nth = 0) => {
  const ls = snippet(id).lines.filter((l): l is { n: number; text: string } => "n" in l && l.text.includes(token));
  if (!ls[nth]) throw new Error(`token ${token} not in ${id}`);
  return ls[nth].n;
};
const co = (id: SnippetId, token: string, at: number, label: string, o: Partial<Callout> = {}): Callout => ({ at, line: ln(id, token), token, label, ...o });

const naturalW = (id: SnippetId, fs = 31) => Math.ceil((snippet(id).maxLen + 4) * 0.61 * fs + 34 * 2 + 22 + 8);
/** Largest font (<= 31px) at which the snippet fits `w` without clipping. */
const fitFs = (id: SnippetId, w: number) => Math.min(31, (w - 34 * 2 - 22 - 8) / ((snippet(id).maxLen + 4) * 0.61));

/** A code panel placed in a box: natural width (capped), centred in the box. */
const Code: React.FC<{
  id: SnippetId; t: Tokens; appear: number; exit?: number; box?: { x: number; y: number; w: number; h: number };
  callouts?: Callout[]; focus?: Focus[]; reveal?: "type" | "fade"; align?: "center" | "left"; extra?: number;
}> = ({ id, t, appear, exit, box = R, callouts, focus, reveal, align = "center", extra: extraIn = 0 }) => {
  // Widen the panel (within its box) so every callout label fits beside the end of its own line,
  // never on top of code. Mirrors CodePanel's side-placement test.
  const sn = snippet(id);
  const cw = 0.6 * Math.min(31, fitFs(id, naturalW(id)));
  const need = Math.max(0, ...(callouts ?? []).map((c) => {
    const row = sn.lines.find((l): l is { n: number; text: string } => "n" in l && l.n === c.line)!;
    return 26 + c.label.length * 12.5 + 52 + 8 - (sn.maxLen - row.text.length) * cw;
  }));
  const want = Math.max(extraIn, Math.ceil(need));
  // ...but never shrink the code below 22px to make room: then keep the scene's own width.
  const extra = fitFs(id, Math.min(box.w, naturalW(id) + want) - want) >= 22 ? want : extraIn;
  const w = Math.min(box.w, naturalW(id) + extra);
  const x = align === "center" ? box.x + (box.w - w) / 2 : box.x;
  const fs = fitFs(id, w - extra);
  return <CodePanel id={id} t={t} x={x} y={box.y} w={w} h={box.h} appear={appear} exit={exit} callouts={callouts} focus={focus} reveal={reveal} maxFs={fs} minFs={Math.min(fs, 28)} />;
};

const Fade: React.FC<{ a: number; b?: number; children: React.ReactNode; style?: React.CSSProperties; rise?: number }> = ({ a, b, children, style, rise = 18 }) => {
  const f = useCurrentFrame();
  const v = window_(f, a, b, 12);
  if (v <= 0) return null;
  return <div style={{ position: "absolute", opacity: v, transform: `translateY(${(1 - ease(f, a, 14)) * rise}px)`, ...style }}>{children}</div>;
};

const ErrorPill: React.FC<{ t: Tokens; name: keyof typeof data.errors; style?: React.CSSProperties }> = ({ t, name, style }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "14px 26px", borderRadius: 14, background: t.panel, border: `2px solid ${t.no}`,
    fontFamily: mono, fontSize: 30, color: t.no, boxShadow: "0 14px 40px rgba(0,0,0,0.25)", ...style }}>
    <Mark ok={false} t={t} size={36} />
    <span>Error {data.errors[name].code}: {name}</span>
  </div>
);
const OkPill: React.FC<{ t: Tokens; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, children, style }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "14px 26px", borderRadius: 14, background: t.panel, border: `2px solid ${t.yes}`,
    fontFamily: mono, fontSize: 30, color: t.yes, boxShadow: "0 14px 40px rgba(0,0,0,0.25)", ...style }}>
    <Mark ok t={t} size={36} />
    <span>{children}</span>
  </div>
);

const Node: React.FC<{ t: Tokens; title: string; sub: string; glow?: number; w?: number; tag?: string }> = ({ t, title, sub, glow = 0, w = 316, tag }) => (
  <Card t={t} glow={glow} style={{ width: w, padding: "26px 26px 24px" }}>
    {tag && <Label t={t} size={17} style={{ marginBottom: 12, color: t.accent }}>{tag}</Label>}
    <div style={{ fontFamily: display, fontWeight: 700, fontSize: 34, color: t.ink, letterSpacing: "-0.01em" }}>{title}</div>
    <div style={{ marginTop: 12, fontFamily: mono, fontSize: 21, lineHeight: 1.45, color: t.muted }}>{sub}</div>
  </Card>
);

/** Shared scene frame: compacting caption + visuals. */
const useScene = (sc: TimedScene) => {
  const t = tokens(sc.mode);
  const b = sc.beats;
  const compact = b[0] + 34;
  /** A beat authored `n` frames into cue `k`, scaled to that cue's real voice length. */
  const at = (k: number, n: number) => b[k] + Math.round(n * sc.stretch[k]);
  return { t, b, at, compact, show: compact + 8 };
};
const Head: React.FC<{ sc: TimedScene; t: Tokens; compact?: number }> = ({ sc, t, compact }) => (
  <Caption t={t} step={sc.step} headline={sc.headline} support={sc.support} compactAt={compact} />
);

// ================================================================== scenes

const Intro: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, at } = useScene(sc);
  const steps = ["create_thesis", "commit_decision", "rebalance", "Pyth", "settle", "resolve_market"];
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 120, top: 150, opacity: ease(f, 0, 14) }}>
        <Logo size={120} ink={t.ink} yes={t.yes} no={t.no} p={interpolate(f, [0, sc.dur], [0.5, 0.64], clamp)} />
      </div>
      <div style={{ position: "absolute", left: 0, top: 70 }}>
        <Caption t={t} step={null} headline={sc.headline} support={sc.support} size={150} />
      </div>
      <div style={{ position: "absolute", left: 120, top: 740, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", width: 1700 }}>
        {steps.map((s, i) => {
          const a = ease(f, b[1] + i * 7, 12);
          return (
            <React.Fragment key={s}>
              <span style={{ opacity: a, transform: `translateY(${(1 - a) * 14}px)` }}><Pill t={t} tone={i === 1 ? "accent" : "plain"} size={26}>{s}</Pill></span>
              {i < steps.length - 1 && <span style={{ opacity: a, fontFamily: mono, fontSize: 30, color: t.faint }}>→</span>}
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Arch: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const nodes = [
    { at: show, title: "Creator", sub: "create_thesis\nmandate + deadline", tag: "01" },
    { at: b[1], title: "AI desk", sub: "commit_decision\nthen rebalance", tag: "02" },
    { at: b[2], title: "Pyth", sub: "PriceUpdateV2\nmarks the book", tag: "03" },
    { at: at(2, 40), title: "Anyone", sub: "launch_market\ntrigger_stop · settle", tag: "04" },
    { at: b[3], title: "pm-AMM", sub: "resolve_market by CPI\ndesk scored", tag: "05" },
  ];
  const count = Math.round(interpolate(f, [at(3, 50), at(3, 80)], [0, data.program.instructions], clamp));
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <div style={{ position: "absolute", left: R.x, top: 330, width: R.w, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {nodes.map((n, i) => {
          const a = ease(f, n.at, 14);
          const lit = i === nodes.filter((x) => x.at <= f).length - 1 ? 1 : 0;
          return (
            <React.Fragment key={n.title}>
              <div style={{ opacity: a, transform: `translateY(${(1 - a) * 22}px)`, whiteSpace: "pre-line" }}>
                <Node t={t} title={n.title} sub={n.sub} tag={n.tag} glow={lit * a} w={300} />
              </div>
              {i < nodes.length - 1 && (
                <div style={{ width: 46, height: 3, background: t.accent, opacity: ease(f, nodes[i + 1].at, 12), transformOrigin: "0 50%", transform: `scaleX(${ease(f, nodes[i + 1].at, 12)})` }} />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <Fade a={at(3, 46)} style={{ left: R.x, top: 640, width: R.w, display: "flex", justifyContent: "center", gap: 28, alignItems: "baseline" }}>
        <span style={{ fontFamily: display, fontWeight: 700, fontSize: 150, color: t.accent, lineHeight: 1 }}>{count}</span>
        <span style={{ fontFamily: display, fontWeight: 500, fontSize: 52, color: t.ink }}>instructions · one Anchor program</span>
      </Fade>
    </AbsoluteFill>
  );
};

const Mandate: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const { t, b, compact, show, at } = useScene(sc);
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Code id="thesisParams" t={t} appear={show} exit={b[2] - 6} reveal="type"
        callouts={[co("thesisParams", "max_leverage_bps", at(1, 4), "≤ 5x gross"), co("thesisParams", "max_legs", at(1, 30), "max legs", { below: true }),
          co("thesisParams", "max_turnover_bps", at(1, 56), "turnover cap"), co("thesisParams", "min_rebalance_interval", at(1, 82), "rebalance interval", { below: true })]} />
      <Code id="mandateChecks" t={t} appear={b[2]} exit={b[3] - 4} box={{ ...R, y: R.y - 6 }}
        callouts={[co("mandateChecks", "LeverageExceeded", at(2, 30), "every rebalance", { nth: 0 })]} />
      <Code id="leverageTest" t={t} appear={b[3]} box={{ ...R, h: 300 }} />
      <Fade a={at(3, 54)} style={{ left: 0, width: 1920, top: 640, display: "flex", justifyContent: "center" }}>
        <ErrorPill t={t} name="LeverageExceeded" />
      </Fade>
    </AbsoluteFill>
  );
};

const Commit: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const L = { x: R.x, y: R.y, w: 820, h: R.h };
  const RT = { x: 940, y: R.y, w: 916, h: R.h };
  const rows = [
    { at: at(2, 10), slot: "slot 530,612,407", what: "commit_decision", ok: true, note: "memo hash · confidence · stop" },
    { at: at(2, 40), slot: "slot 530,612,407", what: "rebalance", ok: false, note: "CommitTooRecent" },
    { at: at(2, 96), slot: "slot 530,612,408", what: "rebalance", ok: true, note: "accepted" },
  ];
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Code id="commitSig" t={t} appear={show} exit={b[3] - 4} box={L} reveal="type"
        callouts={[co("commitSig", "memo_hash", show + 30, "sha256(memo)"), co("commitSig", "confidence_bps", show + 52, "confidence", { below: true }),
          co("commitSig", "committed_slot = clock.slot", at(1, 10), "slot recorded", { tone: "yes" })]} />
      <Code id="commitCheck" t={t} appear={b[2]} exit={b[3] - 4} box={{ ...RT, h: 230 }} focus={[{ at: at(2, 20), lines: [ln("commitCheck", "clock.slot > e.committed_slot")] }]} />
      <div style={{ position: "absolute", left: RT.x, top: 520, width: RT.w }}>
        {rows.map((r) => {
          const v = window_(f, r.at, b[3] - 4, 12);
          if (v <= 0) return null;
          return (
            <div key={r.at} style={{ opacity: v, display: "flex", alignItems: "center", gap: 20, padding: "16px 22px", marginBottom: 14, borderRadius: 14, background: t.panel, border: `1px solid ${r.ok ? t.line : t.no}` }}>
              <Mark ok={r.ok} t={t} size={34} />
              <span style={{ fontFamily: mono, fontSize: 24, color: t.muted, width: 270 }}>{r.slot}</span>
              <span style={{ fontFamily: mono, fontSize: 26, color: t.ink, width: 250 }}>{r.what}</span>
              <span style={{ fontFamily: mono, fontSize: 24, color: r.ok ? t.yes : t.no }}>{r.note}</span>
            </div>
          );
        })}
        <Fade a={at(2, 10)} b={b[3] - 4} style={{ right: 0, top: -44 }}><ExampleTag t={t} /></Fade>
      </div>
      <Code id="journalVerify" t={t} appear={b[3]} box={{ ...R, h: 260 }} callouts={[co("journalVerify", "toHex(createHash(text)) === toHex(e.memoHash)", at(3, 24), "re-hashed in your browser", { below: true })]} />
      <Fade a={at(3, 60)} style={{ left: 0, width: 1920, top: 620, display: "flex", justifyContent: "center", gap: 30 }}>
        <OkPill t={t}>memo #4 · ✓ hash matches</OkPill>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "14px 26px", borderRadius: 14, background: t.panel, border: `2px solid ${t.no}`, fontFamily: mono, fontSize: 30, color: t.no }}>
          <Mark ok={false} t={t} size={36} /> edited memo · mismatch
        </div>
      </Fade>
    </AbsoluteFill>
  );
};

const Stop: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  // price path falling through the stop
  const W = 860, H = 420, stopY = 250;
  const pts = Array.from({ length: 60 }, (_, i) => {
    const x = (i / 59) * W;
    const y = 120 + i * 2.6 + Math.sin(i * 0.7) * 22 + (i > 40 ? (i - 40) * 4.2 : 0);
    return [x, y] as const;
  });
  const prog = interpolate(f, [show, at(1, 70)], [0, 1], clamp);
  const n = Math.max(2, Math.round(prog * pts.length));
  const d = pts.slice(0, n).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const crossed = pts.slice(0, n).some(([, y]) => y > stopY);
  const flat = ease(f, at(1, 80), 14);
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Fade a={show} style={{ left: R.x, top: R.y + 10 }}>
        <Card t={t} style={{ width: W + 80, padding: 40 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <Label t={t}>SOL · Pyth</Label>
            <ExampleTag t={t} />
          </div>
          <svg width={W} height={H} style={{ overflow: "visible" }}>
            <line x1={0} x2={W} y1={stopY} y2={stopY} stroke={t.no} strokeWidth={2.5} strokeDasharray="10 8" />
            <text x={0} y={stopY + 36} textAnchor="start" fill={t.no} style={{ fontFamily: mono, fontSize: 24 }}>stop: I'm wrong if SOL &lt; 57.50</text>
            <path d={d} fill="none" stroke={crossed ? t.no : t.ink} strokeWidth={4} strokeLinejoin="round" />
          </svg>
          <div style={{ marginTop: 10, opacity: flat, display: "flex", gap: 16 }}>
            <Pill t={t} tone="no" size={24}>stop crossed · anyone can flatten this book</Pill>
          </div>
        </Card>
      </Fade>
      <Code id="triggerStopAccounts" t={t} appear={b[1]} box={{ x: 1010, y: R.y, w: 846, h: 330 }} align="left"
        callouts={[co("triggerStopAccounts", "pub struct TriggerStop", at(1, 26), "no Signer field", { below: true, tone: "accent" })]} />
      <Fade a={at(1, 50)} style={{ left: 1010, top: 600, width: 846 }}>
        <Card t={t} style={{ padding: 30 }}>
          <div style={{ fontFamily: mono, fontSize: 24, color: t.muted }}>any wallet</div>
          <div style={{ fontFamily: mono, fontSize: 34, color: t.ink, marginTop: 8 }}>trigger_stop(thesis, [pyth])</div>
          <div style={{ marginTop: 16, opacity: flat }}><OkPill t={t} style={{ boxShadow: "none" }}>book flattened at oracle marks</OkPill></div>
        </Card>
      </Fade>
      <Fade a={b[2]} style={{ left: 0, width: 1920, top: 900, textAlign: "center" }}>
        <span />
      </Fade>
    </AbsoluteFill>
  );
};

const Settle: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  // print timeline around end_ts
  const W = 1700, x0 = 110;
  const prints = [-46, -27, -8, 11, 30, 49];
  const endX = x0 + W / 2;
  const px = (dt: number) => endX + dt * 14;
  const tl = window_(f, show, b[3] - 4, 12);
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      {tl > 0 && (
        <div style={{ position: "absolute", left: 0, top: 250, width: 1920, height: 300, opacity: tl }}>
          <svg width={1920} height={300}>
            <line x1={x0} x2={x0 + W} y1={150} y2={150} stroke={t.lineStrong} strokeWidth={2} />
            <line x1={endX} x2={endX} y1={50} y2={250} stroke={t.accent} strokeWidth={3} />
            <text x={endX} y={36} textAnchor="middle" fill={t.accent} style={{ fontFamily: mono, fontSize: 26 }}>end_ts</text>
            {prints.map((dt, i) => {
              const first = dt === 11;
              const a = ease(f, show + i * 6, 10);
              const bad = f > b[2] + (dt < 0 ? 30 : 72) && !first;
              const c = first && f > at(1, 40) ? t.yes : bad ? t.no : t.muted;
              return (
                <g key={dt} opacity={a}>
                  <circle cx={px(dt)} cy={150} r={first && f > at(1, 40) ? 17 : 12} fill={c} />
                  <text x={px(dt)} y={205} textAnchor="middle" fill={c} style={{ fontFamily: mono, fontSize: 21 }}>
                    {first && f > at(1, 40) ? "first print ✓" : bad ? "✕" : `${dt > 0 ? "+" : ""}${dt}s`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <Code id="settleWindow" t={t} appear={b[1]} exit={b[3] - 4} box={{ ...R, y: 560, h: 340 }}
        callouts={[co("settleWindow", "p.prev_publish_time < end_ts", at(1, 30), "previous print before end_ts", { below: true })]} />
      <Code id="recordClose" t={t} appear={b[3]} exit={b[4] - 4}
        callouts={[co("recordClose", "CLOSE_LATE_WINDOW", at(3, 70), "late prints: admin only", { tone: "warn" }), co("recordClose", "p.publish_time < c.publish_time[i]", at(3, 40), "earliest print wins", { below: true, tone: "yes" })]} />
      <Code id="settleCpi" t={t} appear={b[4]} exit={at(4, 96)} extra={380}
        callouts={[co("settleCpi", "pm_amm::resolve_market", at(4, 30), "resolves YES / NO by CPI")]} />
      <Code id="settleScore" t={t} appear={at(4, 100)} extra={560}
        callouts={[co("settleScore", "d.hits", at(4, 120), "hit rate"), co("settleScore", "d.brier_sum", at(4, 140), "Brier score: (confidence − outcome)²", { tone: "yes" })]} />
    </AbsoluteFill>
  );
};

const PmAmm: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const ixs = ["initialize_market", "resolve_market", "initialize_group_market", "attach_leg_to_group", "resolve_group", "cancel_group_market"];
  const grid = window_(f, show, b[2] - 4, 12);
  // liquidity chart: L*sqrt(T-t)
  const W = 760, H = 330;
  const curve = Array.from({ length: 50 }, (_, i) => `${i ? "L" : "M"}${((i / 49) * W).toFixed(1)},${(H - Math.sqrt(1 - i / 49) * (H - 20)).toFixed(1)}`).join(" ");
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      {grid > 0 && (
        <div style={{ position: "absolute", left: R.x, top: 290, width: R.w, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 26, opacity: grid }}>
          {ixs.map((x, i) => {
            const a = ease(f, (i < 2 ? b[1] : at(1, 26)) + i * 24, 12);
            return (
              <Card key={x} t={t} glow={0} style={{ padding: "30px 30px", opacity: 0.25 + 0.75 * a }}>
                <Label t={t} size={17} style={{ color: i < 2 ? t.accent : t.yes }}>{i < 2 ? "per thesis" : "per arena"}</Label>
                <div style={{ fontFamily: mono, fontSize: 32, color: t.ink, marginTop: 10 }}>{x}</div>
              </Card>
            );
          })}
        </div>
      )}
      <Code id="pdaSeeds" t={t} appear={b[2]} exit={b[3] - 4} box={{ ...R, h: 300 }} />
      <Fade a={at(2, 40)} b={b[3] - 4} style={{ left: 0, width: 1920, top: 620, display: "flex", justifyContent: "center" }}>
        <OkPill t={t}>market authority = program PDA · only the program can resolve</OkPill>
      </Fade>
      <Code id="discriminators" t={t} appear={b[3]} exit={b[4] - 4} />
      <Fade a={b[4]} b={b[5] - 4} style={{ left: R.x, top: R.y + 20 }}>
        <Card t={t} style={{ padding: 40, width: 1792 }}>
          <div style={{ display: "flex", gap: 60, alignItems: "center" }}>
            <div>
              <Label t={t}>pm-AMM liquidity · L·√(T − t)</Label>
              <svg width={W} height={H + 30} style={{ marginTop: 20, overflow: "visible" }}>
                <line x1={0} x2={W} y1={H} y2={H} stroke={t.lineStrong} />
                <path d={curve} fill="none" stroke={t.accent} strokeWidth={5} strokeDasharray={2000} strokeDashoffset={2000 * (1 - ease(f, at(4, 10), 50))} />
                <text x={W} y={H + 28} textAnchor="end" fill={t.muted} style={{ fontFamily: mono, fontSize: 22 }}>deadline →</text>
              </svg>
            </div>
            <div style={{ fontFamily: sans, fontSize: 36, lineHeight: 1.4, color: t.ink, maxWidth: 820 }}>
              Liquidity shrinks with time to expiry, so LP losses stay <b style={{ color: t.accent }}>uniform up to the deadline</b>.
              <div style={{ marginTop: 22, color: t.muted, fontSize: 30 }}>A constant-product pool would bleed to late, informed flow.</div>
            </div>
          </div>
        </Card>
      </Fade>
      <Code id="claimFees" t={t} appear={b[5]} callouts={[co("claimFees", "50% of swap fees", at(5, 26), "creator half of swap fees", { below: true, tone: "yes" })]} />
    </AbsoluteFill>
  );
};

const Arena: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const desks = [{ n: "Gemini Flash", m: "gemini-3.5-flash", p: 0.44 }, { n: "Gemini Lite", m: "gemini-flash-lite", p: 0.35 }, { n: "Open model", m: "via Nosana", p: 0.21 }];
  const out = b[2] - 4;
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Fade a={show} b={out} style={{ left: R.x, top: R.y + 10, width: R.w }}>
        <Card t={t} style={{ padding: 40 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontFamily: display, fontWeight: 700, fontSize: 40, color: t.ink }}>Which AI wins? · one thesis, identical limits</div>
            <ExampleTag t={t} />
          </div>
          <div style={{ marginTop: 30, display: "flex", flexDirection: "column", gap: 22 }}>
            {desks.map((d, i) => {
              const a = ease(f, show + 8 + i * 8, 14);
              const leg = ease(f, at(1, 20) + i * 16, 12);
              return (
                <div key={d.n} style={{ display: "flex", alignItems: "center", gap: 28, opacity: a }}>
                  <div style={{ width: 300 }}>
                    <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 32, color: t.ink }}>{d.n}</div>
                    <div style={{ fontFamily: mono, fontSize: 20, color: t.muted }}>{d.m}</div>
                  </div>
                  <div style={{ flex: 1, height: 26, background: t.chip, borderRadius: 13, overflow: "hidden" }}>
                    <div style={{ width: `${d.p * 100 * leg}%`, height: "100%", background: i === 0 ? t.yes : t.accent, borderRadius: 13 }} />
                  </div>
                  <div style={{ width: 110, textAlign: "right", fontFamily: mono, fontSize: 32, color: t.ink, opacity: leg }}>{Math.round(d.p * 100)}%</div>
                  <div style={{ width: 260, opacity: leg }}><Pill t={t} size={20}>add_arena_leg({i})</Pill></div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 28, opacity: ease(f, b[1], 12) }}><Pill t={t} tone="accent" size={22}>launch_arena_group → pm-AMM group market</Pill></div>
        </Card>
      </Fade>
      <Code id="arenaSettle" t={t} appear={b[2]} box={{ ...R, h: 420 }} extra={420}
        callouts={[co("arenaSettle", "pm_amm::resolve_group", at(2, 26), "highest excess return wins", { tone: "yes" }), co("arenaSettle", "pm_amm::cancel_group", at(2, 60), "never fully built → cancel", { below: true, tone: "warn" })]} />
    </AbsoluteFill>
  );
};

const Agent: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const steps = ["research", "decide", "size", "commit", "rebalance", "keeper: launch · stop · settle"];
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Fade a={show} b={b[1] - 4} style={{ left: R.x, top: 420, width: R.w, display: "flex", gap: 16, justifyContent: "center", alignItems: "center" }}>
        {steps.map((s, i) => (
          <React.Fragment key={s}>
            <span style={{ opacity: ease(f, show + i * 6, 10) }}><Pill t={t} tone={i === 3 ? "accent" : "plain"} size={28}>{s}</Pill></span>
            {i < steps.length - 1 && <span style={{ fontFamily: mono, fontSize: 30, color: t.faint }}>→</span>}
          </React.Fragment>
        ))}
      </Fade>
      <Code id="brainFallback" t={t} appear={b[1]} exit={b[2] - 4}
        callouts={[co("brainFallback", "this.fallbacks", at(1, 40), "falls back to another model"), co("brainFallback", "DecisionSchema.parse", at(1, 80), "zod-validated", { below: true, tone: "yes" })]} />
      <Code id="deskCommit" t={t} appear={b[2]} exit={b[3] - 4}
        callouts={[co("deskCommit", 'risk.outcome === "blocked"', at(2, 30), "blocked proposals never commit", { below: true, tone: "warn" }), co("deskCommit", ".commitDecision(", at(2, 70), "commit first")]} />
      <Code id="evidenceGate" t={t} appear={b[3]} box={{ ...R, h: 420 }}
        callouts={[co("evidenceGate", "maxDivergencePct", at(3, 30), "CoinGecko must agree with Pyth", { below: true })]} />
      <Fade a={at(3, 70)} style={{ left: 0, width: 1920, top: 700, display: "flex", justifyContent: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "14px 26px", borderRadius: 14, background: t.panel, border: `2px solid ${t.no}`, fontFamily: mono, fontSize: 30, color: t.no }}>
          <Mark ok={false} t={t} size={36} /> stale or inconsistent data → whole proposal blocked
        </div>
      </Fade>
    </AbsoluteFill>
  );
};

const Tests: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, b, compact, show, at } = useScene(sc);
  const lines = data.tests.lines;
  const shown = Math.round(interpolate(f, [at(1, 30), b[2]], [0, lines.length], clamp));
  const k = Math.round(interpolate(f, [b[2], at(2, 24)], [0, data.tests.pass], clamp));
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <Code id="litesvmLoad" t={t} appear={show} box={{ ...R, h: 200 }}
        callouts={[co("litesvmLoad", "tests/fixtures/pm_amm.so", show + 26, "the real pm-AMM binary", { below: true, tone: "yes" })]} />
      <Fade a={at(1, 20)} style={{ left: R.x, top: 470, width: 1120, height: 440, overflow: "hidden" }}>
        <Card t={t} style={{ padding: "22px 28px", height: 430, overflow: "hidden" }}>
          <Label t={t} size={18}>$ pnpm test</Label>
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: 360, overflow: "hidden" }}>
            {lines.slice(0, shown).slice(-12).map((l) => (
              <div key={l} style={{ fontFamily: mono, fontSize: 21, lineHeight: 1.45, color: l.startsWith("ok") ? t.yes : t.no, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l}</div>
            ))}
          </div>
        </Card>
      </Fade>
      <Fade a={b[2]} style={{ left: 1230, top: 470, width: 626 }}>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 190, lineHeight: 1, color: t.yes }}>{k}/{data.tests.total}</div>
        <div style={{ fontFamily: sans, fontSize: 36, color: t.ink, marginTop: 10 }}>tests passing</div>
        <div style={{ fontFamily: mono, fontSize: 22, color: t.muted, marginTop: 8 }}>{data.tests.program} program (LiteSVM) · {data.tests.unit} agent + client</div>
        <div style={{ marginTop: 40, opacity: ease(f, b[3], 12) }}>
          <Pill t={t} tone="accent" size={24}>{data.audit.fixes} review fixes</Pill>
          <div style={{ fontFamily: sans, fontSize: 26, color: t.muted, marginTop: 14 }}>each one with a regression test</div>
        </div>
      </Fade>
    </AbsoluteFill>
  );
};

const Next: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const { t, compact, show, at } = useScene(sc);
  const items = [["Real perps", "PDA-delegated venue"], ["Attested inference", "TEE-signed model output"], ["Desk staking", "back a desk's track record"], ["Arweave memos", "permanent reasoning"]];
  return (
    <AbsoluteFill>
      <Head sc={sc} t={t} compact={compact} />
      <div style={{ position: "absolute", left: R.x, top: 380, width: R.w, display: "flex", gap: 26 }}>
        {items.map(([a, s], i) => {
          const v = ease(f, show + i * 8, 14);
          return (
            <div key={a} style={{ flex: 1, opacity: v, transform: `translateY(${(1 - v) * 20}px)` }}>
              <Node t={t} title={a} sub={s} tag={String(i + 1).padStart(2, "0")} w={420} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const End: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const t = tokens(sc.mode);
  const a = ease(f, 0, 18);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 34, opacity: a, transform: `scale(${lerp(0.94, 1, a)})` }}>
        <Logo size={170} ink={t.ink} yes={t.yes} no={t.no} p={0.62} />
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 190, color: t.ink, letterSpacing: "-0.03em" }}>Brier</div>
      </div>
      <div style={{ marginTop: 20, fontFamily: display, fontWeight: 700, fontSize: 64, textTransform: "uppercase", color: t.ink, opacity: ease(f, 10, 14) }}>
        AI calls, scored <span style={{ color: t.accent }}>on-chain</span>
      </div>
      <div style={{ marginTop: 44, display: "flex", gap: 18, opacity: ease(f, 22, 14) }}>
        <Pill t={t} tone="accent" size={30} monoFont={false}>brierv1.vercel.app</Pill>
        <Pill t={t} size={30}>{data.repoUrl.replace("https://", "")}</Pill>
      </div>
      <div style={{ marginTop: 30, fontFamily: mono, fontSize: 24, color: t.muted, opacity: ease(f, 34, 14) }}>
        devnet program {data.program.id} · Solana · Pyth · Predict pm-AMM
      </div>
    </AbsoluteFill>
  );
};

export const SCENE_COMPONENTS: Record<SceneId, React.FC<{ sc: TimedScene }>> = {
  intro: Intro, arch: Arch, mandate: Mandate, commit: Commit, stop: Stop, settle: Settle,
  pmamm: PmAmm, arena: Arena, agent: Agent, tests: Tests, next: Next, end: End,
};

export { panelHeight };
