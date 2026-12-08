// Brier design tokens, copied from app/app/globals.css. Light = concepts and product, dark = code.
export const light = {
  bg: "#ebebeb",
  panel: "#ffffff",
  panel2: "#f6f6f4",
  ink: "#111111",
  muted: "#5f6166",
  faint: "#8d8f94",
  line: "rgba(17,17,17,0.09)",
  lineStrong: "rgba(17,17,17,0.18)",
  accent: "#5b4fd6",
  yes: "#1f9d5c",
  no: "#d9534a",
  warn: "#b7791f",
  chip: "#f1f1ef",
};

export const dark = {
  bg: "#0c0c0c",
  panel: "#151515",
  panel2: "#1b1b1b",
  ink: "#efefec",
  muted: "#a0a2a7",
  faint: "#75777c",
  line: "rgba(255,255,255,0.08)",
  lineStrong: "rgba(255,255,255,0.18)",
  accent: "#8f86ff",
  yes: "#3ccf86",
  no: "#ff7466",
  warn: "#f0b429",
  chip: "#1e1e1e",
};

export type Tokens = typeof light;
export type Mode = "light" | "dark";
export const tokens = (m: Mode): Tokens => (m === "light" ? light : dark);

export const RADIUS = 16;

// Syntax theme derived from the tokens (not a stock editor theme).
export const syntax = (t: Tokens) => ({
  keyword: t.accent,
  string: t.yes,
  number: t.warn,
  comment: t.faint,
  ident: t.ink,
  punct: t.muted,
  type: "#c9c4ff",
  macro: "#b5aefc",
});
