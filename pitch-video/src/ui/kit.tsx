/**
 * Rebuilt app primitives. Each mirrors a class in app/app/globals.css
 * (.panel, .chip, button/.btn, label, input, table, .stat, .bar, .notice, .kicker).
 */
import React from "react";
import { font, light, radius, type Theme } from "../tokens";

const T: Theme = light;

export const Abs: React.FC<{ x: number; y: number; w?: number; h?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({
  x, y, w, h, style, children,
}) => <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>;

export const Panel: React.FC<{ x: number; y: number; w: number; h?: number; title?: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({
  x, y, w, h, title, style, children,
}) => (
  <Abs x={x} y={y} w={w} h={h} style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: radius, padding: 22, boxSizing: "border-box", ...style }}>
    {title && <div style={{ font: `600 22px/1.04 ${font.display}`, letterSpacing: "-0.02em", color: T.ink, margin: "0 0 12px" }}>{title}</div>}
    {children}
  </Abs>
);

type ChipKind = "plain" | "live" | "drafting" | "settled" | "no";
export const Chip: React.FC<{ kind?: ChipKind; children: React.ReactNode; style?: React.CSSProperties }> = ({ kind = "plain", children, style }) => (
  <span
    style={{
      display: "inline-flex", alignItems: "center", gap: 6, font: `400 11.5px ${font.mono}`, padding: "4px 10px", borderRadius: 999,
      background: T.chip, border: `1px solid ${T.line}`, whiteSpace: "nowrap",
      color: kind === "live" ? T.yes : kind === "drafting" ? T.warn : kind === "no" ? T.no : T.muted, ...style,
    }}
  >
    {children}
  </span>
);

type BtnKind = "ink" | "ghost" | "yes" | "no" | "accent";
export const Btn: React.FC<{ kind?: BtnKind; children: React.ReactNode; style?: React.CSSProperties; press?: number; small?: boolean }> = ({
  kind = "ink", children, style, press = 0, small,
}) => {
  const bg = kind === "ghost" ? "transparent" : kind === "yes" ? T.yes : kind === "no" ? T.no : kind === "accent" ? T.accent : T.ink;
  const fg = kind === "ghost" ? T.ink : kind === "ink" ? T.bg : "#fff";
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, boxSizing: "border-box",
        font: small ? `400 12.5px ${font.mono}` : `500 14px ${font.sans}`, padding: small ? "7px 12px" : "11px 20px", borderRadius: 999,
        background: bg, color: fg, border: `1px solid ${kind === "ghost" ? T.lineStrong : bg}`,
        transform: `scale(${1 - press * 0.05})`, whiteSpace: "nowrap", ...style,
      }}
    >
      {children}
    </span>
  );
};

export const Label: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ font: `400 11.5px ${font.mono}`, letterSpacing: "0.06em", textTransform: "uppercase", color: T.muted, margin: "0 0 7px", ...style }}>{children}</div>
);

export const Field: React.FC<{ h?: number; focus?: boolean; children?: React.ReactNode; style?: React.CSSProperties; select?: boolean }> = ({
  h = 44, focus, children, style, select,
}) => (
  <div
    style={{
      height: h, boxSizing: "border-box", borderRadius: 12, padding: "11px 13px", font: `400 15px/1.5 ${font.sans}`, color: T.ink,
      background: focus ? T.panel : T.panel2, border: `1px solid ${focus ? T.ink : T.line}`, position: "relative", overflow: "hidden", ...style,
    }}
  >
    {children}
    {select && <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", color: T.faint, fontSize: 12 }}>▾</span>}
  </div>
);

export const Th: React.FC<{ children?: React.ReactNode; w?: number | string; right?: boolean }> = ({ children, w, right }) => (
  <th style={{ textAlign: right ? "right" : "left", width: w, font: `400 11px ${font.mono}`, letterSpacing: "0.07em", textTransform: "uppercase", color: T.faint, padding: "8px 8px", borderBottom: `1px solid ${T.line}` }}>
    {children}
  </th>
);
export const Td: React.FC<{ children?: React.ReactNode; color?: string; mono?: boolean; right?: boolean; last?: boolean; style?: React.CSSProperties }> = ({
  children, color, mono, right, last, style,
}) => (
  <td style={{ padding: "11px 8px", borderBottom: last ? 0 : `1px solid ${T.line}`, verticalAlign: "top", color: color ?? T.ink, textAlign: right ? "right" : "left", font: mono ? `400 13px ${font.mono}` : `400 15px ${font.sans}`, fontVariantNumeric: "tabular-nums", ...style }}>
    {children}
  </td>
);
export const Table: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <table style={{ width: "100%", borderCollapse: "collapse", ...style }}>{children}</table>
);

export const Stat: React.FC<{ value: React.ReactNode; label: React.ReactNode; color?: string }> = ({ value, label, color }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
    <b style={{ font: `600 30px/1.1 ${font.display}`, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", color: color ?? T.ink }}>{value}</b>
    <span style={{ font: `400 12px ${font.mono}`, color: T.muted }}>{label}</span>
  </div>
);

export const Bar: React.FC<{ p: number; rest?: string }> = ({ p, rest }) => (
  <div style={{ height: 8, borderRadius: 99, background: T.chip, overflow: "hidden", display: "flex" }}>
    <i style={{ width: `${p}%`, background: T.yes }} />
    <em style={{ flex: 1, background: rest ?? T.no }} />
  </div>
);

export const Notice: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: T.panel2, border: `1px solid ${T.line}`, borderRadius: 12, padding: "12px 14px", font: `400 14px/1.55 ${font.sans}`, color: T.ink, ...style }}>{children}</div>
);

export const Kicker: React.FC<{ children: React.ReactNode; color?: string; size?: number }> = ({ children, color, size = 12 }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, font: `400 ${size}px ${font.mono}`, letterSpacing: "0.08em", textTransform: "uppercase", color: color ?? T.muted }}>
    <span style={{ width: size * 0.67, height: size * 0.67, background: T.yes }} />
    {children}
  </span>
);

export const Muted: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ children, size = 14, style }) => (
  <div style={{ font: `400 ${size}px/1.6 ${font.sans}`, color: T.muted, ...style }}>{children}</div>
);

export const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 13, color, style }) => (
  <span style={{ font: `400 ${size}px ${font.mono}`, color: color ?? T.muted, fontVariantNumeric: "tabular-nums", ...style }}>{children}</span>
);

export const H1Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 46 }) => (
  <div style={{ font: `600 ${size}px/1.02 ${font.display}`, letterSpacing: "-0.035em", color: T.ink }}>{children}</div>
);

/** Spinner for pending transactions. */
export const Spinner: React.FC<{ frame: number; color?: string; size?: number }> = ({ frame, color, size = 12 }) => (
  <span style={{ width: size, height: size, borderRadius: "50%", border: `2px solid ${color ?? T.warn}`, borderRightColor: "transparent", display: "inline-block", transform: `rotate(${frame * 18}deg)` }} />
);
