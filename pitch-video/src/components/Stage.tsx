import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { type Orientation, useOrientation, useScene } from "../lib/scene";
import { prog, rand } from "../lib/anim";
import { font, type Theme } from "../tokens";

/** Layout rectangles for each aspect ratio (stage px). */
export const STAGE = {
  land: {
    caption: { x: 130, y: 236, w: 600, head: 84, sub: 29, step: 26, gap: 26 },
    browser: { x: 770, y: 193, w: 1040 },
    phone: { cx: 1290, y: 96, h: 888 },
    proof: { x: 130, y: 760, w: 470, num: 64, label: 22 },
  },
  port: {
    caption: { x: 80, y: 150, w: 920, head: 104, sub: 41, step: 34, gap: 30 },
    browser: { x: 20, y: 700, w: 1040 },
    phone: { cx: 540, y: 690, h: 1130 },
    proof: { x: 80, y: 1450, w: 920, num: 92, label: 40 },
  },
} as const;

export const useStage = () => STAGE[useOrientation()];

/** Paper canvas: background, film grain, and decorative pills that drift in on scene change. */
export const Canvas: React.FC<{ seed: number; children?: React.ReactNode; pills?: boolean }> = ({ seed, children, pills = true }) => {
  const { theme } = useScene();
  const o = useOrientation();
  return (
    <AbsoluteFill style={{ background: theme.bg, overflow: "hidden" }}>
      {pills && <Pills seed={seed} theme={theme} o={o} />}
      {children}
      <Grain dark={theme.bg !== "#ebebeb"} />
    </AbsoluteFill>
  );
};

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.45 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

export const Grain: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <AbsoluteFill style={{ backgroundImage: GRAIN, opacity: dark ? 0.1 : 0.26, mixBlendMode: dark ? "screen" : "multiply", pointerEvents: "none" }} />
);

const Pills: React.FC<{ seed: number; theme: Theme; o: Orientation }> = ({ seed, theme, o }) => {
  const frame = useCurrentFrame();
  const W = o === "land" ? 1920 : 1080;
  const H = o === "land" ? 1080 : 1920;
  const cols = [theme.accent, theme.yes, theme.no, theme.accent];
  // Anchor spots along the edges, away from captions and devices.
  const spots =
    o === "land"
      ? [[0.03, 0.06], [0.33, 0.9], [0.62, 0.05], [0.9, 0.93], [0.47, 0.03]]
      : [[0.72, 0.035], [0.04, 0.4], [0.82, 0.41], [0.08, 0.975], [0.7, 0.98]];
  return (
    <>
      {spots.map(([sx, sy], i) => {
        const r = rand(seed * 7.1 + i * 3.3);
        const w = 120 + r * 170;
        const h = 40 + rand(seed + i) * 26;
        const p = prog(frame, 2 + i * 3, 26);
        const dx = (rand(seed * 2 + i) - 0.5) * 140 * (1 - p);
        const dy = (rand(seed * 3 + i) - 0.5) * 90 * (1 - p) + Math.sin((frame + i * 40) / 45) * 6;
        return (
          <div
            key={i}
            style={{
              position: "absolute", left: sx * W - w / 2 + dx, top: sy * H - h / 2 + dy, width: w, height: h, borderRadius: 999,
              background: cols[(i + seed) % cols.length], opacity: p * (0.13 + r * 0.07), transform: `rotate(${(r - 0.5) * 16}deg)`,
            }}
          />
        );
      })}
    </>
  );
};

type Tok = { w: string; accent: boolean; line: number };
/** Parse "Commit, *then* trade." with | line breaks into words. */
const tokenize = (s: string): Tok[] => {
  const out: Tok[] = [];
  let accent = false;
  s.split("|").forEach((line, li) => {
    for (const raw of line.trim().split(/\s+/)) {
      let w = raw;
      let acc = accent;
      if (w.startsWith("*")) { acc = true; accent = true; w = w.slice(1); }
      if (w.includes("*")) { w = w.replace("*", ""); accent = false; }
      out.push({ w, accent: acc, line: li });
    }
  });
  return out;
};

/**
 * Step number, headline (word by word: short upward slide + blur-to-sharp),
 * one accent phrase in purple, and a muted supporting line.
 */
export const Caption: React.FC<{
  step?: string; head: string; sub?: string; start?: number; end?: number;
  x?: number; y?: number; w?: number; headSize?: number; subSize?: number; align?: "left" | "center"; dark?: boolean;
}> = ({ step, head, sub, start = 2, end, x, y, w, headSize, subSize, align = "left" }) => {
  const frame = useCurrentFrame();
  const { theme, dur } = useScene();
  const L = useStage().caption;
  const toks = tokenize(head);
  const endF = end ?? dur;
  const out = interpolate(frame, [endF - 7, endF], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const hs = headSize ?? L.head;
  const ss = subSize ?? L.sub;
  const lines: Tok[][] = [];
  toks.forEach((t) => (lines[t.line] ??= []).push(t));
  let idx = 0;
  const lastWord = start + toks.length * 3;
  const subP = prog(frame, lastWord + 4, 16);
  const stepP = prog(frame, start - 2, 12);
  return (
    <div
      style={{
        position: "absolute", left: x ?? L.x, top: y ?? L.y, width: w ?? L.w, textAlign: align,
        opacity: 1 - out, transform: `translateY(${-out * 18}px)`, filter: `blur(${out * 6}px)`,
      }}
    >
      {step && (
        <div style={{ font: `500 ${L.step}px ${font.mono}`, color: theme.accent, letterSpacing: "0.08em", marginBottom: L.gap * 0.7, opacity: stepP, transform: `translateY(${(1 - stepP) * 12}px)` }}>
          {step}
          <span style={{ display: "inline-block", width: 44 * stepP, height: 2, background: theme.accent, margin: `0 0 ${L.step * 0.3}px 14px`, verticalAlign: "middle", opacity: 0.6 }} />
        </div>
      )}
      <div style={{ font: `700 ${hs}px/0.94 ${font.display}`, letterSpacing: "-0.035em", textTransform: "uppercase", color: theme.ink }}>
        {lines.map((ln, li) => (
          <div key={li}>
            {ln.map((t, i) => {
              const p = prog(frame, start + idx++ * 3, 14);
              return (
                <span
                  key={i}
                  style={{
                    display: "inline-block", marginRight: "0.24em", color: t.accent ? theme.accent : theme.ink, opacity: p,
                    transform: `translateY(${(1 - p) * 0.32}em)`, filter: `blur(${(1 - p) * 10}px)`,
                  }}
                >
                  {t.w}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {sub && (
        <div style={{ font: `400 ${ss}px/1.38 ${font.sans}`, color: theme.muted, marginTop: L.gap, opacity: subP, transform: `translateY(${(1 - subP) * 14}px)`, filter: `blur(${(1 - subP) * 6}px)`, maxWidth: (w ?? L.w) }}>
          {sub}
        </div>
      )}
    </div>
  );
};

/** Lines of a headline as plain uppercase text (used for wrapping checks). */
export const headText = (s: string) => s.replace(/\*/g, "").split("|");
