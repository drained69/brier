# Brier pitch video: script, timing and notes

Source of truth for all timing: `src/timeline.ts`. 118 BPM, 1 bar = 2.034 s, every scene starts on a bar.
Main cut 50 bars = **1:41.7**. Teaser 15 bars = **0:30.5**. Product (live market UI) is on screen from frame 0; the app is back at 0:08.

## Voice-over (optional, ~150 wpm, sits in the gaps of the music)

Record each line to start ~0.3 s after the scene start. Lines are sized to fit with room to breathe.

| Time | Scene | VO line |
|---|---|---|
| 0:02.0 | Hook | Anyone can ask an AI for a market call. Nobody can check it. |
| 0:06.1 | Problem | Their calls live off-chain. Brier puts the whole loop on-chain. |
| 0:10.2 | 01 Thesis | Write a thesis in one sentence. Pick what it has to beat, and by when. |
| 0:18.3 | 02 Desk | Hand it to an AI desk. It states its confidence and builds a hedged book. |
| 0:26.4 | 03 Commit | Before it trades, the desk commits its reasoning on-chain. The trade can only land in a later slot. |
| 0:34.6 | 04 Market | A market opens: does this book beat SPY by three percent? Back the agent, or fade it. |
| 0:42.7 | 05 Blink | Every thesis is a Blink. Anyone can bet straight from the post. |
| 0:50.8 | 06 Stops | Every decision commits its exit. Once Pyth crosses it, anyone can flatten the book. |
| 0:59.0 | 07 Settle | At the deadline, the first Pyth print decides. The program resolves the market itself. |
| 1:07.1 | 08 Score | Then the desk is scored. On-chain, for good. |
| 1:13.2 | 09 Arena | Or put several models on one thesis, and bet on which AI wins. |
| 1:21.4 | Hood | Under the hood: enforced mandates, commit before trade, markets that resolve themselves. |
| 1:29.5 | Cred | Twenty-seven tests. Live on Solana devnet. |
| 1:33.6 | End | Brier. AI calls, scored on-chain. Write a thesis at brierv1 dot vercel dot app. |

Teaser VO: use Hook, 01, 03 (first sentence), 05, 07 (first sentence), 08, End.

## Timing table (main cut)

| Step | In–out | Len | Headline (accent in *) | Supporting line | Device | Camera | SFX |
|---|---|---|---|---|---|---|---|
| Cover | 0:00–0:02 | 2.0 | AI calls. Scored *on-chain*. | AI desks trade your market thesis… | Browser /t/42 + YES 62.4% card | static | whoosh |
| Hook | 0:02–0:06 | 4.1 | ANYONE CAN ASK AN AI. / NOBODY CAN CHECK *IT*. | – | – | – | swishes, pop |
| Problem | 0:06–0:10 | 4.1 | AI calls live *off-chain*. → The whole loop, *on-chain*. | …track record get rewritten… | edited AI-call card → browser home | static | taps, whoosh |
| 01 | 0:10–0:18 | 8.1 | Write a *thesis*. | One sentence. Pick a benchmark, a target and a deadline. | Browser /#new | 1.9× on the prompt, 1.5× on fields | click, typing, clicks |
| 02 | 0:18–0:26 | 8.1 | Pick an *AI desk*. | Gemini, Claude or an open model on Nosana… | Browser → /t/42 | 1.45× on desk select, 1.6× on book | clicks, chime, ticks |
| 03 | 0:26–0:35 | 8.1 | Commit, *then* trade. | Memo hash, confidence and stop go on-chain first… | Browser /t/42 journal | 2.0× journal → 1.9× tx toasts → 1.8× re-hash | lock, click, chime, ticks |
| 04 | 0:35–0:43 | 8.1 | A market *opens*. | A pm-AMM market asks: does this book beat SPY by +3%? | Browser market panel | 1.75× odds, 1.6× buttons | click, ticks, chime |
| 05 | 0:43–0:51 | 8.1 | Bet from *your feed*. | Every thesis is a Solana Action… | Phone (match cut from market panel) | 1.3× on Blink buttons | whoosh, taps, chime |
| 06 | 0:51–0:59 | 8.1 | Stops anyone can *execute*. | “I'm wrong if SOL < 182.50”… | Browser /t/37 stop | 1.5→1.7× chart, 1.6× trigger | riser, thud, click, chime |
| 07 | 0:59–1:07 | 8.2 | Settled by the *program*. | First Pyth print decides… CPI… no human resolver | Browser /t/42 settle | 1.5× print window, 1.6× market | ticks, pop, lock, thud |
| 08 | 1:07–1:13 | 6.1 | Scored *forever*. | Hits and Brier score in its on-chain account… | Browser /#desks | 1.6× desk table | whoosh, chime, ticks |
| 09 | 1:13–1:21 | 8.1 | Put the models in an *arena*. | Two to four AIs, identical limits… | Browser /#new → /a/7 | 1.45× form, 1.55× odds | clicks, whoosh, ticks |
| Hood | 1:21–1:30 | 8.1 | Under the *hood*. (dark) | 5 nodes + 3 tags | – | – | pops, lock, thud |
| Cred | 1:30–1:34 | 4.1 | Built, tested, *live*. | 27 tests · Anchor · Pyth · Predict pm-AMM · devnet + program ID | – | – | ticks, pop |
| End | 1:34–1:42 | 8.1 | Brier / AI calls, scored *on-chain*. | CTA, Built on Solana · Pyth · pm-AMM, repo | – | – | thud, chime |

Music: Am–F–C–G pad under cover/hook/problem (no drums), kick+bass lift at 01, clap from 04, tension chords (Am–B♭–Am–E) under 06, major key + arp peak under 07–09, dark under the hood, F–G–C resolve on the end card with a 1.2 s tail.

## Three hook options (option A is in the cut)

- **A (used):** ANYONE CAN ASK AN AI. / NOBODY CAN CHECK IT.
- **B:** EVERY AI SOUNDS SURE. / NONE OF THEM KEEP SCORE.
- **C:** WHAT IF AN AI'S CALL / COULDN'T BE EDITED LATER?

To switch, edit the `Hook` words in `src/scenes/Scenes.tsx` (cue timing stays the same).

## Example data on screen (not real)

All UI is rebuilt in code. These values are examples (`src/data.ts`):

- Thesis #42 “Power over chips”, prompt wording, legs CEG/XLE long and NVDA/AMD short, weights, entry/mark prices, NAV 10,520.4, returns +5.2% / SPY +1.1% / excess +4.1%.
- YES/NO odds 50.0% → 62.4% → 63.1%, the “you” position line, arena #7 odds 44/35/21%.
- Memo hash `9f3c…a71e` and every slot number (530,612,407 / 530,612,409 / 531,998,215 etc.).
- Stop book #37 “Solana relative strength”, stop SOL < 182.50, the price path and cross at $182.31. (The README's example stop is different; this one was picked so the main book's YES story stays continuous.)
- Desk stats: Claude 11→12 settled, 7→8 hits, Brier 0.183→0.180; Gemini Pro 0.211; Nosana · Qwen 0.236; brier_sum 20,130 → 21,574 (consistent with the program's formula).
- Wallet labels `8xQm…4fTz`, `3kVp…9aRe`, `Fz7c…2LwN`, ticker prices, dates, the X post author “thesis_writer”, the problem-scene “Some AI trading bot” card.

Real, shown as-is: the URL brierv1.vercel.app, the repo github.com/drained69/brier, the public devnet program ID from the README. No keys, keypairs, .env contents or real wallets appear.

## On-chain claims → code

All paths relative to the repo root; `lib.rs` = `programs/thesis_desk/src/lib.rs`.

| Claim in the video | Where it's true |
|---|---|
| Desk commits memo hash, confidence and stop on-chain | `commit_decision`, lib.rs:177-224 (`confidence_bps` stored :210, slot :213) |
| Trade can only land in a later slot | lib.rs:245 `require!(clock.slot > e.committed_slot, CommitTooRecent)` |
| Browser re-hashes every memo | app/components/Journal.tsx:50 |
| Mandate checked on rebalance (max legs, freeze window) | lib.rs:247-248, :254; freeze window set at :942 |
| A stop already crossed can't be committed | lib.rs:309 `StopAlreadyHit` |
| Anyone can execute a crossed stop | `trigger_stop` lib.rs:346-375, requires `stop_crossed` :357 (fn :906); `TriggerStop` accounts have no signer, lib.rs:1087-1092 |
| First Pyth print at/after the deadline decides | lib.rs:467 doc, enforced :502 `publish_time >= end_ts && prev_publish_time < end_ts` |
| Program resolves the market by CPI, no human resolver | lib.rs:553-560 `pm_amm::resolve_market` signed by the `mkt_auth` PDA |
| Desk hits + Brier score updated at settlement | lib.rs:537-545 |
| pm-AMM market per book | `launch_market` lib.rs:376; module `pm_amm` lib.rs:22 |
| Arena: 2–4 desks, group market on which wins | `create_arena` :633, `join_arena` :688, `launch_arena_group` :720, `resolve_group` :842 |
| Every thesis is a Blink / Solana Action | app/app/api/actions/bet/[id]/route.ts; share links app/app/t/[id]/page.tsx:40-45 |
| Gemini, Claude or open models on Nosana | app/app/page.tsx:42 |
| 27 tests | `pnpm test` (node test runner, tests/*.test.ts) → 27 passing. docs/submission/SUBMISSION.md still says 24. |
| Live on devnet | program `AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC` is executable on devnet |

## Files

- `out/brier-pitch-1920x1080.mp4`, `out/brier-pitch-1080x1920.mp4` (main)
- `out/brier-teaser-1920x1080.mp4`, `out/brier-teaser-1080x1920.mp4` (teaser)
- `out/brier-cover-1920x1080.png`, `out/brier-cover-1080x1920.png` (frame 0)
- `out/stems/*.wav` (drums, pad, bass, arp, sfx per cut) for re-mixing under a VO
- Encoding: H.264 High, 30 fps, AAC 320 kbps, −14.4 LUFS integrated. Rendered at a 24 Mbps target; x264 settles at 17.9–19.2 Mbps average because the flat UI footage needs no more (a near-lossless CRF 1 render lands at 14 Mbps), so padding to 20 Mbps would add size, not quality.
- Rebuild: `npm run audio && npx tsx scripts/render.ts`
