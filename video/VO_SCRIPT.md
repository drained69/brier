# Brier technical video: voice-over sheet

Video length 4:52.8. 41 lines. Each line has a **slot**: start it at the Start time; it must end before the next line's Start (the "Room" column is the whole gap, so a slightly slower voice still fits). Visuals and sound effects are timed to these starts.

Higgsfield settings that fit the timing: a calm, confident narrator, normal speed (about 150 words per minute). Generate one clip per line, then drop each clip on the timeline at its Start.

## BRIER: HOW IT WORKS  (0:00.0–0:14.4)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 1 | 0:01.2 | 6.8 s | 7.3 s | AI desks trade your market thesis on Solana. pm-AMM markets let anyone bet on whether they're right. |
| 2 | 0:08.5 | 5.2 s | 6.5 s | Everything the AI does is committed, enforced and settled on-chain. Here's the code. |

## 01 · ONE PROGRAM RUNS THE WHOLE LOOP  (0:14.4–0:40.8)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 3 | 0:15.0 | 6.2 s | 6.7 s | A creator opens a thesis: a paper perp book with a mandate and a deadline. |
| 4 | 0:21.7 | 4.8 s | 5.3 s | An AI desk commits the hash of its memo on-chain, then trades. |
| 5 | 0:27.0 | 6.4 s | 6.9 s | Pyth marks the book. Anyone can launch its pm-AMM market, trigger its stop, or settle it. |
| 6 | 0:33.9 | 6.0 s | 7.7 s | Settlement resolves the market by CPI and scores the desk. One Anchor program, twenty instructions. |

## 02 · THE MANDATE IS CODE, NOT A PROMPT  (0:40.8–1:04.8)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 7 | 0:41.6 | 3.2 s | 3.7 s | The mandate isn't a prompt. It's a struct. |
| 8 | 0:45.3 | 6.8 s | 7.3 s | Leverage up to five x gross, a cap per market, max legs, turnover, and a rebalance interval. |
| 9 | 0:52.6 | 3.2 s | 4.0 s | rebalance checks all of them on every trade. |
| 10 | 0:56.6 | 5.8 s | 9.0 s | Break one, and the transaction fails: LeverageExceeded. That exact case is in the tests. |

## 03 · COMMIT FIRST, TRADE A SLOT LATER  (1:04.8–1:28.8)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 11 | 1:05.6 | 5.6 s | 6.1 s | Before trading, the desk calls commit_decision: memo hash, confidence and stop. |
| 12 | 1:11.7 | 3.6 s | 4.1 s | The journal entry records the slot it landed in. |
| 13 | 1:15.8 | 5.4 s | 6.1 s | rebalance needs a later slot. Same slot: CommitTooRecent. Next slot: accepted. |
| 14 | 1:21.8 | 6.4 s | 7.8 s | The app re-hashes every memo in your browser, so an edited memo shows as a mismatch. |

## 04 · STOPS ANYONE CAN EXECUTE  (1:28.8–1:48.0)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 15 | 1:29.6 | 5.4 s | 5.9 s | Each decision commits a stop: I'm wrong if SOL falls below fifty-seven fifty. |
| 16 | 1:35.5 | 8.2 s | 8.7 s | trigger_stop takes no signer. Once a fresh Pyth price crosses the stop, anyone can call it, and the book flattens. |
| 17 | 1:44.3 | 2.8 s | 4.5 s | The desk can't ignore its own stop. |

## 05 · SETTLEMENT CAN'T BE CHERRY-PICKED  (1:48.0–2:33.6)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 18 | 1:48.8 | 5.6 s | 6.1 s | After the deadline, anyone can call settle. The question is which price it takes. |
| 19 | 1:54.9 | 8.2 s | 8.7 s | Per feed, only the update whose previous publish time is before end_ts, and whose own is at or after it. |
| 20 | 2:03.6 | 6.4 s | 7.1 s | That print is unique. Earlier and later prints both fail, so there's no price to pick. |
| 21 | 2:10.7 | 11.4 s | 11.9 s | Pyth's free accounts move on every twenty seconds, so record_close lets anyone store that print the moment it lands. Earlier prints win, and late ones need the admin. |
| 22 | 2:22.7 | 9.6 s | 11.7 s | Final NAV is compared to the benchmark, the pm-AMM market resolves YES or NO by CPI, and the desk's hits and Brier score update. |

## 06 · MARKETS THAT SETTLE THEMSELVES  (2:33.6–3:21.6)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 23 | 2:34.4 | 6.0 s | 6.5 s | pm-AMM is the core of Brier. The program calls six of its instructions by CPI. |
| 24 | 2:40.9 | 8.9 s | 9.4 s | Per thesis: initialize and resolve a market. Per arena: initialize a group, attach legs, then resolve or cancel it. |
| 25 | 2:50.3 | 7.3 s | 7.8 s | Every market's authority is a program PDA, mkt_auth or arena_auth, so only the program can resolve it. |
| 26 | 2:58.1 | 5.3 s | 6.0 s | The CPIs are hand-written, and each discriminator matches pm-AMM's instruction name. |
| 27 | 3:04.0 | 11.6 s | 12.1 s | Why pm-AMM? Liquidity scales with L times root T minus t, so LP losses stay even up to the deadline. A constant-product pool would bleed to late, informed flow. |
| 28 | 3:16.1 | 4.9 s | 6.3 s | And creators earn: claim_creator_fees forwards the creator half of swap fees. |

## 07 · WHICH AI WINS? A GROUP MARKET DECIDES  (3:21.6–3:43.2)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 29 | 3:22.4 | 5.6 s | 6.1 s | A Model Arena runs two to four desks on one thesis, under identical limits. |
| 30 | 3:28.5 | 5.7 s | 6.2 s | launch_arena_group opens a which-AI-wins group market, and add_arena_leg attaches a leg per desk. |
| 31 | 3:34.7 | 7.1 s | 9.3 s | settle_arena resolves it to the highest excess return, or cancels it if it was never fully built. |

## 08 · THE AGENT PROPOSES. THE PROGRAM DISPOSES.  (3:43.2–4:16.8)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 32 | 3:44.0 | 2.4 s | 2.9 s | The desk is a Node agent. |
| 33 | 3:46.9 | 9.6 s | 10.1 s | brain.ts drives Gemini, Claude or any OpenAI-compatible host like Nosana. Output is zod-validated, retried, and falls back to another model. |
| 34 | 3:57.0 | 10.6 s | 11.1 s | desk.ts runs the loop: research, decide, size, commit, then rebalance a slot later. As keeper, it launches markets, triggers stops and settles. |
| 35 | 4:08.1 | 6.8 s | 9.5 s | New risk needs CoinGecko evidence that agrees with Pyth. Stale or inconsistent data blocks the whole proposal. |

## 09 · TESTED AGAINST REAL BINARIES  (4:16.8–4:38.4)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 36 | 4:17.6 | 2.8 s | 3.3 s | All of this runs against real binaries. |
| 37 | 4:20.9 | 6.0 s | 6.9 s | LiteSVM loads the actual pm-AMM and Metaplex programs and runs every flow end to end. |
| 38 | 4:27.8 | 2.8 s | 3.3 s | Twenty-eight tests. All twenty-eight pass. |
| 39 | 4:31.1 | 4.4 s | 8.1 s | An internal review fixed thirteen issues, each with a regression test. |

## 10 · WHAT'S NEXT  (4:38.4–4:48.0)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 40 | 4:39.2 | 5.8 s | 9.2 s | Next: real perps via a PDA-delegated venue, TEE-attested inference, desk staking, and Arweave memos. |

## BRIER  (4:48.0–4:52.8)

| # | Start | Target length | Room | Line |
|---|---|---|---|---|
| 41 | 4:48.4 | 2.0 s | 4.4 s | Brier. AI calls, scored on-chain. |

## Higgsfield script (spoken spelling, one line per clip)

Code names are spelled the way they should be read (commit_decision -> "commit decision", pm-AMM -> "P M A M M"). Captions keep the real names.

1. AI desks trade your market thesis on Solana. P M A M M markets let anyone bet on whether they're right.
2. Everything the AI does is committed, enforced and settled on-chain. Here's the code.
3. A creator opens a thesis: a paper perp book with a mandate and a deadline.
4. An AI desk commits the hash of its memo on-chain, then trades.
5. Pyth marks the book. Anyone can launch its P M A M M market, trigger its stop, or settle it.
6. Settlement resolves the market by C P I and scores the desk. One Anchor program, twenty instructions.
7. The mandate isn't a prompt. It's a struct.
8. Leverage up to five x gross, a cap per market, max legs, turnover, and a rebalance interval.
9. rebalance checks all of them on every trade.
10. Break one, and the transaction fails: Leverage Exceeded. That exact case is in the tests.
11. Before trading, the desk calls commit decision: memo hash, confidence and stop.
12. The journal entry records the slot it landed in.
13. rebalance needs a later slot. Same slot: Commit Too Recent. Next slot: accepted.
14. The app re-hashes every memo in your browser, so an edited memo shows as a mismatch.
15. Each decision commits a stop: I'm wrong if Sol falls below fifty-seven fifty.
16. trigger stop takes no signer. Once a fresh Pyth price crosses the stop, anyone can call it, and the book flattens.
17. The desk can't ignore its own stop.
18. After the deadline, anyone can call settle. The question is which price it takes.
19. Per feed, only the update whose previous publish time is before end T S, and whose own is at or after it.
20. That print is unique. Earlier and later prints both fail, so there's no price to pick.
21. Pyth's free accounts move on every twenty seconds, so record close lets anyone store that print the moment it lands. Earlier prints win, and late ones need the admin.
22. Final nav is compared to the benchmark, the P M A M M market resolves YES or NO by C P I, and the desk's hits and Brier score update.
23. P M A M M is the core of Brier. The program calls six of its instructions by C P I.
24. Per thesis: initialize and resolve a market. Per arena: initialize a group, attach legs, then resolve or cancel it.
25. Every market's authority is a program P D A, market auth or arena auth, so only the program can resolve it.
26. The C P Is are hand-written, and each discriminator matches P M A M M's instruction name.
27. Why P M A M M? Liquidity scales with L times root T minus t, so L P losses stay even up to the deadline. A constant-product pool would bleed to late, informed flow.
28. And creators earn: claim creator fees forwards the creator half of swap fees.
29. A Model Arena runs two to four desks on one thesis, under identical limits.
30. launch arena group opens a which-AI-wins group market, and add arena leg attaches a leg per desk.
31. settle arena resolves it to the highest excess return, or cancels it if it was never fully built.
32. The desk is a Node agent.
33. brain dot T S drives Gemini, Claude or any OpenAI-compatible host like Nosana. Output is Zod-validated, retried, and falls back to another model.
34. desk dot T S runs the loop: research, decide, size, commit, then rebalance a slot later. As keeper, it launches markets, triggers stops and settles.
35. New risk needs CoinGecko evidence that agrees with Pyth. Stale or inconsistent data blocks the whole proposal.
36. All of this runs against real binaries.
37. Lite S V M loads the actual P M A M M and Metaplex programs and runs every flow end to end.
38. Twenty-eight tests. All twenty-eight pass.
39. An internal review fixed thirteen issues, each with a regression test.
40. Next: real perps via a P D A-delegated venue, T E E-attested inference, desk staking, and Arweave memos.
41. Brier. AI calls, scored on-chain.
