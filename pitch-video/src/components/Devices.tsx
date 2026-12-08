import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { useCamera, useScene } from "../lib/scene";
import { easeOut, fmtInt, prog } from "../lib/anim";
import { font, light, shadow } from "../tokens";
import { Logo } from "./Logo";
import { useStage } from "./Stage";
import { EX } from "../data";

export const SCREEN_W = 1280;
export const SCREEN_H = 800;
const CHROME = 44;

/** The camera: zoom inside a device screen on the timeline's focus point. */
const CamLayer: React.FC<{ W: number; H: number; children: React.ReactNode }> = ({ W, H, children }) => {
  const { z, fx, fy } = useCamera(W, H);
  return (
    <div style={{ position: "absolute", inset: 0, transformOrigin: "0 0", transform: `translate(${W / 2}px, ${H / 2}px) scale(${z}) translate(${-fx}px, ${-fy}px)` }}>
      {children}
    </div>
  );
};

/** Slow continuous drift + a hair of extra scale while the camera pushes in. */
const useDrift = (W: number, H: number) => {
  const frame = useCurrentFrame();
  const { z } = useCamera(W, H);
  return {
    x: Math.sin(frame / 70) * 6,
    y: Math.cos(frame / 83) * 5,
    s: 1 + (z - 1) * 0.035,
  };
};

/**
 * Desktop browser showing brierv1.vercel.app. `children` is the page at
 * 1280x800 screen px; the app's header and live ticker are drawn here.
 */
export const Browser: React.FC<{
  path?: string; children: React.ReactNode; enter?: number; nav?: boolean; slot?: number; style?: React.CSSProperties; exit?: number;
}> = ({ path = "", children, enter = -100, nav = true, slot = EX.thesis.commitSlot - 1200, style, exit }) => {
  const frame = useCurrentFrame();
  const B = useStage().browser;
  const k = B.w / SCREEN_W;
  const d = useDrift(SCREEN_W, SCREEN_H);
  const p = prog(frame, enter, 22);
  const { dur } = useScene();
  const ex = exit === undefined ? 0 : prog(frame, exit, 14);
  return (
    <div
      style={{
        position: "absolute", left: B.x, top: B.y, width: SCREEN_W, height: SCREEN_H + CHROME, transformOrigin: "0 0",
        transform: `translate(${d.x + (1 - p) * 80}px, ${d.y + (1 - p) * 30}px) scale(${k * d.s * (0.96 + 0.04 * p)})`,
        opacity: p * (1 - ex), borderRadius: 18, overflow: "hidden", background: light.panel, boxShadow: shadow.device,
        border: `1px solid ${light.line}`, ...style,
      }}
    >
      <div style={{ height: CHROME, background: light.panel2, borderBottom: `1px solid ${light.line}`, display: "flex", alignItems: "center", padding: "0 18px", gap: 8 }}>
        {[0, 1, 2].map((i) => (
          <span key={i} style={{ width: 12, height: 12, borderRadius: 6, background: light.lineStrong }} />
        ))}
        <div style={{ margin: "0 auto", width: 520, height: 28, borderRadius: 999, background: light.panel, border: `1px solid ${light.line}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, font: `400 14px ${font.mono}`, color: light.muted }}>
          <svg width="11" height="12" viewBox="0 0 11 12"><rect x="1" y="5" width="9" height="7" rx="1.5" fill={light.faint} /><path d="M3 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke={light.faint} strokeWidth="1.4" fill="none" /></svg>
          <span style={{ color: light.ink }}>{EX.url}</span>
          <span>{path}</span>
        </div>
        <span style={{ width: 52 }} />
      </div>
      <div style={{ position: "relative", width: SCREEN_W, height: SCREEN_H, overflow: "hidden", background: light.bg }}>
        <CamLayer W={SCREEN_W} H={SCREEN_H}>
          <div style={{ position: "absolute", inset: 0, background: light.bg }}>
            {nav && <AppHeader slot={slot} />}
            <div style={{ position: "absolute", left: 0, right: 0, top: nav ? 94 : 0, bottom: 0 }}>{children}</div>
          </div>
        </CamLayer>
      </div>
      {dur < 0 && null}
    </div>
  );
};

/** The app's sticky header (.nav) + ChainPulse + wallet pill, and the Pyth ticker. */
export const AppHeader: React.FC<{ slot: number }> = ({ slot }) => {
  const frame = useCurrentFrame();
  const liveSlot = slot + Math.floor(frame / 12);
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 60, display: "flex", alignItems: "center", gap: 26, padding: "0 28px", borderBottom: `1px solid ${light.line}`, background: light.bg }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, font: `600 19px/1 ${font.display}`, letterSpacing: "-0.02em", color: light.ink }}>
          <Logo size={26} /> Brier <span style={{ font: `400 12px ${font.mono}`, color: light.muted }}>on Solana</span>
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 20, font: `400 13px ${font.mono}`, color: light.muted }}>
          {["how_it_works", "markets", "model_arenas", "board", "ai_desks", "risk_lab", "github"].map((n) => (
            <span key={n}>{n}</span>
          ))}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, font: `400 12px ${font.mono}`, color: light.muted, padding: "7px 12px", border: `1px solid ${light.line}`, borderRadius: 999, background: light.panel }}>
          <i style={{ width: 7, height: 7, borderRadius: 4, background: light.yes, boxShadow: `0 0 0 ${3 + 3 * Math.abs(Math.sin(frame / 10))}px rgba(31,157,92,0.15)` }} />
          devnet <span style={{ color: light.ink }}>slot {fmtInt(liveSlot)}</span>
        </span>
        <span style={{ background: light.ink, color: light.bg, borderRadius: 999, height: 36, lineHeight: "36px", padding: "0 16px", font: `500 13px ${font.mono}` }}>{EX.wallet}</span>
      </div>
      <Ticker />
    </>
  );
};

const Ticker: React.FC = () => {
  const frame = useCurrentFrame();
  const items = [...EX.ticker, ...EX.ticker];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 60, height: 34, display: "flex", alignItems: "center", borderBottom: `1px solid ${light.line}`, background: "#f3f3f2", overflow: "hidden" }}>
      <span style={{ height: "100%", display: "grid", placeItems: "center", padding: "0 14px", font: `500 10.5px ${font.mono}`, letterSpacing: "0.12em", color: light.bg, background: light.ink, flex: "none", zIndex: 1 }}>PYTH · ON-CHAIN</span>
      <div style={{ display: "flex", whiteSpace: "nowrap", transform: `translateX(${-(frame * 0.9) % 1100}px)` }}>
        {items.map(([s, px], i) => (
          <span key={i} style={{ display: "inline-flex", gap: 8, padding: "0 22px", font: `400 12.5px ${font.mono}`, borderRight: `1px solid ${light.line}`, color: light.ink }}>
            <b style={{ fontWeight: 500 }}>{s}</b>
            <span style={{ color: i % 3 === 0 ? light.yes : i % 3 === 1 ? light.ink : light.no }}>${px}</span>
            <span style={{ fontSize: 11, color: light.yes }}>{(i * 7) % 9}s</span>
          </span>
        ))}
      </div>
    </div>
  );
};

export const PHONE_W = 390;
export const PHONE_H = 844;

/** Phone frame (for the Blink beat). Content is 390x844 screen px. */
export const Phone: React.FC<{ children: React.ReactNode; enter?: number; morphFrom?: { x: number; y: number; w: number; h: number } }> = ({ children, enter = 0, morphFrom }) => {
  const frame = useCurrentFrame();
  const P = useStage().phone;
  const bez = 14;
  const k = P.h / (PHONE_H + bez * 2);
  const W = (PHONE_W + bez * 2) * k;
  const x = P.cx - W / 2;
  const p = prog(frame, enter, 20, easeOut);
  const d = useDrift(PHONE_W, PHONE_H);
  // Match cut: start at the rect the previous device's shape occupied.
  const from = morphFrom ?? { x, y: P.y + 60, w: W, h: P.h };
  const cx = interpolate(p, [0, 1], [from.x, x]);
  const cy = interpolate(p, [0, 1], [from.y, P.y]);
  const cw = interpolate(p, [0, 1], [from.w, W]);
  const ch = interpolate(p, [0, 1], [from.h, P.h]);
  const contentIn = prog(frame, enter + 10, 14);
  return (
    <div style={{ position: "absolute", left: cx + d.x, top: cy + d.y, width: cw, height: ch, borderRadius: interpolate(p, [0, 1], [18, 56 * k]), background: interpolate(p, [0, 1], [0, 1]) > 0.5 ? "#111111" : light.panel, boxShadow: shadow.device, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: bez * k, top: bez * k, width: PHONE_W, height: PHONE_H, transformOrigin: "0 0", transform: `scale(${(cw - bez * 2 * k) / PHONE_W}, ${(ch - bez * 2 * k) / PHONE_H})`, borderRadius: 44, overflow: "hidden", background: light.panel, opacity: contentIn }}>
        <CamLayer W={PHONE_W} H={PHONE_H}>{children}</CamLayer>
        <div style={{ position: "absolute", left: PHONE_W / 2 - 60, top: 11, width: 120, height: 34, borderRadius: 20, background: "#111111" }} />
      </div>
    </div>
  );
};

/** Mouse cursor with click ripples. Path is in screen px; clicks are frames. */
export const Cursor: React.FC<{ path: { f: number; x: number; y: number }[]; clicks: number[]; label?: string; color?: string; tap?: boolean }> = ({
  path, clicks, label, color, tap,
}) => {
  const frame = useCurrentFrame();
  if (!path.length) return null;
  const opt = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const, easing: easeOut };
  const posAt = (f: number) => {
    let x = path[0].x;
    let y = path[0].y;
    for (let i = 0; i < path.length - 1; i++) {
      if (f >= path[i].f) {
        const t = interpolate(f, [path[i].f, path[i + 1].f], [0, 1], opt);
        x = path[i].x + (path[i + 1].x - path[i].x) * t;
        y = path[i].y + (path[i + 1].y - path[i].y) * t;
      }
    }
    return { x, y };
  };
  const { x, y } = posAt(frame);
  const appear = interpolate(frame, [path[0].f - 6, path[0].f], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const press = clicks.reduce((m, c) => Math.max(m, interpolate(frame, [c - 3, c, c + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })), 0);
  return (
    <>
      {clicks.map((c) => {
        if (frame < c || frame > c + 16) return null;
        const r = interpolate(frame, [c, c + 16], [0, 1], { ...opt });
        const at = posAt(c);
        return (
          <div key={c} style={{ position: "absolute", left: at.x - 24 * r, top: at.y - 24 * r, width: 48 * r, height: 48 * r, borderRadius: "50%", border: `2px solid ${color ?? light.accent}`, opacity: 1 - r, background: `rgba(91,79,214,${0.14 * (1 - r)})`, pointerEvents: "none" }} />
        );
      })}
      {tap ? (
        <div style={{ position: "absolute", left: x - 20, top: y - 20, width: 40, height: 40, borderRadius: 20, background: "rgba(17,17,17,0.18)", border: "2px solid rgba(255,255,255,0.9)", opacity: appear * (0.4 + press * 0.6), transform: `scale(${1 - press * 0.2})` }} />
      ) : (
        <div style={{ position: "absolute", left: x, top: y, opacity: appear, transform: `scale(${1 - press * 0.12})`, transformOrigin: "0 0", filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.25))" }}>
          <svg width="22" height="28" viewBox="0 0 22 28"><path d="M1 1 L1 22 L6.5 17 L10 26 L13.5 24.5 L10 16 L18 16 Z" fill={light.ink} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          {label && (
            <span style={{ position: "absolute", left: 18, top: 24, whiteSpace: "nowrap", font: `500 11px ${font.mono}`, color: "#fff", background: color ?? light.accent, borderRadius: 999, padding: "3px 8px" }}>{label}</span>
          )}
        </div>
      )}
    </>
  );
};
