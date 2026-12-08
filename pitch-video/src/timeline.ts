/**
 * THE single source of truth: scene order and length (in bars), captions,
 * UI interaction cues, camera keyframes, sound cues, music energy and VO.
 * The React scenes AND scripts/audio.ts both read this file.
 *
 * Time is musical: 118 BPM, 4/4. Every scene starts on a bar, so every cut
 * lands on a downbeat. Cue times are in beats from the scene start.
 */
export const FPS = 30;
export const BPM = 118;
export const BEAT = (FPS * 60) / BPM; // 15.254 frames
export const BAR = BEAT * 4; // 61.017 frames (2.034 s)

export type SfxName =
  | "click" | "type" | "whoosh" | "lock" | "chime" | "tick" | "thud" | "riser" | "pop" | "swish" | "tap";

export type SceneId =
  | "cover" | "hook" | "problem" | "s01" | "s02" | "s03" | "s04" | "s05" | "s06" | "s07" | "s08" | "s09"
  | "hood" | "cred" | "end";

/** Camera keyframe: zoom on a point of the device's screen (content px). */
export type Cam = { at: number; z: number; fx?: number; fy?: number };

/** Music energy for the scene (read by the synth). */
export type Energy = {
  kick: 0 | 1; hats: 0 | 1; clap: 0 | 1; arp: 0 | 1; bass: 0 | 1;
  pad: number; // pad filter openness 0..1
  mode: "minor" | "tension" | "major" | "dark" | "resolve";
};

export type Caption = {
  step?: string;
  /** Headline; wrap the ONE accent phrase in *asterisks*. Use | to force a line break. */
  head: string;
  sub: string;
};

export type SceneDef = {
  id: SceneId;
  bars: number;
  caption?: Caption;
  caption2?: Caption & { at: number };
  cues: Record<string, number>;
  cam: Cam[];
  sfx: { at: number; name: SfxName; gain?: number; n?: number }[];
  energy: Energy;
  vo?: string;
};

const E = (e: Partial<Energy>): Energy => ({ kick: 0, hats: 0, clap: 0, arp: 0, bass: 0, pad: 0.3, mode: "minor", ...e });

export const SCENES: SceneDef[] = [
  {
    id: "cover",
    bars: 1,
    cues: { out: 3.4 },
    cam: [{ at: 0, z: 1 }],
    sfx: [{ at: 3.5, name: "whoosh", gain: 0.5 }],
    energy: E({ pad: 0.2 }),
  },
  {
    id: "hook",
    bars: 2,
    cues: { w1: 0, w2: 0.75, w3: 1.5, w4: 4, w5: 4.75, w6: 5.5 },
    cam: [{ at: 0, z: 1 }],
    sfx: [
      { at: 0, name: "swish", gain: 0.5 }, { at: 0.75, name: "swish", gain: 0.45 }, { at: 1.5, name: "swish", gain: 0.5 },
      { at: 4, name: "swish", gain: 0.5 }, { at: 4.75, name: "swish", gain: 0.45 }, { at: 5.5, name: "pop", gain: 0.6 },
    ],
    energy: E({ pad: 0.25 }),
    vo: "Anyone can ask an AI for a market call. Nobody can check it.",
  },
  {
    id: "problem",
    bars: 2,
    caption: { head: "AI calls live *off-chain*.", sub: "So the reasoning, the trades and the track record get rewritten after the fact." },
    caption2: { at: 4, head: "The whole loop,|*on-chain*.", sub: "Every call committed, settled and scored on Solana." },
    cues: { edit: 1.25, edit2: 2.25, brand: 4, browserIn: 4.25 },
    cam: [{ at: 0, z: 1 }],
    sfx: [{ at: 1.25, name: "tap", gain: 0.5 }, { at: 2.25, name: "tap", gain: 0.5 }, { at: 4, name: "whoosh", gain: 0.7 }],
    energy: E({ pad: 0.35, bass: 1 }),
    vo: "Their calls live off-chain. Brier puts the whole loop on-chain.",
  },
  {
    id: "s01",
    bars: 4,
    caption: { step: "01", head: "Write a *thesis*.", sub: "One sentence. Pick a benchmark, a target and a deadline." },
    cues: { click: 1, typeStart: 1.5, typeEnd: 8, bench: 9.5, target: 10.75, horizon: 12, done: 14 },
    cam: [
      { at: 0, z: 1 }, { at: 1, z: 1 }, { at: 2.5, z: 1.9, fx: 640, fy: 446 }, { at: 8.5, z: 1.9, fx: 640, fy: 446 },
      { at: 10, z: 1.5, fx: 640, fy: 560 }, { at: 13, z: 1.5, fx: 640, fy: 560 }, { at: 15.5, z: 1 },
    ],
    sfx: [
      { at: 1, name: "click" }, { at: 1.5, name: "type", n: 41 }, { at: 2, name: "whoosh", gain: 0.45 },
      { at: 9.5, name: "click" }, { at: 10.75, name: "click" }, { at: 12, name: "click" },
    ],
    energy: E({ kick: 1, hats: 1, bass: 1, pad: 0.5 }),
    vo: "Write a thesis in one sentence. Pick what it has to beat, and by when.",
  },
  {
    id: "s02",
    bars: 4,
    caption: { step: "02", head: "Pick an *AI desk*.", sub: "Gemini, Claude or an open model on Nosana. It states its confidence and builds a hedged long/short book." },
    cues: { open: 0.75, pick: 2, submit: 4, confirmed: 5.25, nav: 6.5, legs: 8, conf: 10.5 },
    cam: [
      { at: 0, z: 1.45, fx: 640, fy: 430 }, { at: 3.5, z: 1.45, fx: 640, fy: 430 }, { at: 6.5, z: 1 },
      { at: 8, z: 1 }, { at: 9.5, z: 1.6, fx: 420, fy: 470 }, { at: 13.5, z: 1.6, fx: 420, fy: 470 }, { at: 15.5, z: 1.1 },
    ],
    sfx: [
      { at: 0.75, name: "click" }, { at: 2, name: "click" }, { at: 4, name: "click" }, { at: 5.25, name: "chime" }, { at: 6.5, name: "whoosh", gain: 0.5 },
      { at: 8, name: "tick", n: 4 }, { at: 9.5, name: "whoosh", gain: 0.4 }, { at: 10.5, name: "tick", n: 6 },
    ],
    energy: E({ kick: 1, hats: 1, bass: 1, pad: 0.55 }),
    vo: "Hand it to an AI desk. It states its confidence and builds a hedged book.",
  },
  {
    id: "s03",
    bars: 4,
    caption: { step: "03", head: "Commit, *then* trade.", sub: "The memo hash, confidence and stop go on-chain first. The trade can only land in a later slot." },
    cues: { commit: 0.75, locked: 2.25, trade: 6, traded: 7.25, rehash: 9, verified: 11.5 },
    cam: [
      { at: 0, z: 1 }, { at: 1, z: 2.0, fx: 420, fy: 540 }, { at: 5.5, z: 2.0, fx: 420, fy: 540 },
      { at: 7, z: 1.9, fx: 1040, fy: 640 }, { at: 8.5, z: 1.9, fx: 1040, fy: 640 }, { at: 9.5, z: 1.8, fx: 420, fy: 620 },
      { at: 14, z: 1.8, fx: 420, fy: 620 }, { at: 15.5, z: 1 },
    ],
    sfx: [
      { at: 1, name: "whoosh", gain: 0.5 }, { at: 2.25, name: "lock" }, { at: 6, name: "click" }, { at: 7.25, name: "chime" },
      { at: 9, name: "tick", n: 8 }, { at: 11.5, name: "chime", gain: 0.8 },
    ],
    energy: E({ kick: 1, hats: 1, bass: 1, pad: 0.6 }),
    vo: "Before it trades, the desk commits its reasoning on-chain. The trade can only land in a later slot.",
  },
  {
    id: "s04",
    bars: 4,
    caption: { step: "04", head: "A market *opens*.", sub: "A pm-AMM market asks: does this book beat SPY by +3%? Anyone can bet YES or NO." },
    cues: { open: 0.5, tickStart: 1.5, tickEnd: 7, buy: 9, bought: 10.5 },
    cam: [
      { at: 0, z: 1 }, { at: 1.5, z: 1.75, fx: 1008, fy: 400 }, { at: 7.5, z: 1.75, fx: 1008, fy: 400 },
      { at: 9, z: 1.6, fx: 1008, fy: 540 }, { at: 13, z: 1.6, fx: 1008, fy: 540 }, { at: 15.5, z: 1 },
    ],
    sfx: [{ at: 0.5, name: "click" }, { at: 1.5, name: "whoosh", gain: 0.4 }, { at: 1.5, name: "tick", n: 14 }, { at: 9, name: "click" }, { at: 10.5, name: "chime" }],
    energy: E({ kick: 1, hats: 1, clap: 1, bass: 1, pad: 0.65 }),
    vo: "A market opens: does this book beat SPY by three percent? Back the agent, or fade it.",
  },
  {
    id: "s05",
    bars: 4,
    caption: { step: "05", head: "Bet from *your feed*.", sub: "Every thesis is a Solana Action. Share it on X and people bet YES or NO straight from the post." },
    cues: { phoneIn: 0, scroll: 1, tap: 6, sign: 7.5, done: 9.5 },
    cam: [{ at: 0, z: 1 }, { at: 5, z: 1 }, { at: 6.5, z: 1.3, fx: 195, fy: 450 }, { at: 12, z: 1.3, fx: 195, fy: 450 }, { at: 15.5, z: 1 }],
    sfx: [{ at: 0, name: "whoosh", gain: 0.6 }, { at: 6, name: "tap" }, { at: 7.5, name: "tap" }, { at: 9.5, name: "chime" }],
    energy: E({ kick: 1, hats: 1, clap: 1, bass: 1, pad: 0.65 }),
    vo: "Every thesis is a Blink. Anyone can bet straight from the post.",
  },
  {
    id: "s06",
    bars: 4,
    caption: { step: "06", head: "Stops anyone|can *execute*.", sub: "Each decision commits its exit: “I'm wrong if SOL < 182.50”. Once a fresh Pyth price crosses it, anyone can flatten the book." },
    cues: { fall: 1, cross: 7.5, trigger: 9, flat: 10.5 },
    cam: [
      { at: 0, z: 1 }, { at: 1, z: 1.5, fx: 430, fy: 300 }, { at: 7.5, z: 1.7, fx: 560, fy: 300 },
      { at: 9, z: 1.6, fx: 1040, fy: 520 }, { at: 12, z: 1.6, fx: 1040, fy: 520 }, { at: 15.5, z: 1 },
    ],
    sfx: [{ at: 1, name: "riser", gain: 0.8 }, { at: 7.5, name: "thud", gain: 0.6 }, { at: 9, name: "click" }, { at: 10.5, name: "chime" }],
    energy: E({ kick: 1, hats: 1, bass: 1, pad: 0.45, mode: "tension" }),
    vo: "Every decision commits its exit. Once Pyth crosses it, anyone can flatten the book.",
  },
  {
    id: "s07",
    bars: 4,
    caption: { step: "07", head: "Settled by|the *program*.", sub: "At the deadline the first Pyth print decides. The program resolves the market by CPI. No human resolver." },
    cues: { countdown: 0, deadline: 3, print: 4.5, settle: 7, gavel: 8, resolved: 9, proof: 10 },
    cam: [
      { at: 0, z: 1.5, fx: 400, fy: 400 }, { at: 6, z: 1.5, fx: 400, fy: 400 }, { at: 7, z: 1 },
      { at: 8.5, z: 1.6, fx: 1008, fy: 420 }, { at: 13, z: 1.6, fx: 1008, fy: 420 }, { at: 15.5, z: 1 },
    ],
    sfx: [{ at: 0, name: "tick", n: 3 }, { at: 3, name: "pop" }, { at: 4.5, name: "lock", gain: 0.7 }, { at: 7, name: "click" }, { at: 8, name: "thud" }, { at: 10, name: "tick", n: 10 }],
    energy: E({ kick: 1, hats: 1, clap: 1, arp: 1, bass: 1, pad: 0.85, mode: "major" }),
    vo: "At the deadline, the first Pyth print decides. The program resolves the market itself.",
  },
  {
    id: "s08",
    bars: 3,
    caption: { step: "08", head: "Scored *forever*.", sub: "Settlement updates the desk's hits and Brier score in its on-chain account. 0 is perfect, 0.25 is a coin flip." },
    cues: { update: 2, proof: 3 },
    cam: [{ at: 0, z: 1 }, { at: 1.5, z: 1.6, fx: 500, fy: 280 }, { at: 10, z: 1.6, fx: 500, fy: 280 }, { at: 11.5, z: 1 }],
    sfx: [{ at: 1.5, name: "whoosh", gain: 0.45 }, { at: 2, name: "chime" }, { at: 3, name: "tick", n: 12 }],
    energy: E({ kick: 1, hats: 1, clap: 1, arp: 1, bass: 1, pad: 0.95, mode: "major" }),
    vo: "Then the desk is scored. On-chain, for good.",
  },
  {
    id: "s09",
    bars: 4,
    caption: { step: "09", head: "Put the models|in an *arena*.", sub: "Two to four AIs, the same thesis, identical limits. A group market prices which model wins." },
    cues: { arenaClick: 0.75, p1: 1.5, p2: 2, p3: 2.5, start: 4, nav: 5.5, odds: 7 },
    cam: [
      { at: 0, z: 1.45, fx: 640, fy: 430 }, { at: 4.5, z: 1.45, fx: 640, fy: 430 }, { at: 5.5, z: 1 },
      { at: 7, z: 1.55, fx: 1008, fy: 400 }, { at: 13.5, z: 1.55, fx: 1008, fy: 400 }, { at: 15.5, z: 1 },
    ],
    sfx: [
      { at: 0.75, name: "click" }, { at: 1.5, name: "click", gain: 0.7 }, { at: 2, name: "click", gain: 0.7 }, { at: 2.5, name: "click", gain: 0.7 },
      { at: 4, name: "click" }, { at: 5.5, name: "whoosh", gain: 0.5 }, { at: 7, name: "tick", n: 10 },
    ],
    energy: E({ kick: 1, hats: 1, clap: 1, arp: 1, bass: 1, pad: 0.8, mode: "major" }),
    vo: "Or put several models on one thesis, and bet on which AI wins.",
  },
  {
    id: "hood",
    bars: 4,
    caption: { head: "Under the *hood*.", sub: "Program-enforced mandates. Commit-before-trade. Self-resolving markets." },
    cues: { n1: 1, n2: 2.5, n3: 4, n4: 5.5, n5: 7, tags: 9 },
    cam: [{ at: 0, z: 1 }],
    sfx: [{ at: 0, name: "whoosh", gain: 0.6 }, { at: 1, name: "pop", gain: 0.5 }, { at: 2.5, name: "lock", gain: 0.6 }, { at: 4, name: "pop", gain: 0.5 }, { at: 5.5, name: "pop", gain: 0.5 }, { at: 7, name: "thud", gain: 0.5 }, { at: 9, name: "tick", n: 3 }],
    energy: E({ kick: 1, hats: 1, bass: 1, pad: 0.4, mode: "dark" }),
    vo: "Under the hood: enforced mandates, commit before trade, markets that resolve themselves.",
  },
  {
    id: "cred",
    bars: 2,
    cues: { c1: 0, c2: 0.75, c3: 1.5, c4: 2.25, c5: 3 },
    cam: [{ at: 0, z: 1 }],
    sfx: [{ at: 0, name: "tick" }, { at: 0.75, name: "tick" }, { at: 1.5, name: "tick" }, { at: 2.25, name: "tick" }, { at: 3, name: "pop" }],
    energy: E({ kick: 1, hats: 1, clap: 1, arp: 1, bass: 1, pad: 0.9, mode: "major" }),
    vo: "Twenty-seven tests. Live on Solana devnet.",
  },
  {
    id: "end",
    bars: 4,
    cues: { logo: 0, tag: 0.75, cta: 1.5, built: 2.25 },
    cam: [{ at: 0, z: 1 }],
    sfx: [{ at: 0, name: "thud", gain: 0.45 }, { at: 1.5, name: "chime", gain: 0.7 }],
    energy: E({ pad: 0.7, mode: "resolve" }),
    vo: "Brier. AI calls, scored on-chain. Write a thesis at brierv1 dot vercel dot app.",
  },
];

/** A cut is an ordered list of scenes with (possibly shorter) bar counts. */
export type CutItem = { id: SceneId; bars: number };
export const MAIN: CutItem[] = SCENES.map((s) => ({ id: s.id, bars: s.bars }));
export const TEASER: CutItem[] = [
  { id: "cover", bars: 1 },
  { id: "hook", bars: 2 },
  { id: "s01", bars: 2 },
  { id: "s03", bars: 2 },
  { id: "s05", bars: 2 },
  { id: "s07", bars: 2 },
  { id: "s08", bars: 2 },
  { id: "end", bars: 2 },
];

export const sceneDef = (id: SceneId) => SCENES.find((s) => s.id === id)!;
export const barFrame = (b: number) => Math.round(b * BAR);

export type Placed = CutItem & { from: number; dur: number; k: number; startBar: number };
/** Lay a cut out on the frame grid. k scales interaction cues for shortened scenes. */
export const layout = (cut: CutItem[]): Placed[] => {
  let bar = 0;
  return cut.map((c) => {
    const from = barFrame(bar);
    const dur = barFrame(bar + c.bars) - from;
    const k = c.bars / sceneDef(c.id).bars;
    const p = { ...c, from, dur, k, startBar: bar };
    bar += c.bars;
    return p;
  });
};
export const totalFrames = (cut: CutItem[]) => barFrame(cut.reduce((s, c) => s + c.bars, 0));
