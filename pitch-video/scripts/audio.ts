/**
 * Soundtrack + UI sound design, written in code from src/timeline.ts.
 * 118 BPM, every scene starts on a bar, energy per scene from the timeline.
 * Writes public/audio/{main,teaser}.wav (mix) and out/stems/*.wav.
 *
 *   npx tsx scripts/audio.ts
 */
import fs from "node:fs";
import path from "node:path";
import { BPM, MAIN, TEASER, layout, sceneDef, totalFrames, FPS, type CutItem, type Energy, type SfxName } from "../src/timeline";

const SR = 48_000;
const BEAT_S = 60 / BPM;
const BAR_S = BEAT_S * 4;

/* ---------------------------------------------------------------- helpers */
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const noise = () => rnd() * 2 - 1;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const lpA = (fc: number) => 1 - Math.exp((-2 * Math.PI * fc) / SR);

class Buf {
  L: Float32Array;
  R: Float32Array;
  constructor(public n: number) {
    this.L = new Float32Array(n);
    this.R = new Float32Array(n);
  }
  add(i: number, v: number, pan = 0) {
    if (i < 0 || i >= this.n) return;
    this.L[i] += v * Math.cos(((pan + 1) * Math.PI) / 4) * 1.414;
    this.R[i] += v * Math.sin(((pan + 1) * Math.PI) / 4) * 1.414;
  }
}

/* ---------------------------------------------------------------- harmony */
// MIDI roots + chord tones per mode (one chord per bar, 4-bar loops).
const CH: Record<Energy["mode"], number[][]> = {
  minor: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], // Am F C G
  tension: [[57, 60, 64], [58, 62, 65], [57, 60, 64], [52, 56, 59]], // Am Bb Am E
  major: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]], // C G Am F
  dark: [[57, 60, 64], [52, 55, 59], [53, 57, 60], [52, 56, 59]], // Am Em F E
  resolve: [[53, 57, 60], [55, 59, 62], [48, 52, 55], [48, 52, 55]], // F G C C
};

/* ---------------------------------------------------------------- drums */
const kick = (b: Buf, t0: number, g: number) => {
  const i0 = Math.round(t0 * SR);
  let ph = 0;
  for (let i = 0; i < SR * 0.42; i++) {
    const t = i / SR;
    const f = 45 + 95 * Math.exp(-t * 28);
    ph += (2 * Math.PI * f) / SR;
    const env = Math.exp(-t * 7.5);
    const click = i < 90 ? noise() * 0.25 * (1 - i / 90) : 0;
    b.add(i0 + i, g * (Math.tanh(Math.sin(ph) * 1.6) * env + click));
  }
};
const hat = (b: Buf, t0: number, g: number, open = false) => {
  const i0 = Math.round(t0 * SR);
  let hp = 0, prev = 0;
  const len = open ? 0.18 : 0.045;
  for (let i = 0; i < SR * len; i++) {
    const x = noise();
    hp = 0.86 * (hp + x - prev);
    prev = x;
    b.add(i0 + i, g * hp * Math.exp((-i / SR) * (open ? 18 : 70)), 0.25);
  }
};
const clap = (b: Buf, t0: number, g: number) => {
  const i0 = Math.round(t0 * SR);
  let bp1 = 0, bp2 = 0;
  for (let i = 0; i < SR * 0.25; i++) {
    const t = i / SR;
    const burst = t < 0.03 ? (Math.floor(t / 0.009) % 2 === 0 ? 1 : 0.5) : 1;
    const x = noise() * burst;
    bp1 += lpA(1900) * (x - bp1);
    bp2 += lpA(900) * (bp1 - bp2);
    b.add(i0 + i, g * (bp1 - bp2) * 2.4 * Math.exp(-t * 16), -0.1);
  }
};

/* ---------------------------------------------------------------- tonal */
const saw = (ph: number) => 2 * (ph - Math.floor(ph + 0.5));

/** Render one bar of pad + bass + arp with sidechain from the kick grid. */
const tonalBar = (pad: Buf, bass: Buf, arp: Buf, t0: number, chord: number[], e: Energy, nextChord: number[]) => {
  const i0 = Math.round(t0 * SR);
  const n = Math.round(BAR_S * SR);
  // --- pad: detuned saws through a one-pole LP; cutoff from energy
  const fc = 380 + 2600 * e.pad * e.pad;
  const a = lpA(fc);
  const voices = chord.flatMap((m) => [m, m + 12]).flatMap((m) => [-0.09, 0, 0.08].map((d) => mtof(m + d)));
  const phs = voices.map(() => rnd());
  let yl = 0, yr = 0, yl2 = 0, yr2 = 0;
  for (let i = 0; i < n; i++) {
    let l = 0, r = 0;
    voices.forEach((f, v) => {
      phs[v] = (phs[v] + f / SR) % 1;
      const s = saw(phs[v]);
      if (v % 3 === 0) l += s; else if (v % 3 === 2) r += s; else { l += s * 0.7; r += s * 0.7; }
    });
    yl += a * (l - yl); yl2 += a * (yl - yl2);
    yr += a * (r - yr); yr2 += a * (yr - yr2);
    // gentle swell at each bar + sidechain pump when the kick plays
    const beatPos = (i / SR / BEAT_S) % 1;
    const duck = e.kick ? 0.45 + 0.55 * Math.min(1, beatPos * 3.2) : 1;
    const env = Math.min(1, i / (SR * 0.08));
    const g = 0.034 * duck * env;
    pad.L[i0 + i] += yl2 * g;
    pad.R[i0 + i] += yr2 * g;
  }
  // --- bass: root on 8ths (off-beat pushes), sine + soft saturation
  if (e.bass) {
    const root = chord[0] - 24;
    for (let s = 0; s < 8; s++) {
      const st = s * (BEAT_S / 2);
      const isOff = s % 2 === 1;
      const m = s === 7 && nextChord[0] !== chord[0] ? root + (nextChord[0] - chord[0] > 0 ? 2 : -1) : root;
      const f = mtof(m);
      const len = BEAT_S / 2 - 0.02;
      let ph = 0;
      let y = 0;
      for (let i = 0; i < SR * len; i++) {
        const t = i / SR;
        ph = (ph + f / SR) % 1;
        const raw = Math.sin(2 * Math.PI * ph) + 0.35 * saw(ph);
        y += lpA(500) * (raw - y);
        const env = Math.min(1, t * 200) * Math.exp(-t * (isOff ? 3 : 6)) * (isOff ? 1 : 0.55);
        bass.add(i0 + Math.round(st * SR) + i, Math.tanh(y * 1.4) * env * 0.16);
      }
    }
  }
  // --- arp: 16ths over chord tones, plucked
  if (e.arp) {
    const notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 24];
    for (let s = 0; s < 16; s++) {
      const m = notes[(s * 3) % 4] + (s % 8 === 7 ? 12 : 0);
      const f = mtof(m);
      const st = Math.round((t0 + s * (BEAT_S / 4)) * SR);
      for (let i = 0; i < SR * 0.2; i++) {
        const t = i / SR;
        const v = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 22) * 0.05;
        arp.add(st + i, v, s % 2 ? 0.4 : -0.4);
      }
    }
  }
};

/* ---------------------------------------------------------------- sfx */
const sfx = (b: Buf, name: SfxName, t0: number, g: number, opts: { len?: number } = {}) => {
  const i0 = Math.round(t0 * SR);
  const put = (len: number, fn: (t: number) => number, pan = 0) => {
    for (let i = 0; i < SR * len; i++) b.add(i0 + i, fn(i / SR) * g, pan);
  };
  switch (name) {
    case "click":
      put(0.05, (t) => (t < 0.003 ? noise() * 0.5 : 0) + Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t * 160) * 0.45 + Math.sin(2 * Math.PI * 900 * t) * Math.exp(-t * 90) * 0.25);
      break;
    case "tap":
      put(0.06, (t) => Math.sin(2 * Math.PI * (1500 - 700 * t * 10) * t) * Math.exp(-t * 90) * 0.4);
      break;
    case "type": {
      const f = 2200 + rnd() * 1600;
      put(0.03, (t) => ((t < 0.004 ? noise() * 0.4 : 0) + Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 260) * 0.25), (rnd() - 0.5) * 0.4);
      break;
    }
    case "tick":
      put(0.025, (t) => Math.sin(2 * Math.PI * 4200 * t) * Math.exp(-t * 300) * 0.3, 0.2);
      break;
    case "pop":
      put(0.12, (t) => Math.sin(2 * Math.PI * (300 + 700 * Math.exp(-t * 40)) * t) * Math.exp(-t * 30) * 0.5);
      break;
    case "lock":
      put(0.3, (t) => {
        const c1 = t < 0.04 ? Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 120) : 0;
        const t2 = t - 0.07;
        const c2 = t2 > 0 ? Math.sin(2 * Math.PI * 1200 * t2) * Math.exp(-t2 * 80) : 0;
        const body = Math.sin(2 * Math.PI * 110 * t) * Math.exp(-t * 14) * 0.6;
        return (c1 * 0.4 + c2 * 0.5 + body) * 0.7;
      });
      break;
    case "chime":
      put(1.6, (t) =>
        [1, 1.5, 2, 3].reduce((s, h, k) => s + Math.sin(2 * Math.PI * 880 * h * t) * Math.exp(-t * (2.5 + k * 1.8)) / (k + 1), 0) * 0.22 * Math.min(1, t * 400),
      );
      break;
    case "thud":
      put(0.7, (t) => Math.sin(2 * Math.PI * (40 + 60 * Math.exp(-t * 18)) * t) * Math.exp(-t * 5) * 0.9 + (t < 0.02 ? noise() * 0.3 : 0));
      break;
    case "whoosh":
    case "swish": {
      const len = name === "whoosh" ? 0.75 : 0.3;
      let y1 = 0, y2 = 0;
      for (let i = 0; i < SR * len; i++) {
        const t = i / SR;
        const x = t / len;
        const fc = 300 + 4200 * Math.sin(Math.PI * x);
        y1 += lpA(fc) * (noise() - y1);
        y2 += lpA(fc * 0.5) * (y1 - y2);
        b.add(i0 + i, (y1 - y2) * Math.pow(Math.sin(Math.PI * x), 1.6) * g * 1.1, (x - 0.5) * 1.2);
      }
      break;
    }
    case "riser": {
      const len = opts.len ?? BEAT_S * 6;
      let y = 0;
      for (let i = 0; i < SR * len; i++) {
        const t = i / SR;
        const x = t / len;
        y += lpA(200 + 6000 * x * x) * (noise() - y);
        const tone = Math.sin(2 * Math.PI * (110 + 330 * x * x) * t) * 0.25;
        b.add(i0 + i, (y * 0.6 + tone) * x * x * g * 0.6, Math.sin(t * 3) * 0.3);
      }
      break;
    }
  }
};

/* ---------------------------------------------------------------- render a cut */
const writeWav = (file: string, b: Buf) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const data = Buffer.alloc(b.n * 4);
  for (let i = 0; i < b.n; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b.L[i])) * 32767), i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b.R[i])) * 32767), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
};

const render = (cut: CutItem[], name: string) => {
  seed = 7;
  const dur = totalFrames(cut) / FPS + 1.2; // short tail
  const N = Math.round(dur * SR);
  const drums = new Buf(N), pad = new Buf(N), bass = new Buf(N), arp = new Buf(N), fx = new Buf(N);
  const placed = layout(cut);
  const totalBars = cut.reduce((s, c) => s + c.bars, 0);
  // per-bar energy
  const barE: Energy[] = [];
  placed.forEach((p) => { for (let b = 0; b < p.bars; b++) barE.push(sceneDef(p.id).energy); });

  for (let bar = 0; bar < totalBars; bar++) {
    const e = barE[bar];
    const t0 = bar * BAR_S;
    const chord = CH[e.mode][bar % 4];
    const nxt = CH[(barE[bar + 1] ?? e).mode][(bar + 1) % 4];
    const last = bar === totalBars - 1;
    tonalBar(pad, bass, arp, t0, chord, last ? { ...e, bass: 0 } : e, nxt);
    for (let beat = 0; beat < 4; beat++) {
      const tb = t0 + beat * BEAT_S;
      if (e.kick) kick(drums, tb, 0.62);
      if (e.clap && (beat === 1 || beat === 3)) clap(drums, tb, 0.3);
      if (e.hats) {
        hat(drums, tb + BEAT_S / 2, 0.16, beat === 3);
        if (e.arp) { hat(drums, tb + BEAT_S / 4, 0.06); hat(drums, tb + (3 * BEAT_S) / 4, 0.07); }
      }
    }
    // pre-drop: a short swish into every energy lift
    const ne = barE[bar + 1];
    if (ne && ne.kick && !e.kick) sfx(fx, "riser", t0, 0.5, { len: BAR_S });
  }
  // the last chord rings out
  const lastBar = totalBars - 1;
  tonalBar(pad, new Buf(N), new Buf(N), lastBar * BAR_S + BAR_S, CH.resolve[2], { ...barE[lastBar], kick: 0, bass: 0, arp: 0, pad: 0.4 }, CH.resolve[2]);
  kick(drums, 0, 0); // keep rnd stable

  // UI sound design from the timeline cues
  placed.forEach((p) => {
    const d = sceneDef(p.id);
    const s0 = p.from / FPS;
    d.sfx.forEach((x) => {
      const n = x.n ?? 1;
      const step = (x.name === "type" ? 0.16 : 0.25) * p.k;
      for (let j = 0; j < n; j++) {
        const at = s0 + (x.at * p.k + j * step) * BEAT_S + (x.name === "type" ? (rnd() - 0.5) * 0.02 : 0);
        if (at >= s0 + p.dur / FPS) break;
        sfx(fx, x.name, at, (x.gain ?? 1) * 0.42 * (x.name === "type" ? 0.7 : 1), x.name === "riser" ? { len: Math.min(6 * BEAT_S * p.k, p.dur / FPS - x.at * p.k * BEAT_S) } : {});
      }
    });
  });

  // fade: final bar down to silence, music tail
  const fadeStart = (totalFrames(cut) / FPS) - BAR_S * 0.5;
  const mix = new Buf(N);
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const f = t < fadeStart ? 1 : Math.max(0, 1 - (t - fadeStart) / (dur - fadeStart));
    const fadeIn = Math.min(1, t / 0.25);
    for (const ch of ["L", "R"] as const) {
      const music = (drums[ch][i] + pad[ch][i] * 1.0 + bass[ch][i] + arp[ch][i]) * 0.78;
      mix[ch][i] = Math.tanh((music + fx[ch][i] * 0.85) * 1.15) * 0.85 * f * fadeIn;
    }
  }
  // normalize to −1 dBFS peak
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(mix.L[i]), Math.abs(mix.R[i]));
  const gN = 0.891 / (peak || 1);
  for (let i = 0; i < N; i++) { mix.L[i] *= gN; mix.R[i] *= gN; }

  writeWav(`public/audio/${name}.wav`, mix);
  const stem = (b: Buf, s: string) => writeWav(`out/stems/${name}-${s}.wav`, b);
  stem(drums, "drums"); stem(pad, "pad"); stem(bass, "bass"); stem(arp, "arp"); stem(fx, "sfx");
  console.log(`${name}: ${dur.toFixed(2)} s, ${totalBars} bars, peak ${peak.toFixed(2)} → normalized`);
};

render(MAIN, "main");
render(TEASER, "teaser");
