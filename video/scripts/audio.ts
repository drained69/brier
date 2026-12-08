/**
 * Soundtrack for the technical video, written in code from src/timeline.ts:
 * a 100 BPM bed (pad, bass, soft drums) that ducks under every voice-over line,
 * plus the UI sound effects cued in the timeline. Leaves room for a narrator.
 *
 *   npx tsx scripts/audio.ts   -> public/audio/bed.wav, out/music-only.wav
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BPM, FPS, MAIN_SFX, MAIN_VO, TIMELINE, TOTAL, type SfxKind } from "../src/timeline";

const SR = 48_000;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const N = Math.ceil((TOTAL / FPS) * SR) + SR;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Buf {
  L = new Float32Array(N);
  R = new Float32Array(N);
  add(i: number, v: number, pan = 0) {
    if (i < 0 || i >= N) return;
    this.L[i] += v * (1 - Math.max(0, pan));
    this.R[i] += v * (1 + Math.min(0, pan));
  }
}
const music = new Buf();
const sfx = new Buf();

// ---------------------------------------------------------------- harmony per scene
const LIGHT = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]]; // Am7 Fmaj7 Cmaj7 G
const DARK = [[57, 60, 64, 67], [52, 55, 59, 62], [53, 57, 60, 64], [52, 56, 59, 62]]; // Am7 Em7 Fmaj7 E7
const END = [[53, 57, 60, 64], [55, 59, 62, 65], [48, 52, 55, 59], [48, 52, 55, 59]];

function pad(t0: number, dur: number, notes: number[], g: number) {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR);
  let lp = 0;
  const phs = notes.flatMap(() => [0, 0]);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.35) * Math.min(1, (dur - t) / 0.5);
    let v = 0;
    notes.forEach((m, k) => {
      for (const [d, j] of [[-0.06, 0], [0.06, 1]] as const) {
        const ph = (phs[k * 2 + j] += (mtof(m + d) * 2 * Math.PI) / SR);
        v += Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph);
      }
    });
    lp += 0.08 * (v - lp);
    music.add(i0 + i, (g * env * lp) / notes.length, 0);
  }
}
function bass(t0: number, dur: number, m: number, g: number) {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (mtof(m - 24) * 2 * Math.PI) / SR;
    const env = Math.min(1, t / 0.02) * Math.exp(-t * 1.8) * Math.min(1, (dur - t) / 0.05);
    music.add(i0 + i, g * env * Math.tanh(1.5 * Math.sin(ph)));
  }
}
function kick(t0: number, g: number) {
  const i0 = Math.round(t0 * SR);
  let ph = 0;
  for (let i = 0; i < SR * 0.35; i++) {
    const t = i / SR;
    ph += ((45 + 80 * Math.exp(-t * 30)) * 2 * Math.PI) / SR;
    music.add(i0 + i, g * Math.sin(ph) * Math.exp(-t * 9));
  }
}
function hat(t0: number, g: number, pan: number) {
  const i0 = Math.round(t0 * SR);
  let prev = 0;
  for (let i = 0; i < SR * 0.05; i++) {
    const x = rnd();
    const hp = x - prev;
    prev = x;
    music.add(i0 + i, g * hp * Math.exp(-(i / SR) * 70), pan);
  }
}
function pluck(t0: number, m: number, g: number, pan: number) {
  const i0 = Math.round(t0 * SR);
  let ph = 0;
  for (let i = 0; i < SR * 0.6; i++) {
    const t = i / SR;
    ph += (mtof(m) * 2 * Math.PI) / SR;
    music.add(i0 + i, g * Math.exp(-t * 6) * (Math.sin(ph) + 0.3 * Math.sin(2 * ph)), pan);
  }
}

for (const sc of TIMELINE) {
  const t0 = sc.from / FPS;
  const prog = sc.id === "end" ? END : sc.mode === "dark" ? DARK : LIGHT;
  const drums = !["intro", "end", "next"].includes(sc.id);
  const arp = ["pmamm", "arena", "tests", "settle"].includes(sc.id);
  for (let bar = 0; bar < sc.bars; bar++) {
    const tb = t0 + bar * BAR;
    const ch = prog[bar % 4];
    const last = sc.id === "end" && bar === sc.bars - 1;
    pad(tb, last ? BAR + 1.6 : BAR + 0.05, ch, 0.11);
    bass(tb, BEAT * 2, ch[0], 0.1);
    bass(tb + BEAT * 2.5, BEAT * 1.5, ch[0], 0.07);
    if (drums) {
      kick(tb, 0.32);
      kick(tb + BEAT * 2, 0.26);
      for (let k = 0; k < 8; k++) hat(tb + (k * BEAT) / 2, k % 2 ? 0.05 : 0.025, k % 2 ? 0.3 : -0.3);
    }
    if (arp) for (let k = 0; k < 8; k++) pluck(tb + (k * BEAT) / 2, ch[k % 4] + 12, 0.035, k % 2 ? 0.4 : -0.4);
  }
}

// ---------------------------------------------------------------- sound effects
function tone(t0: number, f0: number, f1: number, dur: number, g: number, decay = 8) {
  const i0 = Math.round(t0 * SR);
  let ph = 0;
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    ph += ((f0 + (f1 - f0) * (t / dur)) * 2 * Math.PI) / SR;
    sfx.add(i0 + i, g * Math.sin(ph) * Math.exp(-t * decay) * Math.min(1, t / 0.004));
  }
}
function noiseBurst(t0: number, dur: number, g: number, bright: number) {
  const i0 = Math.round(t0 * SR);
  let lp = 0;
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    lp += bright * (rnd() - lp);
    const env = Math.sin(Math.PI * (t / dur)) ** 2;
    sfx.add(i0 + i, g * lp * env);
  }
}
const SFX: Record<SfxKind, (t: number, n?: number, dur?: number) => void> = {
  type: (t, n = 12, dur = 1.2) => { for (let k = 0; k < n; k++) noiseBurst(t + (k * dur) / n + rnd() * 0.012, 0.018, 0.09, 0.5); },
  lock: (t) => { tone(t, 1400, 1300, 0.06, 0.12, 40); tone(t + 0.07, 900, 880, 0.12, 0.14, 25); },
  buzz: (t) => { tone(t, 140, 120, 0.28, 0.16, 6); tone(t, 147, 125, 0.28, 0.1, 6); },
  chime: (t) => { tone(t, 1318, 1318, 0.9, 0.07, 4); tone(t + 0.08, 1760, 1760, 0.9, 0.05, 4); },
  whoosh: (t) => noiseBurst(t, 0.7, 0.16, 0.08),
  tick: (t) => tone(t, 2200, 2000, 0.03, 0.08, 60),
  thud: (t) => tone(t, 90, 50, 0.4, 0.3, 9),
};
for (const x of MAIN_SFX) SFX[x.kind](x.at / FPS, x.n, x.dur);

// ---------------------------------------------------------------- duck the bed under VO, mix
const duck = new Float32Array(N).fill(1);
for (const v of MAIN_VO) {
  const a = Math.round((v.start / FPS - 0.25) * SR), b = Math.round((v.end / FPS + 0.35) * SR);
  for (let i = Math.max(0, a - SR * 0.2); i < Math.min(N, b + SR * 0.4); i++) {
    const k = i < a ? (i - (a - SR * 0.2)) / (SR * 0.2) : i > b ? 1 - (i - b) / (SR * 0.4) : 1;
    duck[i] = Math.min(duck[i], 1 - 0.6 * k); // about -8 dB under speech
  }
}
let sm = 1;
const out = { L: new Float32Array(N), R: new Float32Array(N) };
const raw = { L: new Float32Array(N), R: new Float32Array(N) };
for (let i = 0; i < N; i++) {
  sm += 0.0005 * (duck[i] - sm);
  for (const c of ["L", "R"] as const) {
    raw[c][i] = music[c][i] + sfx[c][i];
    out[c][i] = music[c][i] * sm + sfx[c][i];
  }
}
// fade the very end, normalise to -3 dBFS peak (bed sits well under a voice)
const fadeN = SR * 1.2;
const norm = (b: { L: Float32Array; R: Float32Array }) => {
  for (let i = N - fadeN; i < N; i++) { const k = (N - i) / fadeN; b.L[i] *= k; b.R[i] *= k; }
  let pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(b.L[i]), Math.abs(b.R[i]));
  const g = 0.7 / pk;
  for (let i = 0; i < N; i++) { b.L[i] = Math.tanh(b.L[i] * g); b.R[i] = Math.tanh(b.R[i] * g); }
};
function writeWav(file: string, b: { L: Float32Array; R: Float32Array }) {
  const data = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b.L[i])) * 32767), i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b.R[i])) * 32767), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
const root = path.join(import.meta.dirname, "..");
norm(out);
norm(raw);
writeWav(path.join(root, "public/audio/bed.wav"), out);
writeWav(path.join(root, "out/music-and-sfx-unducked.wav"), raw);
console.log(`bed: ${(N / SR).toFixed(1)} s, ${MAIN_VO.length} VO windows ducked, ${MAIN_SFX.length} sfx`);

// ---------------------------------------------------------------- narration (public/audio/vo, from scripts/vo_fit.py)
const voDir = path.join(root, "public/audio/vo");
const voFiles = fs.existsSync(voDir) ? fs.readdirSync(voDir).filter((f) => /^\d\d\.wav$/.test(f)).sort() : [];
if (voFiles.length === MAIN_VO.length) {
  const voice = { L: new Float32Array(N), R: new Float32Array(N) };
  voFiles.forEach((f, i) => {
    const buf = fs.readFileSync(path.join(voDir, f));
    const at = Math.round((MAIN_VO[i].start / FPS) * SR);
    for (let j = 0; 44 + j * 2 + 1 < buf.length; j++) {
      const v = buf.readInt16LE(44 + j * 2) / 32768;
      if (at + j < N) { voice.L[at + j] += v; voice.R[at + j] += v; }
    }
  });
  writeWav(path.join(root, "out/voice-only.wav"), voice);
  // music + sfx under the voice, then loudness-normalise the whole mix for YouTube (-14 LUFS)
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(root, "public/audio/bed.wav"), "-i", path.join(root, "out/voice-only.wav"),
    "-filter_complex", "[0:a]volume=0.5[m];[m][1:a]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[o]",
    "-map", "[o]", "-ac", "2", "-c:a", "pcm_s16le", path.join(root, "public/audio/mix.wav")]);
  console.log(`mix: ${voFiles.length} voice clips placed -> public/audio/mix.wav`);
} else console.log(`mix: skipped (${voFiles.length} voice clips, need ${MAIN_VO.length})`);
