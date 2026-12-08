/**
 * Brier design tokens, copied 1:1 from app/app/globals.css.
 * Every colour, font and radius in the video comes from here.
 */
export const light = {
  bg: "#ebebeb",
  panel: "#ffffff",
  panel2: "#f6f6f4",
  ink: "#111111",
  muted: "#5f6166",
  faint: "#8d8f94",
  line: "rgba(17, 17, 17, 0.09)",
  lineStrong: "rgba(17, 17, 17, 0.18)",
  accent: "#5b4fd6",
  yes: "#1f9d5c",
  no: "#d9534a",
  warn: "#b7791f",
  chip: "#f1f1ef",
  dark: "#0e0e0e",
  darkPanel: "#171717",
  darkLine: "rgba(255, 255, 255, 0.08)",
  darkInk: "#f2f2f0",
  darkMuted: "#9a9ca1",
  codeGreen: "#7fd6a4",
} as const;

/** Dark theme: used ONLY for the "under the hood" scene. */
export const dark = {
  ...light,
  bg: "#0c0c0c",
  panel: "#151515",
  panel2: "#1b1b1b",
  ink: "#efefec",
  muted: "#a0a2a7",
  faint: "#75777c",
  line: "rgba(255, 255, 255, 0.08)",
  lineStrong: "rgba(255, 255, 255, 0.18)",
  accent: "#8f86ff",
  yes: "#3ccf86",
  no: "#ff7466",
  warn: "#f0b429",
  chip: "#1e1e1e",
  dark: "#151515",
  darkPanel: "#1d1d1d",
} as const;

export type Theme = { [K in keyof typeof light]: string };

export const font = {
  display: '"Space Grotesk", "Inter", sans-serif',
  sans: '"Inter", sans-serif',
  mono: '"Geist Mono", ui-monospace, monospace',
} as const;

export const radius = 16;

/** Soft layered shadows for floating cards and devices. */
export const shadow = {
  card: "0 1px 2px rgba(17,17,17,0.06), 0 8px 24px rgba(17,17,17,0.08), 0 24px 60px rgba(17,17,17,0.10)",
  device: "0 2px 4px rgba(17,17,17,0.05), 0 18px 40px rgba(17,17,17,0.10), 0 50px 120px rgba(17,17,17,0.16)",
  dark: "0 30px 90px rgba(0,0,0,0.55)",
} as const;
