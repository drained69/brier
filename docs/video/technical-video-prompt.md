You are my motion designer and technical explainer. Make the TECHNICAL video for **Brier**,
my Solana hackathon submission: AI desks trade your market thesis on Solana, and pm-AMM
prediction markets let everyone bet on whether they're right. Every decision is committed,
settled and scored on-chain.

This is the companion to the pitch video (docs/video/pitch-video-prompt.md). The pitch sells
WHY. This one proves HOW: the program, the agent, the oracle rules, the pm-AMM integration
and the tests. Same brand and visual system, so the two feel like one production.

AUDIENCE & GOAL
- Who watches: technical hackathon judges, including the "Best use of the pm-AMM by
  PREDICT" sponsor track, and Solana engineers who will open the repo afterwards.
- What they should conclude: this is real, it's enforced by the program and not by a prompt,
  pm-AMM is core, and it's tested against real binaries.
- Hard limit: 5:00 max. Target 4:15–4:45. Also make a 60-second "architecture in one
  minute" cut.
- This one is watched WITH sound. It's narrated, but every key point is also on screen,
  and burned-in subtitles come from the VO script.

STEP 1: READ THE REPO, THEN REPORT BACK (no animation yet)
Read these in `thesis-desk/`:
- README.md (architecture, mermaid flow, pm-AMM table), docs/PROGRAM.md (accounts,
  instructions, oracle rules, events, errors), docs/submission/SUBMISSION.md (the existing
  5-minute technical script: use it as the backbone, improve the pacing),
  docs/MAINNET.md (audit fixes), docs/LONG_TAIL.md (CoinGecko evidence gating)
- programs/thesis_desk/src: lib.rs, state.rs, math.rs, pyth.rs, pm_amm.rs, errors.rs
- agent/src: brain.ts, desk.ts, chain.ts, coingecko.ts, memos.ts
- tests/ (LiteSVM end-to-end and unit tests), app/ (thesis page, memo verification,
  stop banner, Blink)
- app/app/globals.css + app/app/layout.tsx for the design tokens and fonts
Then send me:
(a) the exact functions and line ranges you plan to show for each scene, at most ~12 lines
    per code shot
(b) the real test count and output. Run `pnpm test:unit`, and `pnpm test` if the
    toolchain is available. The docs say both 24 and 27, so use whatever actually passes
    today and tell me which.
(c) the 5–6 strongest technical claims, each with file:line.
Wait for my OK.

THEME (identical to the pitch video; build from the same tokens file)
- Light base: canvas #ebebeb, panels #ffffff / #f6f6f4, ink #111111, muted #5f6166,
  hairlines rgba(17,17,17,0.09), radius 16px, accent #5b4fd6, YES #1f9d5c, NO #d9534a,
  warn #b7791f.
- Code and terminal scenes use the dark tokens: #0c0c0c bg, #151515 panels, ink #efefec,
  accent #8f86ff, YES #3ccf86, NO #ff7466. Light = concepts and product, dark = code.
  Cut between them on the beat.
- Fonts: Space Grotesk (heavy, all caps) for headlines, Inter for body,
  Geist Mono for all code, hashes, slots, prices, PDAs and terminal output.
- Syntax-highlighting theme derived from the tokens (accent for keywords, YES green for
  strings, warn for numbers, muted for comments). Not a stock VS Code theme.

VISUAL LANGUAGE
- The same numbered-step captions as the pitch: small accent number, a 2–3 line
  all-caps headline with one accent phrase, one muted supporting line.
- Code is animated, not screenshotted: an editor panel shows the real file name in a tab,
  lines type or fade in, and the camera pushes into the 2–4 lines that matter while the
  rest dims to 30%. Callout pills point at specific tokens (e.g. `slot > commit_slot`,
  `prev_publish_time < end_ts <= publish_time`). Never show more than ~12 lines at once.
  Code must be copied verbatim from the repo, trimmed with "…" only.
- Diagrams are built in code from the README flow: nodes are rounded token-styled cards,
  edges draw on with a travelling dot, and the active node glows accent. At most 6 nodes
  on screen; zoom into sub-flows instead of cramming.
- Timeline visuals for the time-based rules:
  · commit-before-trade: a slot ruler. The commit lands at slot N (lock icon + hash), and
    a rebalance at the same slot N is rejected (NO red ✕). At slot N+1 it's accepted.
  · settlement first-print rule: a horizontal time axis with Pyth prints as ticks and
    `end_ts` as a vertical line. Highlight the ONLY acceptable print (first at or after
    end_ts). Earlier and later prints fade out with "rejected".
  · freeze window: the last 10% of the horizon is shaded, and the book can only shrink.
  · pm-AMM liquidity: animate L·√(T−t) decaying toward the deadline next to a
    constant-product curve, to show why it fits a question with a deadline.
- Terminal: a dark window that types the real command, then streams the REAL test output
  you captured. The pass count counts up to a big proof card.
- Product cameos (light theme, browser frame at brierv1.vercel.app): memo hash re-verified
  in the browser (✓), the stop banner, a Blink odds card in a phone frame. Keep each ≤ 8s.
- Camera: slow drift, push in on what's being explained, pull back between steps.
  Controlled springs and no bouncy text.

STRUCTURE (numbered steps; adjust timings in the plan)
0. Cover frame (frame 0): "BRIER: HOW IT WORKS", the architecture diagram, logo.
   Finished thumbnail.
1. (0:00–0:15) One-line recap + the claim: "Everything the AI does is committed,
   enforced and settled on-chain. Here's the code."
2. (≈0:30) ARCHITECTURE: animate the README flow. Creator → thesis book; AI desk → memo
   server + commit_decision; rebalance; Pyth; launch_market → pm-AMM; bettors; trigger_stop;
   settle → CPI resolve_market → desk score. Label the stack: Anchor 1.2.2, Pyth
   PriceUpdateV2, Predict pm-AMM, Node agent, Next.js + Solana Actions.
3. (≈0:30) THE MANDATE IS CODE: ThesisParams (leverage ≤5x gross, per-market caps, max
   legs, turnover, rebalance interval) checked in `rebalance` on every trade. Show one
   violation erroring with its real error name from errors.rs.
4. (≈0:30) COMMIT BEFORE TRADE: `commit_decision` (memo hash, confidence, stop) → slot
   ruler visual → `rebalance` only in a later slot. Cut to the app re-hashing the memo
   in the browser.
5. (≈0:25) EXECUTABLE STOPS: the committed stop ("I'm wrong if SOL < 57.5"). A fresh
   Pyth price crosses it, and `trigger_stop` is callable by anyone and flattens the book.
6. (≈0:35) SETTLEMENT CAN'T BE CHERRY-PICKED: `settle` + pyth.rs settlement window. Show
   the first-print timeline, final NAV vs benchmark, then CPI `resolve_market` YES/NO and
   the desk's hits / Brier score update (state.rs Desk fields).
7. (≈0:45) PM-AMM INTEGRATION (sponsor track, give it weight): the 6-row CPI table from
   the README, animated row by row. Market authority = PDA("mkt_auth", thesis) and
   PDA("arena_auth", arena). Show pm_amm.rs hand-written CPIs. Explain why pm-AMM: the
   L·√(T−t) visual. Creator fees forwarded by claim_creator_fees / claim_arena_fees.
8. (≈0:30) MODEL ARENA: create_arena → launch_arena_group → add_arena_leg (one leg per
   desk) → settle_arena → resolve_group to the highest excess return, or
   cancel_group_market refunds if it was never fully built.
9. (≈0:30) THE AGENT: brain.ts (Gemini / Claude / OpenAI-compatible for Nosana, zod-validated
   output, retries + model fallback), desk.ts loop (research → decision → sizing → commit →
   rebalance → keeper), coingecko.ts evidence gating that blocks new risk on stale or
   inconsistent prices.
10. (≈0:30) TESTED AGAINST REAL BINARIES: LiteSVM end-to-end with the real pm-AMM and
    Metaplex programs. Terminal run with the real output and pass count, plus the internal
    audit fixes, each with a regression test (from docs/MAINNET.md, real number only).
11. (≈0:15) What's next, one line each: real perps via a PDA-delegated venue, TEE-attested
    inference, desk staking, Arweave memos.
12. End card (hold 3s): logo, "AI calls, scored on-chain", "Read the code: [ADD REPO URL]",
    "Try it: brierv1.vercel.app", devnet program ID in Geist Mono (it's public, from the
    README), "Built on Solana · Pyth · Predict pm-AMM".

Before animating, show me a timing table: step, start/end time, headline, supporting
line, visual (diagram / code file:lines / timeline / terminal / product), camera move,
VO line, and SFX. Total ≤ 5:00. Wait for my approval.

NARRATION
- Write the VO script first, timed to the table, at ~150 words per minute. Plain,
  confident, no hype words. Every sentence maps to something on screen at that moment.
- Burn in subtitles from that script (Inter, bottom-centre, max 2 lines, safe margins).
- I'll record the VO myself. Leave clean gaps, and give me the script with timecodes
  so I can read it to the cut.

HOW TO BUILD IT
- Remotion (React), in the same `video/` workspace package as the pitch video. Share the
  tokens file, caption components, device frames and soundtrack engine. Add a
  CodePanel, SlotRuler, PriceTimeline, FlowDiagram and Terminal component.
- Code snippets are loaded from the actual source files by path + line range at build
  time, so they can't drift from the repo.
- One timeline file is the single source of truth for scene starts, camera keyframes,
  code-line highlights, subtitle cues, VO gaps and every sound cue.
- Don't modify the app, agent or program.

SOUND
- Original soundtrack written in code: a calmer sibling of the pitch track (same key and
  palette), about 100 BPM, minimal pulse, sitting low under the VO with automatic ducking
  when narration is present. Scenes start on a bar.
- Subtle SFX from the same timeline: key ticks for typing code, a soft lock click on
  commits, a red buzz on rejected slots/prints, a confirm chime on CPIs and tests passing.

QUALITY
- Render review stills of every scene (start, middle and end). Check them yourself:
  code at least 28px at 1080p and legible after YouTube compression, no clipped lines,
  callouts pointing at the right tokens, subtitles not covering code.
- Check every on-screen identifier against the source (function names, error names,
  PDA seeds, constants). Any mismatch is a bug.
- Export 1920x1080 (main, H.264, ≥ 20 Mbps) and the 60s architecture cut in both 1920x1080
  and 1080x1920. Also export the cover PNG and an .srt subtitle file.

HONESTY & PRIVACY
- Example data (theses, prices, NAVs, odds, scores) must be listed as examples in your plan.
  Real counts (tests, instructions, audit fixes) must come from the repo at render time.
- Never show .env files, API keys, keypair JSON, real user wallets or internal URLs.
  The public devnet program IDs from the README are fine.

Reference for polish level: https://www.youtube.com/watch?v=rV1gwRmMWYU. Match its craft
(kinetic type, numbered steps, device frames, camera push-ins) and apply it to code,
diagrams and timelines. Don't copy its content or layout one-to-one. Everything visual
comes from Brier's UI tokens.
