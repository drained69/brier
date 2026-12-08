import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { useScene } from "../lib/scene";
import { easeOut, fmtInt, prog } from "../lib/anim";
import { font, light, radius, shadow } from "../tokens";
import { useStage } from "./Stage";
import { Spinner } from "../ui/kit";

/**
 * Floating proof card beside the device: a big Geist Mono number that counts
 * up, and a one-line label.
 */
export const ProofCard: React.FC<{
  at: number; to: number; from?: number; decimals?: number; prefix?: string; suffix?: string; label: string;
  color?: string; count?: number; tag?: string;
}> = ({ at, to, from = 0, decimals = 0, prefix = "", suffix = "", label, color, count = 26, tag }) => {
  const frame = useCurrentFrame();
  const { theme, dur } = useScene();
  const P = useStage().proof;
  const p = prog(frame, at, 16);
  const c = interpolate(frame, [at + 4, at + 4 + count], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut });
  const v = from + (to - from) * c;
  const out = prog(frame, dur - 8, 8);
  const shown = decimals ? Math.abs(v).toFixed(decimals) : fmtInt(Math.abs(v));
  const sign = prefix === "±" ? (v >= 0 ? "+" : "−") : prefix;
  return (
    <div
      style={{
        position: "absolute", left: P.x, top: P.y, minWidth: Math.min(P.w, 360), maxWidth: P.w, boxSizing: "border-box",
        background: theme.panel, borderRadius: radius + 4, boxShadow: shadow.card, border: `1px solid ${theme.line}`,
        padding: `${P.num * 0.32}px ${P.num * 0.42}px`, opacity: p * (1 - out),
        transform: `translateY(${(1 - p) * 30 - out * 10}px) scale(${0.96 + 0.04 * p})`, transformOrigin: "0 100%",
      }}
    >
      {tag && <div style={{ font: `500 ${P.label * 0.72}px ${font.mono}`, letterSpacing: "0.1em", textTransform: "uppercase", color: theme.faint, marginBottom: 6 }}>{tag}</div>}
      <div style={{ font: `500 ${P.num}px/1 ${font.mono}`, letterSpacing: "-0.04em", color: color ?? theme.ink, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {sign}{shown}{suffix}
      </div>
      <div style={{ font: `400 ${P.label}px/1.3 ${font.sans}`, color: theme.muted, marginTop: P.num * 0.18 }}>{label}</div>
    </div>
  );
};

/** Transaction toast inside the app: pending → confirmed with slot. */
export const TxToast: React.FC<{ x: number; y: number; ix: string; at: number; ok: number; slot: number; w?: number; outAt?: number }> = ({
  x, y, ix, at, ok, slot, w = 330, outAt,
}) => {
  const frame = useCurrentFrame();
  const p = prog(frame, at, 12);
  const done = frame >= ok;
  const okP = prog(frame, ok, 10);
  const out = outAt === undefined ? 0 : prog(frame, outAt, 10);
  if (p <= 0) return null;
  return (
    <div
      style={{
        position: "absolute", left: x, top: y, width: w, boxSizing: "border-box", background: light.panel, borderRadius: 14,
        border: `1px solid ${done ? "rgba(31,157,92,0.45)" : light.line}`, boxShadow: shadow.card, padding: "12px 14px",
        opacity: p * (1 - out), transform: `translateY(${(1 - p) * 16}px)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ font: `500 13px ${font.mono}`, color: light.ink }}>{ix}</span>
        {done ? (
          <span style={{ font: `500 11.5px ${font.mono}`, color: light.yes, display: "inline-flex", gap: 6, alignItems: "center", transform: `scale(${0.9 + okP * 0.1})` }}>✓ confirmed</span>
        ) : (
          <span style={{ font: `500 11.5px ${font.mono}`, color: light.warn, display: "inline-flex", gap: 6, alignItems: "center" }}>
            <Spinner frame={frame} /> pending
          </span>
        )}
      </div>
      <div style={{ font: `400 12px ${font.mono}`, color: light.muted, marginTop: 6 }}>
        slot <span style={{ color: done ? light.ink : light.faint }}>{done ? fmtInt(slot) : "…"}</span> · devnet
      </div>
    </div>
  );
};

/** Typewriter: returns the visible prefix of `text` and a blinking caret. */
export const useTyped = (text: string, start: number, end: number) => {
  const frame = useCurrentFrame();
  const n = Math.round(interpolate(frame, [start, end], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const caretOn = frame >= start - 6 && (frame < end + 30 ? Math.floor(frame / 8) % 2 === 0 || frame < end : false);
  return { shown: text.slice(0, n), caret: caretOn };
};

export const Caret: React.FC<{ on: boolean; h?: number }> = ({ on, h = 18 }) => (
  <span style={{ display: "inline-block", width: 2, height: h, background: light.ink, marginLeft: 1, verticalAlign: "-3px", opacity: on ? 1 : 0 }} />
);
