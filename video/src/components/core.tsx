import React, { createContext, useContext } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { display, mono, sans } from "../fonts";
import { chunks } from "../subs";
import { RADIUS, type Tokens } from "../theme";

// ------------------------------------------------------------------ animation helpers
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const outCubic = Easing.bezier(0.22, 1, 0.36, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);

/** 0→1 with an ease-out over `dur` frames starting at `start`. Controlled, no overshoot. */
export const ease = (f: number, start: number, dur = 14) => interpolate(f, [start, start + dur], [0, 1], { ...clamp, easing: outCubic });
export const easeIO = (f: number, start: number, dur = 20) => interpolate(f, [start, start + dur], [0, 1], { ...clamp, easing: inOut });
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Fade-in at `a`, fade-out at `b` (if given). */
export const window_ = (f: number, a: number, b?: number, d = 10) => Math.min(ease(f, a, d), b === undefined ? 1 : 1 - ease(f, b, d));

// ------------------------------------------------------------------ layout
export type LayoutKind = "h" | "v";
export const LayoutCtx = createContext<LayoutKind>("h");
export const useLayout = () => useContext(LayoutCtx);

/** Where scene visuals live once the caption has compacted. */
export const contentRect = (l: LayoutKind) => (l === "h" ? { x: 64, y: 232, w: 1792, h: 664 } : { x: 40, y: 500, w: 1000, h: 1150 });

// ------------------------------------------------------------------ background
export const Background: React.FC<{ t: Tokens; dark?: boolean }> = ({ t, dark }) => (
  <AbsoluteFill style={{ background: t.bg }}>
    <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: dark ? 0.1 : 0.32, mixBlendMode: dark ? "screen" : "multiply" }}>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.45 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
    <AbsoluteFill style={{ background: dark ? "radial-gradient(ellipse at 50% 40%, rgba(143,134,255,0.06), transparent 60%)" : "radial-gradient(ellipse at 50% 35%, rgba(255,255,255,0.55), transparent 65%)" }} />
  </AbsoluteFill>
);

/** Slow camera drift for a whole scene: a gentle push over its length. */
export const Drift: React.FC<{ dur: number; amount?: number; children: React.ReactNode }> = ({ dur, amount = 0.018, children }) => {
  const f = useCurrentFrame();
  const s = 1 + amount * interpolate(f, [0, dur], [0, 1], clamp);
  return <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: "50% 45%" }}>{children}</AbsoluteFill>;
};

// ------------------------------------------------------------------ headline text
type Seg = { text: string; accent: boolean };
export function parseHeadline(lines: string[]): Seg[][] {
  let on = false;
  return lines.map((line) => {
    const segs: Seg[] = [];
    let cur = "";
    for (const ch of line) {
      if (ch === "[" || ch === "]") {
        if (cur) segs.push({ text: cur, accent: on });
        cur = "";
        on = ch === "[";
      } else cur += ch;
    }
    if (cur) segs.push({ text: cur, accent: on });
    return segs;
  });
}

export const StepNumber: React.FC<{ n: number; t: Tokens; size?: number }> = ({ n, t, size = 30 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 16, fontFamily: mono, fontSize: size, color: t.accent, fontWeight: 500, letterSpacing: "0.04em" }}>
    <span>{String(n).padStart(2, "0")}</span>
    <span style={{ width: size * 2.2, height: 3, background: t.accent, borderRadius: 2 }} />
  </div>
);

/**
 * The numbered-step caption: big kinetic headline at the start of a scene, then it
 * compacts into the top-left header when the visuals arrive.
 */
export const Caption: React.FC<{
  t: Tokens; step: number | null; headline: string[]; support: string; compactAt?: number; size?: number;
}> = ({ t, step, headline, support, compactAt, size }) => {
  const f = useCurrentFrame();
  const l = useLayout();
  const lines = parseHeadline(headline);
  const k = compactAt === undefined ? 0 : easeIO(f, compactAt, 18);
  const big = size ?? (l === "h" ? 118 : 98);
  const pos = l === "h" ? { x0: 120, y0: 250, x1: 64, y1: 54, s1: 0.36 } : { x0: 60, y0: 200, x1: 40, y1: 110, s1: 0.62 };
  const x = lerp(pos.x0, pos.x1, k);
  const y = lerp(pos.y0, pos.y1, k);
  const s = lerp(1, pos.s1, k);
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `scale(${s})`, transformOrigin: "0 0", width: l === "h" ? 1700 : 980 }}>
      {step !== null && (
        <div style={{ opacity: ease(f, 2, 12), marginBottom: 26, transform: `scale(${lerp(1, 1.6, k)})`, transformOrigin: "0 50%" }}>
          <StepNumber n={step} t={t} />
        </div>
      )}
      <div style={{ fontFamily: display, fontWeight: 700, fontSize: big, lineHeight: 0.93, letterSpacing: "-0.025em", textTransform: "uppercase", color: t.ink }}>
        {lines.map((segs, i) => {
          const a = ease(f, 4 + i * 5, 16);
          return (
            <div key={i} style={{ overflow: "hidden", paddingBottom: 6 }}>
              <div style={{ transform: `translateY(${(1 - a) * 105}%)`, opacity: a }}>
                {segs.map((sg, j) => (
                  <span key={j} style={{ color: sg.accent ? t.accent : t.ink }}>{sg.text}</span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 30, fontFamily: sans, fontSize: l === "h" ? 32 : 34, lineHeight: 1.35, color: t.muted, maxWidth: l === "h" ? 1300 : 940,
        opacity: ease(f, 16, 14) * (1 - k) }}>
        {support}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ subtitles
export const Subtitles: React.FC<{ cues: { text: string; start: number; end: number }[] }> = ({ cues }) => {
  const f = useCurrentFrame();
  const l = useLayout();
  const { width } = useVideoConfig();
  const list = chunks(cues, l === "h" ? 52 : 34);
  const c = list.find((x) => f >= x.start && f < x.end + 4);
  if (!c) return null;
  const a = Math.min(ease(f, c.start, 4), 1 - ease(f, c.end, 4));
  return (
    <div style={{ position: "absolute", left: 0, width, bottom: l === "h" ? 34 : 150, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ maxWidth: l === "h" ? 1500 : 960, padding: l === "h" ? "10px 26px" : "14px 28px", borderRadius: 14, background: "rgba(12,12,12,0.80)",
        color: "#f2f2f0", fontFamily: sans, fontWeight: 500, fontSize: l === "h" ? 36 : 44, lineHeight: 1.3, textAlign: "center" }}>
        {c.lines.map((ln, i) => <div key={i}>{ln}</div>)}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ small pieces
export const Logo: React.FC<{ size?: number; ink: string; yes: string; no: string; p?: number }> = ({ size = 64, ink, yes, no, p = 0.62 }) => {
  const C = 2 * Math.PI * 11;
  const GAP = 6;
  const theta = ((-90 + 360 * p) * Math.PI) / 180;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <g transform="rotate(-90 16 16)" fill="none" strokeWidth={5} strokeLinecap="round">
        <circle cx={16} cy={16} r={11} stroke={yes} strokeDasharray={`${p * C - GAP} ${C}`} strokeDashoffset={-GAP / 2} />
        <circle cx={16} cy={16} r={11} stroke={no} strokeDasharray={`${(1 - p) * C - GAP} ${C}`} strokeDashoffset={-(p * C + GAP / 2)} />
      </g>
      <line x1={16} y1={16} x2={16 + 6.6 * Math.cos(theta)} y2={16 + 6.6 * Math.sin(theta)} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={16} cy={16} r={2.4} fill={ink} />
    </svg>
  );
};

export const Pill: React.FC<{ t: Tokens; children: React.ReactNode; tone?: "accent" | "yes" | "no" | "warn" | "plain"; size?: number; style?: React.CSSProperties; monoFont?: boolean }> = ({
  t, children, tone = "plain", size = 22, style, monoFont = true,
}) => {
  const c = tone === "plain" ? t.ink : t[tone];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: `${size * 0.35}px ${size * 0.75}px`, borderRadius: 999, fontFamily: monoFont ? mono : sans,
      fontWeight: 500, fontSize: size, color: tone === "plain" ? t.ink : "#fff", background: tone === "plain" ? t.chip : c, border: `1px solid ${tone === "plain" ? t.line : c}`,
      whiteSpace: "nowrap", ...style }}>
      {children}
    </span>
  );
};

export const Card: React.FC<{ t: Tokens; style?: React.CSSProperties; children: React.ReactNode; glow?: number }> = ({ t, style, children, glow = 0 }) => (
  <div style={{ background: t.panel, border: `1px solid ${glow > 0 ? t.accent : t.line}`, borderRadius: RADIUS,
    boxShadow: `0 1px 0 ${t.line}, 0 18px 50px rgba(0,0,0,${t.bg === "#0c0c0c" ? 0.35 : 0.06})${glow > 0 ? `, 0 0 0 ${4 * glow}px ${t.accent}33, 0 0 ${40 * glow}px ${t.accent}55` : ""}`,
    ...style }}>
    {children}
  </div>
);

export const Mark: React.FC<{ ok: boolean; t: Tokens; size?: number }> = ({ ok, t, size = 40 }) => (
  <span style={{ display: "inline-flex", width: size, height: size, borderRadius: size, alignItems: "center", justifyContent: "center",
    background: ok ? t.yes : t.no, color: "#fff", fontFamily: sans, fontWeight: 700, fontSize: size * 0.62, flex: "none" }}>
    {ok ? "✓" : "✕"}
  </span>
);

export const Label: React.FC<{ t: Tokens; children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ t, children, size = 20, style }) => (
  <div style={{ fontFamily: mono, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color: t.muted, ...style }}>{children}</div>
);

/** "Example data" tag, shown on every visual that uses illustrative numbers. */
export const ExampleTag: React.FC<{ t: Tokens; style?: React.CSSProperties }> = ({ t, style }) => (
  <span style={{ fontFamily: mono, fontSize: 18, color: t.faint, border: `1px dashed ${t.lineStrong}`, borderRadius: 999, padding: "4px 12px", letterSpacing: "0.04em", ...style }}>
    example data
  </span>
);
