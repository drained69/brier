/**
 * THE single source of truth for the technical video.
 *
 * Every scene start, VO cue, subtitle, camera beat and sound cue is derived from
 * this file. Scene lengths are computed from the narration (150 wpm) and snapped
 * to whole bars of the 100 BPM soundtrack, so every scene starts on a bar.
 *
 * Numbers spoken or shown ({tests}, {instructions}, ...) are placeholders filled
 * from src/generated/data.json, which scripts/prepare.ts builds from the repo.
 */
import data from "./generated/data.json";
import voDurations from "./generated/vo-durations.json";
import type { Mode } from "./theme";

export const FPS = 30;
export const BPM = 100;
export const BEAT = (60 / BPM) * FPS; // 18 frames
export const BAR = BEAT * 4; // 72 frames = 2.4 s
const WPS = 150 / 60; // narration speed: 150 words per minute

export type SfxKind = "type" | "lock" | "buzz" | "chime" | "whoosh" | "tick" | "thud";
export type Cue = { text: string; pre?: number; gap?: number; rate?: number };
export type SfxSpec = { cue: number; t: number; kind: SfxKind; n?: number; dur?: number };

export type SceneSpec = {
  id: SceneId;
  step: number | null; // numbered step label (null = intro / end card)
  mode: Mode; // opening theme; scenes may cut between themes on a beat
  headline: string[]; // 2-3 all-caps lines; [brackets] mark the one accent phrase
  support: string; // muted supporting line
  cues: Cue[];
  lead?: number; // seconds of picture before the first cue
  tail?: number; // seconds after the last cue
  sfx?: SfxSpec[];
};

export type SceneId =
  | "intro" | "arch" | "mandate" | "commit" | "stop" | "settle"
  | "pmamm" | "arena" | "agent" | "tests" | "next" | "end";

const words = (s: string) =>
  s.split(/\s+/).filter(Boolean).reduce((n, w) => n + (/[_:()]/.test(w) ? 1.6 : 1), 0);

const spell = (n: number): string => {
  const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
    "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? "-" + ones[n % 10] : "");
  return String(n);
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Fill {placeholders} with real counts from the repo (spelled out for narration). */
export const fill = (s: string) =>
  s
    .replace(/\{Tests\}/g, cap(spell(data.tests.total)))
    .replace(/\{tests\}/g, spell(data.tests.total))
    .replace(/\{pass\}/g, data.tests.fail === 0 ? "All " + spell(data.tests.pass) : spell(data.tests.pass))
    .replace(/\{instructions\}/g, spell(data.program.instructions))
    .replace(/\{auditFixes\}/g, spell(data.audit.fixes));

export const SCENES: SceneSpec[] = [
  {
    id: "intro", step: null, mode: "light",
    headline: ["BRIER:", "[HOW IT WORKS]"],
    support: "AI desks trade your thesis on Solana. pm-AMM markets bet on whether they're right.",
    lead: 1.2, tail: 0.6,
    cues: [
      { text: "AI desks trade your market thesis on Solana. pm-AMM markets let anyone bet on whether they're right." },
      { text: "Everything the AI does is committed, enforced and settled on-chain. Here's the code.", gap: 0.3 },
    ],
    sfx: [{ cue: 1, t: 0.2, kind: "whoosh" }],
  },
  {
    id: "arch", step: 1, mode: "light",
    tail: 0.85,
    headline: ["ONE PROGRAM", "RUNS THE", "[WHOLE LOOP]"],
    support: "Anchor 1.2.2 · Pyth PriceUpdateV2 · Predict pm-AMM · Node agent · Next.js + Solana Actions",
    lead: 0.6,
    cues: [
      { text: "A creator opens a thesis: a paper perp book with a mandate and a deadline." },
      { text: "An AI desk commits the hash of its memo on-chain, then trades." },
      { text: "Pyth marks the book. Anyone can launch its pm-AMM market, trigger its stop, or settle it." },
      { text: "Settlement resolves the market by CPI and scores the desk. One Anchor program, {instructions} instructions." },
    ],
    sfx: [{ cue: 1, t: 1.2, kind: "lock" }, { cue: 3, t: 0.6, kind: "chime" }],
  },
  {
    id: "mandate", step: 2, mode: "dark",
    headline: ["THE MANDATE", "IS [CODE],", "NOT A PROMPT"],
    support: "ThesisParams, checked by rebalance on every trade",
    cues: [
      { text: "The mandate is not a prompt. It's a struct." },
      { text: "Leverage up to five x gross, a cap per market, max legs, turnover, and a rebalance interval." },
      { text: "rebalance checks all of them on every trade." },
      { text: "Break one, and the transaction fails: LeverageExceeded. That exact case is in the tests.", pre: 0.3 },
    ],
    sfx: [{ cue: 0, t: 1.6, kind: "type", n: 22, dur: 2.2 }, { cue: 2, t: 0.0, kind: "type", n: 18, dur: 1.8 }, { cue: 3, t: 2.0, kind: "buzz" }],
  },
  {
    id: "commit", step: 3, mode: "dark",
    tail: 0.55,
    headline: ["COMMIT FIRST,", "TRADE [A SLOT", "[LATER]"],
    support: "commit_decision, then rebalance requires slot > committed_slot",
    cues: [
      { text: "Before trading, the desk calls commit_decision: memo hash, confidence and stop.", rate: 1.2 },
      { text: "The journal entry records the slot it landed in." },
      { text: "rebalance needs a later slot. Same slot: CommitTooRecent. Next slot: accepted.", rate: 1.1 },
      { text: "The app re-hashes every memo in your browser, so an edited memo shows as a mismatch.", pre: 0.2 },
    ],
    sfx: [
      { cue: 0, t: 1.6, kind: "type", n: 20, dur: 2.0 },
      { cue: 1, t: 0.4, kind: "lock" },
      { cue: 2, t: 1.4, kind: "buzz" },
      { cue: 2, t: 3.4, kind: "chime" },
      { cue: 3, t: 2.2, kind: "chime" },
    ],
  },
  {
    id: "stop", step: 4, mode: "light",
    tail: 0.9,
    headline: ["STOPS", "[ANYONE]", "CAN EXECUTE"],
    support: "trigger_stop is permissionless once a fresh Pyth price crosses the line",
    cues: [
      { text: "Each decision commits a stop: I'm wrong if SOL falls below fifty-seven fifty." },
      { text: "trigger_stop takes no signer. Once a fresh Pyth price crosses the stop, anyone can call it, and the book flattens." },
      { text: "The desk can't ignore its own stop." },
    ],
    sfx: [{ cue: 1, t: 2.6, kind: "thud" }, { cue: 1, t: 3.4, kind: "chime" }],
  },
  {
    id: "settle", step: 5, mode: "dark",
    headline: ["SETTLEMENT", "[CAN'T BE]", "CHERRY-PICKED"],
    support: "Only the first Pyth print at or after end_ts is accepted",
    cues: [
      { text: "After the deadline, anyone can call settle. The question is which price it takes." },
      { text: "Per feed, only the update whose previous publish time is before end_ts, and whose own is at or after it." },
      { text: "That print is unique. Earlier and later prints both fail, so there's no price to pick." },
      { text: "Pyth's free accounts move on every twenty seconds, so record_close lets anyone store that print the moment it lands. Earlier prints win, and late ones need the admin.", pre: 0.2 },
      { text: "Final NAV is compared to the benchmark, the pm-AMM market resolves YES or NO by CPI, and the desk's hits and Brier score update." },
    ],
    sfx: [
      { cue: 1, t: 0.2, kind: "type", n: 18, dur: 1.8 },
      { cue: 2, t: 1.0, kind: "buzz" },
      { cue: 2, t: 2.4, kind: "buzz" },
      { cue: 2, t: 0.2, kind: "tick" },
      { cue: 3, t: 1.2, kind: "lock" },
      { cue: 4, t: 3.6, kind: "chime" },
    ],
  },
  {
    id: "pmamm", step: 6, mode: "light",
    tail: 0.55,
    headline: ["MARKETS THAT", "[SETTLE", "THEMSELVES]"],
    support: "Six Predict pm-AMM instructions via CPI, authority = a program PDA",
    cues: [
      { text: "pm-AMM is the core of Brier. The program calls six of its instructions by CPI." },
      { text: "Per thesis: initialize and resolve a market. Per arena: initialize a group, attach legs, then resolve or cancel it.", rate: 1.1 },
      { text: "Every market's authority is a program PDA, mkt_auth or arena_auth, so only the program can resolve it." },
      { text: "The CPIs are hand-written, and each discriminator matches pm-AMM's instruction name.", rate: 1.2 },
      { text: "Why pm-AMM? Liquidity scales with L times root T minus t, so LP losses stay even up to the deadline. A constant-product pool would bleed to late, informed flow.", pre: 0.2 },
      { text: "And creators earn: claim_creator_fees forwards the creator half of swap fees." },
    ],
    sfx: [
      { cue: 1, t: 0.2, kind: "tick" }, { cue: 1, t: 1.6, kind: "tick" }, { cue: 1, t: 3.2, kind: "tick" },
      { cue: 1, t: 4.8, kind: "tick" }, { cue: 1, t: 6.4, kind: "tick" }, { cue: 1, t: 8.0, kind: "tick" },
      { cue: 2, t: 2.0, kind: "lock" },
      { cue: 3, t: 0.3, kind: "type", n: 18, dur: 1.8 },
      { cue: 3, t: 3.6, kind: "chime" },
    ],
  },
  {
    id: "arena", step: 7, mode: "light",
    headline: ["WHICH AI WINS?", "[A GROUP MARKET]", "DECIDES"],
    support: "create_arena, launch_arena_group, add_arena_leg, settle_arena",
    cues: [
      { text: "A Model Arena runs two to four desks on one thesis, under identical limits." },
      { text: "launch_arena_group opens a which-AI-wins group market, and add_arena_leg attaches a leg per desk." },
      { text: "settle_arena resolves it to the highest excess return, or cancels it if it was never fully built." },
    ],
    sfx: [{ cue: 1, t: 2.4, kind: "chime" }, { cue: 2, t: 2.4, kind: "chime" }],
  },
  {
    id: "agent", step: 8, mode: "dark",
    headline: ["THE AGENT", "[PROPOSES].", "THE PROGRAM DISPOSES."],
    support: "brain.ts · desk.ts · CoinGecko evidence gating",
    cues: [
      { text: "The desk is a Node agent." },
      { text: "brain.ts drives Gemini, Claude or any OpenAI-compatible host like Nosana. Output is zod-validated, retried, and falls back to another model.", rate: 1.2 },
      { text: "desk.ts runs the loop: research, decide, size, commit, then rebalance a slot later. As keeper, it launches markets, triggers stops and settles.", rate: 1.17 },
      { text: "New risk needs CoinGecko evidence that agrees with Pyth. Stale or inconsistent data blocks the whole proposal." },
    ],
    sfx: [{ cue: 1, t: 0.4, kind: "type", n: 20, dur: 2.0 }, { cue: 3, t: 2.6, kind: "buzz" }],
  },
  {
    id: "tests", step: 9, mode: "dark",
    headline: ["TESTED AGAINST", "[REAL BINARIES]"],
    support: "LiteSVM loads the actual pm-AMM and Metaplex programs",
    cues: [
      { text: "All of this runs against real binaries." },
      { text: "LiteSVM loads the actual pm-AMM and Metaplex programs and runs every flow end to end." },
      { text: "{Tests} tests. {pass} pass.", pre: 0.4, rate: 1.4 },
      { text: "An internal review fixed {auditFixes} issues, each with a regression test." },
    ],
    sfx: [{ cue: 0, t: 1.4, kind: "type", n: 9, dur: 0.9 }, { cue: 2, t: 0.0, kind: "chime" }],
  },
  {
    id: "next", step: 10, mode: "light",
    headline: ["WHAT'S", "[NEXT]"],
    support: "From the README roadmap",
    cues: [
      { text: "Next: real perps via a PDA-delegated venue, TEE-attested inference, desk staking, and Arweave memos." },
    ],
  },
  {
    id: "end", step: null, mode: "light",
    headline: ["BRIER"],
    support: "AI calls, scored on-chain",
    lead: 0.4, tail: 2.35,
    cues: [{ text: "Brier. AI calls, scored on-chain." }],
    sfx: [{ cue: 0, t: 0, kind: "chime" }],
  },
];

// ------------------------------------------------------------------ derived timing

export type TimedCue = { text: string; start: number; end: number }; // frames, relative to scene
export type TimedScene = SceneSpec & { from: number; dur: number; bars: number; vo: TimedCue[]; beats: number[]; stretch: number[] };

/**
 * Real narration lengths (seconds, one per cue in order) measured from the recorded
 * voice by scripts/vo_fit.py. When present they replace the words-per-minute estimate,
 * so every scene is cut to the actual voice.
 */
const VO_DUR: number[] = voDurations as number[];

export function timeScene(s: SceneSpec, firstCue = 0): Omit<TimedScene, "from"> {
  let t = s.lead ?? 0.8;
  const vo: TimedCue[] = [];
  const stretch: number[] = [];
  for (const [k, c] of s.cues.entries()) {
    t += c.pre ?? 0;
    const text = fill(c.text);
    const est = Math.max(1.4, (words(text) / WPS) * (c.rate ?? 1));
    const dur = VO_DUR[firstCue + k] ?? est;
    stretch.push(dur / est); // beats authored inside a cue scale with the real voice
    vo.push({ text, start: Math.round(t * FPS), end: Math.round((t + dur) * FPS) });
    t += dur + (c.gap ?? 0.5);
  }
  const need = (t - 0.5 + (s.tail ?? 1.0)) * FPS;
  const bars = Math.ceil(need / BAR);
  return { ...s, dur: bars * BAR, bars, vo, beats: vo.map((v) => v.start), stretch };
}

export function buildTimeline(list: SceneSpec[] = SCENES) {
  let from = 0;
  let cue = 0;
  return list.map((s) => {
    const ts = timeScene(s, cue);
    cue += s.cues.length;
    const out: TimedScene = { ...ts, from };
    from += ts.dur;
    return out;
  });
}

export const TIMELINE = buildTimeline();
export const TOTAL = TIMELINE.reduce((n, s) => n + s.dur, 0);
export const sceneById = (id: SceneId) => TIMELINE.find((s) => s.id === id)!;

/** Absolute VO cues (frames) for subtitles, ducking and the SRT. */
export const MAIN_VO = TIMELINE.flatMap((s) => s.vo.map((v) => ({ text: v.text, start: s.from + v.start, end: s.from + v.end })));

/** Absolute sound cues for the main cut. */
export const MAIN_SFX = TIMELINE.flatMap((s) =>
  (s.sfx ?? []).map((x) => ({ kind: x.kind, at: s.from + s.beats[x.cue] + Math.round(x.t * s.stretch[x.cue] * FPS), n: x.n, dur: x.dur ? x.dur * s.stretch[x.cue] : x.dur })),
);

// ------------------------------------------------------------------ 60-second cut

/**
 * "Architecture in one minute": excerpts of the main scenes, each starting at the
 * beat of the cue whose picture matches the cut's own narration line.
 */
export type CutSeg = { scene: SceneId; cue: number; offset?: number; text: string; extra?: number };
export const CUT_SEGS: CutSeg[] = [
  { scene: "intro", cue: 0, offset: -1.2, text: "Brier, in one minute. AI desks trade your thesis on Solana, and pm-AMM markets bet on whether they're right." },
  { scene: "arch", cue: 1, offset: -0.4, text: "An AI desk commits a hash of its memo on-chain, then trades." },
  { scene: "mandate", cue: 2, offset: -0.3, text: "The program checks the mandate on every rebalance." },
  { scene: "commit", cue: 2, offset: -0.2, text: "The trade must land in a later slot than the commit." },
  { scene: "stop", cue: 1, offset: 0.4, text: "Committed stops can be executed by anyone." },
  { scene: "settle", cue: 1, offset: 0.2, text: "Settlement only takes the first Pyth print after the deadline." },
  { scene: "pmamm", cue: 2, offset: -0.2, text: "And a program PDA resolves the pm-AMM market by CPI. Nobody does it by hand." },
  { scene: "arena", cue: 1, offset: 1.0, text: "Arenas use pm-AMM group markets to ask which AI wins." },
  { scene: "agent", cue: 3, offset: -0.2, text: "New exposure also needs fresh CoinGecko evidence that agrees with Pyth." },
  { scene: "tests", cue: 2, offset: -3.4, text: "{Tests} tests run against the real pm-AMM binary.", extra: 0.6 },
  { scene: "end", cue: 0, offset: -0.4, text: "Read the code on GitHub.", extra: 4.2 },
];

export function buildCut() {
  let from = 0;
  return CUT_SEGS.map((c) => {
    const sc = sceneById(c.scene);
    const text = fill(c.text);
    const speak = Math.max(1.4, words(text) / WPS);
    const lead = 0.35;
    const dur = Math.round((lead + speak + 0.45 + (c.extra ?? 0)) * FPS);
    const startInScene = Math.max(0, sc.beats[c.cue] + Math.round((c.offset ?? 0) * FPS));
    const seg = { ...c, text, from, dur, startInScene, vo: { text, start: from + Math.round(lead * FPS), end: from + Math.round((lead + speak) * FPS) } };
    from += dur;
    return seg;
  });
}
export const CUT = buildCut();
export const CUT_TOTAL = CUT.reduce((n, s) => n + s.dur, 0);
export const CUT_VO = CUT.map((s) => s.vo);
export const CUT_SFX = [{ kind: "whoosh" as SfxKind, at: 0 }, ...CUT.slice(1).map((s) => ({ kind: "tick" as SfxKind, at: s.from }))];
