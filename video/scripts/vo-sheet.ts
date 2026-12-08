/** Writes the voice-over timing sheet and YouTube captions from src/timeline.ts. */
import fs from "node:fs";
import path from "node:path";
import { FPS, MAIN_VO, TIMELINE, TOTAL } from "../src/timeline";
import { chunks } from "../src/subs";

/** How a TTS voice should read code names (Higgsfield reads underscores literally). */
export const speakable = (t: string) =>
  t
    .replace(/pm-AMM/g, "P M A M M")
    .replace(/\bend_ts\b/g, "end T S")
    .replace(/\bCPIs\b/g, "C P Is")
    .replace(/\bCPI\b/g, "C P I")
    .replace(/\bLiteSVM\b/g, "Lite S V M")
    .replace(/\bLP\b/g, "L P")
    .replace(/\bSOL\b/g, "Sol")
    .replace(/\bNAV\b/g, "nav")
    .replace(/\bPDA\b/g, "P D A")
    .replace(/\bTEE\b/g, "T E E")
    .replace(/\bmkt_auth\b/g, "market auth")
    .replace(/\barena_auth\b/g, "arena auth")
    .replace(/\bzod\b/g, "Zod")
    .replace(/\b([a-z]+)_([a-z_]+)\b/g, (m) => m.replace(/_/g, " "))
    .replace(/\b([A-Z][a-z]+)([A-Z][a-z]+)([A-Z][a-z]+)?\b/g, (m, a, b, c) => (["CoinGecko", "OpenAI"].includes(m) ? m : [a, b, c].filter(Boolean).join(" ")))
    .replace(/\.ts\b/g, " dot T S");

const root = path.join(import.meta.dirname, "..");
const tc = (fr: number) => { const s = fr / FPS; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`; };
const srtT = (fr: number) => {
  const ms = Math.round((fr / FPS) * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

let md = `# Brier technical video: voice-over sheet\n\nVideo length ${tc(TOTAL)}. ${MAIN_VO.length} lines. Each line has a **slot**: start it at the Start time; it must end before the next line's Start (the "Room" column is the whole gap, so a slightly slower voice still fits). Visuals and sound effects are timed to these starts.\n\n`;
md += `Higgsfield settings that fit the timing: a calm, confident narrator, normal speed (about 150 words per minute). Generate one clip per line, then drop each clip on the timeline at its Start.\n\n`;
let n = 0;
const flat = TIMELINE.flatMap((s) => s.vo.map((v) => ({ s, start: s.from + v.start, end: s.from + v.end, text: v.text })));
for (const s of TIMELINE) {
  md += `## ${s.step ? String(s.step).padStart(2, "0") + " · " : ""}${s.headline.join(" ").replace(/[[\]]/g, "")}  (${tc(s.from)}–${tc(s.from + s.dur)})\n\n| # | Start | Target length | Room | Line |\n|---|---|---|---|---|\n`;
  for (const v of s.vo) {
    const i = n++;
    const next = flat[i + 1]?.start ?? TOTAL;
    const st = s.from + v.start;
    md += `| ${i + 1} | ${tc(st)} | ${((v.end - v.start) / FPS).toFixed(1)} s | ${((next - st) / FPS).toFixed(1)} s | ${v.text} |\n`;
  }
  md += "\n";
}
md += `## Higgsfield script (spoken spelling, one line per clip)\n\nCode names are spelled the way they should be read (commit_decision -> "commit decision", pm-AMM -> "P M A M M"). Captions keep the real names.\n\n` + flat.map((v, i) => `${i + 1}. ${speakable(v.text)}`).join("\n") + "\n";
if (process.argv[1]?.endsWith("vo-sheet.ts")) fs.writeFileSync(path.join(root, "out/VO_SHEET.md"), md);

const srt = chunks(MAIN_VO, 52).map((c, i) => `${i + 1}\n${srtT(c.start)} --> ${srtT(c.end)}\n${c.lines.join("\n")}\n`).join("\n");
fs.writeFileSync(path.join(root, "out/brier-technical.en.srt"), srt);
console.log(`VO sheet: ${MAIN_VO.length} lines, SRT: ${chunks(MAIN_VO, 52).length} captions, length ${tc(TOTAL)}`);
