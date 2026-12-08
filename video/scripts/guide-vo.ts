/** Guide voice track: macOS `say` reads each line at its slot; reports lines that overrun. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { FPS, MAIN_VO, TOTAL } from "../src/timeline";
import { speakable } from "./vo-sheet";

const root = path.join(import.meta.dirname, "..");
const dir = path.join(root, "out/guide");
const dur = (f: string) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const inputs: string[] = [];
const filters: string[] = [];
MAIN_VO.forEach((v, i) => {
  const f = path.join(dir, `l${String(i + 1).padStart(2, "0")}.aiff`);
  execFileSync("say", ["-v", "Samantha", "-r", "170", "-o", f, speakable(v.text)]);
  const d = dur(f);
  const room = ((MAIN_VO[i + 1]?.start ?? TOTAL) - v.start) / FPS;
  if (d > room - 0.15) console.log(`OVERRUN line ${i + 1}: ${d.toFixed(1)}s in ${room.toFixed(1)}s`);
  inputs.push("-i", f);
  const ms = Math.round((v.start / FPS) * 1000);
  filters.push(`[${i}]aresample=48000,adelay=${ms}|${ms},pan=stereo|c0=c0|c1=c0[v${i}]`);
});
const mix = `${filters.join(";")};${MAIN_VO.map((_, i) => `[v${i}]`).join("")}amix=inputs=${MAIN_VO.length}:normalize=0,volume=1.6[out]`;
execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", mix, "-map", "[out]", "-t", String(TOTAL / FPS), path.join(root, "out/guide-vo.wav")]);
console.log("guide-vo.wav written");
