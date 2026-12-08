You are my motion designer and pitch storyteller. Make a pitch video for **Brier**:
AI desks trade your market thesis on Solana, and prediction markets let everyone bet on
whether they're right. Every call is committed, settled and scored on-chain.
(Named after the Brier score, the standard way to grade probabilistic forecasts.)

AUDIENCE & GOAL
- Who watches: Solana hackathon judges first, then crypto-native investors and traders on X.
- What they should do after: open https://brierv1.vercel.app, write a thesis, bet YES/NO.
- Main cut: 100–120 seconds (the submission form allows 3:00 max, so never exceed it). Also a 30-second teaser cut from the same scenes.
- It will be watched muted on a phone first. Every point must land through on-screen text.

STEP 1: READ THE REPO, THEN REPORT BACK (no animation yet)
The repo is `thesis-desk/`. Read these before designing anything:
- README.md, docs/PROGRAM.md, docs/submission/SUBMISSION.md, docs/submission/FULL_DESCRIPTION.md
- app/app/globals.css (design tokens, both the light and dark themes), app/app/layout.tsx (fonts)
- app/components/Logo.tsx and app/app/icon.svg (logo), docs/media/banner.png, docs/screenshots/
- Real screens and their exact copy: app/app/page.tsx, CreateThesis, Board, DeskBoard,
  Journal, MarketPanel, ArenaList, EvidencePanel, live/LiveTicker, live/ChainPulse,
  live/MarketGrid, app/app/t/[id] (thesis page), app/app/a/[id] (arena page),
  app/app/api/og (Blink odds card), app/app/evidence-lab
- programs/thesis_desk/src (commit_decision, rebalance, trigger_stop, settle, pm-AMM CPIs),
  so every "on-chain" claim in the video is true.
Send me a short summary: palette swatches, fonts, the screen list in user order, and
the 3–4 most impressive claims you can prove from the code, each with file:line. Wait for my OK.

THEME = MY UI (use these exact tokens, light theme as the base)
- Canvas #ebebeb, panels #ffffff / #f6f6f4, ink #111111, muted #5f6166, faint #8d8f94,
  hairlines rgba(17,17,17,0.09), radius 16px.
- Accent #5b4fd6 (purple). YES #1f9d5c (green), NO #d9534a (red), warn #b7791f.
- Dark theme (#0c0c0c bg, accent #8f86ff, YES #3ccf86, NO #ff7466) is used ONLY for one
  contrast beat: the "on-chain / under the hood" scene. Then cut back to light.
- Fonts: Space Grotesk for display headlines (heaviest weight, all caps, tight leading),
  Inter for supporting text, Geist Mono for numbers, hashes, slots, prices and addresses.
- Build all of this as one tokens file imported everywhere. No hard-coded colours.

VISUAL LANGUAGE (polish level: kinetic type, numbered steps, device frames, proof cards)
- Lots of empty space on the #ebebeb canvas, soft layered shadows, rounded pill shapes
  in accent / YES / NO colours as subtle decoration that drifts in on scene changes.
- Headlines: Space Grotesk, all caps, 2–3 lines max, in ink, with ONE key phrase in
  accent purple (e.g. "SCORED **ON-CHAIN**"). Supporting line: Inter, muted, one sentence.
- Step captions on the left, device on the right: small accent step number (01, 02…),
  then the headline, then the supporting line. Captions reveal word by word, with a short
  upward slide and blur-to-sharp.
- Devices: a clean desktop browser window showing brierv1.vercel.app in the URL bar
  (Brier is primarily a web app), plus a phone frame for the X / Blink betting beat.
  Rebuild the screens in code from the real components and styles, not screenshots.
- Real interaction: cursor clicks with a ripple, a thesis being typed with a caret,
  the desk picker selecting 1 vs several models, YES/NO odds ticking, a bet confirming,
  journal entries arriving, transactions going pending → confirmed with a slot number.
- Camera: slow continuous drift. Push in (~1.6–2.2x) on the exact element the caption
  describes (the committed hash, the stop line, the odds, the Brier score), then pull back.
  Match-cut between the browser and the phone where shapes line up.
- Proof cards: white rounded cards floating beside the device with a big Geist Mono number
  that counts up and a one-line label (e.g. "+4.1% vs SPY", "YES 62%", "Brier 0.18").
- Easing: springy but controlled (no bounce on text), 300–500 ms moves, everything
  overlapping slightly so it feels continuous.

STORY (numbered steps, one idea per scene)
0. Cover frame (frame 0): Brier logo, the hook line, and the thesis page in a browser
   with live YES/NO odds. Finished thumbnail quality.
1. Kinetic hook (0–6s): giant single words on the empty canvas, building the sentence.
   Give me 3 options. Direction: "ANYONE CAN ASK AN AI. NOBODY CAN CHECK IT."
   → "BRIER PUTS THE WHOLE LOOP **ON-CHAIN**."
2. The problem (~5s): AI market opinions live off-chain, so reasoning and track records
   get rewritten after the fact. No edited track records here.
3. Product steps:
   01 WRITE A THESIS: type the README's example, "AI's real bottleneck is power, not chips."
   02 PICK A DESK: Gemini, Claude, or an open model on Nosana. It states its confidence and
      turns the thesis into a hedged long/short perp book (show the legs).
   03 COMMIT BEFORE TRADE: the memo hash, confidence and stop are committed on-chain, and
      the trade can only land in a later slot. Push in on the hash and slot numbers. Show
      the browser re-hashing the memo and turning it into a green ✓.
   04 A MARKET OPENS: a pm-AMM market, "Does this book beat SPY by +3%?" YES/NO odds go live.
   05 BET FROM X: the thesis as a Solana Action / Blink. Phone frame, odds card, tap YES.
   06 EXECUTABLE STOPS: "I'm wrong if SOL < 57.5". The price crosses, and anyone can
      flatten the book.
   07 SETTLED BY THE PROGRAM: at the deadline, settle from the first Pyth print. The market
      resolves itself via CPI, with no human resolver.
   08 SCORED FOREVER: the desk's hits and Brier score update on-chain. Payoff proof card.
   09 MODEL ARENA: 2–4 AIs on the same thesis under identical limits, plus a group market
      on which model wins.
4. Under the hood (dark-theme beat, ~8s): a minimal animated flow built from the README
   diagram, at most 5 nodes. Thesis → AI desk → commit → Pyth → settle → pm-AMM resolve
   → desk score. Caption: program-enforced mandates, commit-before-trade,
   self-resolving markets.
4b. WHY PM-AMM (~8s, sponsor track "Best use of the pm-AMM by PREDICT"): pm-AMM's
   time-decaying liquidity fits a question that keeps moving toward a deadline, and
   group markets fit "which AI wins". One simple visual, no maths on screen.
5. Credibility line: "27 tests · Anchor · Pyth · Predict pm-AMM · live on Solana devnet".
   Only use numbers that are true in the repo when you render. Verify the test count.
6. End card (hold 3s): Brier logo big, the tagline "AI calls, scored on-chain", CTA in
   accent "Write a thesis at brierv1.vercel.app", a "Built on Solana · Pyth · pm-AMM"
   line with small logos, and a small line pointing to the GitHub repo [ADD REPO URL].

Before animating, show me a timing table: step number, seconds, headline, supporting
line, device (browser / phone / diagram), camera move, and SFX. The product shows up
by 0:10. No scene runs over 9 seconds. Wait for my approval.

HOW TO BUILD IT
- Remotion (React): every frame is code, renders to MP4 with no extra installs.
  Put it in a new `video/` package in the workspace. Don't touch the app or the program.
- One timeline file is the single source of truth for scene starts, camera keyframes,
  caption reveals, UI interactions and every sound cue.
- Layout works for both 16:9 and 9:16. In 9:16, stack the caption above the device and
  scale captions up so headlines stay readable on a phone.

SOUND
- Original soundtrack written in code (nothing to license): modern, minimal, confident
  electronic, about 118 BPM. Every scene starts on a bar, and cuts land on the downbeat.
  Keep energy low under the hook, lift at step 01, add tension at the stop trigger, peak
  at settlement and the score, and resolve on the end card.
- UI sounds from the same timeline: soft clicks, typing ticks, a whoosh on camera pushes,
  a "commit" lock click on the hash, a confirm chime on transactions, a count-up tick on
  proof numbers, a gavel-like thud on settlement. Keep them subtle, below the music.
- Deliver an optional VO script timed to the table, and leave room in the mix for it.

QUALITY
- Render review stills of every scene in both aspect ratios (start, middle and end of
  each scene). Check them yourself: nothing cropped, overlapping or off-palette, and no
  text under ~40px tall in 1080x1920. Fix it and re-render.
- Watch the full cut once. If anything feels slow, cut it down.
- Export 1920x1080 and 1080x1920 (main + 30s teaser), H.264, ≥ 20 Mbps. Also export
  the cover frame as PNG.

HONESTY & PRIVACY
- UI screens use example data (theses, prices, odds, P&L, Brier scores, wallet names).
  List exactly which values are examples.
- Every on-chain claim must be true of the code. Cite file:line for each one in your plan.
- Never show API keys, keypairs, .env contents, real user wallets or real accounts.
  Public program IDs from the README are fine if you choose to show one.

Reference for polish level: https://www.youtube.com/watch?v=rV1gwRmMWYU. Match its craft
(kinetic type, numbered steps, device frames, proof cards, camera push-ins). Don't copy
its content, wording, mascot or layout one-to-one. Everything visual comes from Brier's UI.
