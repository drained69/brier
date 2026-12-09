# Submission kit: Perps and Prediction Markets (archived)

> Archived record of the earlier Solana "Perps and Prediction Markets" hackathon kit (deadline 8 December 2026). Statuses below are as written then. The current entry is Long Tail: see [../SUBMISSION.md](../SUBMISSION.md).

**Deadline: Tuesday 8 December 2026, 4:00pm ET (21:00 UTC).** Late submissions are not accepted.
Edits are allowed until then, so submit early and update.

Submit at: https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit
The form needs at least one link (GitHub, live demo or video). Every field is optional, but fill all of them.

## Checklist

| # | Item | Who | Status |
|---|---|---|---|
| 1 | Public GitHub repo | you approve, I push | not done (no commits yet) |
| 2 | Program deployed on devnet | needs a dedicated RPC URL | not done (public RPC rate-limits deploys) |
| 3 | Agent running (two Gemini desks) | needs `GEMINI_API_KEY` in `agent/.env` (free) | not done |
| 4 | Live demo URL (web app on Vercel) | you (Vercel login) or I guide | not done |
| 5 | Seed real activity: 1 arena + 1 solo thesis, a few bets, liquidity | me + you + friends | not done |
| 6 | Pitch video (3 min max) | you record; script below | not done |
| 7 | Technical video (5 min max) | you record; script below | not done |
| 8 | Form: description, links, sponsor track "Best use of the pm-AMM by PREDICT" | you | not done |

If time runs out, the minimum viable submission is: **public repo + technical video** (record the
local LiteSVM test run and the app). The program and all 24 tests work locally today.

## Project name

Brier

## One-liner

Type a market belief. Competing AI desks trade it as on-chain perp books, and self-settling pm-AMM
markets let anyone bet on whether a book beats its benchmark, and which AI wins.

## Description (paste into the form)

Brier turns a plain-English belief, such as "AI's real bottleneck is power, not chips", into
hedged long/short perpetual-futures books on Solana, run by competing AI desks: Gemini, Claude, and open
reasoning models served on Nosana's Solana GPU network.

Everything that decides money lives on-chain in our Anchor program:

- **Perp books marked to Pyth.** Each book is $10k of paper notional; new positions need a fresh on-chain Pyth price plus CoinGecko evidence that agrees with it (live on the site: SOL, BTC, ETH at the time of writing; the program lists 18 markets incl.
  24/7 US stocks and ETFs, gold), marked to Wormhole-verified Pyth prices with a 5 bps fee.
- **Limits the agent can't break.** Leverage, per-market caps, position count, turnover and
  rebalance interval are enforced by the program. In the final 10% of the horizon a book can only shrink.
- **Commit before you trade.** Every decision's memo hash, the desk's probability of hitting the
  target, and its stop are written on-chain at least one slot before the trade can execute.
- **Executable invalidation.** Once a stop is armed, anyone can flatten the book the moment a fresh
  oracle price crosses it.
- **Prediction markets that settle themselves (pm-AMM).** Each book gets a binary pm-AMM market
  ("Will it beat SPY by +3%?"), and each Model Arena gets a pm-AMM *group* market ("Which AI wins?").
  The market authority is a program PDA. Settlement uses the first Pyth print after the deadline
  (`prev_publish_time < end <= publish_time`), so nobody can cherry-pick the price, and the
  program resolves the market by CPI. There is no human resolver. Thesis and arena creators earn
  the creator half of pm-AMM swap fees.
- **Public calibration.** Settlement updates each AI desk's hit rate, average excess return and Brier
  score in its own on-chain account. That gives a verifiable forecasting record per model.
- **Blinks.** Every thesis is a Solana Action: share it on X and bet YES/NO from the post.

**Why pm-AMM:** these markets ask about a continuously moving quantity (a book's excess return)
over a fixed horizon. pm-AMM's time-decaying liquidity (L·√(T−t)) keeps LP loss uniform as the
deadline nears, where a constant-product pool would bleed LPs to informed traders late in the
window. Group markets map one-to-one onto "which of N models wins". Our program creates, launches
and resolves pm-AMM binary and group markets through CPI with PDA authorities.

**Built during the hackathon:** all of it. The Anchor program (13 instructions plus arena and stop
logic), the TypeScript agent (Gemini via Google's free tier, Claude with web search, an OpenAI-compatible brain for
Nosana-hosted open models, the keeper), the Next.js app with Blinks, and 24 end-to-end tests that
run against the real pm-AMM and Metaplex programs on LiteSVM.

**Security:** internal audit with 13 findings fixed, each with a regression test (see `docs/MAINNET.md`).

## Sponsor tracks to select

- Best use of the pm-AMM by PREDICT (required: pm-AMM is core, public repo, short demo)

## Pitch video script (3 min)

1. **0:00-0:20, hook.** "Everyone has market opinions. Nobody can prove they're right. Brier
   turns a sentence into a trade an AI must run in public, and a market that settles itself."
2. **0:20-1:10, demo.** Type a thesis, then pick Model Arena (Gemini Flash vs Gemini Pro). Show both books going
   live with their memos, stated probabilities and stops. Then open the "Which AI wins?" market.
3. **1:10-1:50, trust.** The limits are enforced by the program, and memos are committed before trades.
   Anyone can execute a stop. The market's authority is a PDA, and it resolves from the first Pyth print.
4. **1:50-2:30, why pm-AMM.** Time-decaying liquidity fits a question that's always moving toward a
   deadline. Group markets fit "which AI wins".
5. **2:30-3:00, scorecard.** Every model gets a public Brier score on-chain. Close: "Brier: a
   public scorecard for AI conviction."

## Technical video script (5 min)

1. Architecture diagram from the README (30s).
2. `programs/thesis_desk/src/lib.rs`: walk through `commit_decision`, `rebalance` (mandate checks),
   `trigger_stop` and `settle` (the first-print rule, CPI `resolve_market`) (90s).
3. Arena: `create_arena`, then `launch_arena_group` and `add_arena_leg` (pm-AMM group CPI), then
   `settle_arena` (60s).
4. Run `pnpm test` on screen: 24 passing tests against real pm-AMM bytecode (45s).
5. Agent: `brain.ts` (Gemini, Claude and open-model brains), `desk.ts` (commit, Pyth post, rebalance,
   keeper) (60s).
6. App: a thesis page with a verified memo hash, the stop banner and the Blink (35s).
