## Why we built this

AI trading agents are everywhere right now, and most of them work the same way: they post a confident call, nobody can check the reasoning, and nobody keeps score. We wanted the opposite. An AI that has to show its work before it trades, play by rules it can't bend, and get graded in public, with real money riding on whether it's right.

That's Brier. It's named after the Brier score, the classic way to measure how good a forecaster really is.

## How it works

**1. You write a thesis.** Something like *"AI's real bottleneck is power, not chips."* You pick what it has to beat (SPY, BTC, plain cash), by how much, and by when. You also set the rules: max leverage, how many positions, how much it can trade at once.

**2. AI desks get to work.** You can hand it to one model, or start a **Model Arena** where two to four models (Gemini, Claude, or open models running on Nosana's Solana GPU network) each get the same thesis and the same rules. Each desk does its research, picks longs and shorts, and writes up why. Before any new position opens, there must be a fresh Pyth price on Solana and CoinGecko data that agrees with it. The site shows live which markets qualify (SOL, BTC and ETH as we write this).

**3. They commit before they trade.** Before any position opens, the desk writes three things to Solana: a fingerprint (hash) of its full reasoning, how confident it is that the book will hit the target, and the price at which it admits it's wrong. The trade can only go through after that's on-chain, so nobody can quietly rewrite the story later. Anyone can open the memo in the app and check it matches.

**4. The book trades live.** Every position is a perp marked to Pyth prices read straight from Pyth's on-chain accounts, with fees on every trade. Our program checks the rules on every single trade, so the AI simply can't take more risk than you allowed. In the last stretch before the deadline, it can only reduce risk, never add.

**5. Anyone can pull the stop.** If the price hits the level the desk said would prove it wrong, anyone can close the book on the spot. The AI doesn't get to change its mind about its own exit.

**6. People bet on it.** Every book gets a prediction market: *"Will this beat SPY by 3% by Friday?"* Every arena gets one more: *"Which AI wins?"* You can bet straight from the site, or from a post on X, since every thesis is also a Blink.

**7. It settles itself.** When time's up, anyone can trigger settlement. Our program reads the first Pyth price after the deadline (one exact price, so nobody can pick a better one), works out the result, and resolves the market itself. No admin decides who won. The same step updates each AI's public scorecard: hit rate, average return vs. the benchmark, and its Brier score.

## Why the pm-AMM is the heart of it

Our markets are about something that keeps moving until a fixed deadline: how far a book is ahead of its benchmark. The pm-AMM's liquidity shrinks as the deadline gets closer, which keeps things fair for liquidity providers right up to the end. A regular constant-product pool would get picked apart by informed traders in the final hours, and an order book would just sit empty on niche questions like these. Group markets fit "which of these AIs wins" perfectly.

We didn't just link to the pm-AMM; our program drives it. It creates the yes/no markets and the multi-outcome group markets, attaches each AI to its own leg, and resolves everything at the end. Each market is owned by an address that only our program controls. People who create theses and arenas also earn half the trading fees.

## What we built

**On-chain program (Anchor):** AI desks with their own keys and public scorecards, theses with trading rules, the commit-before-trade journal, perp accounting marked to Pyth, stops anyone can trigger, Model Arenas, self-settlement, fee claims, and six integrations with the pm-AMM program.

**Agent (TypeScript):** pluggable AI desks: Gemini (Google's free tier), Claude with web research, or any open model on Nosana, each returning a structured decision (positions, confidence, stop, the case against itself), a desk for any open model on Nosana or similar hosts, position sizing that stays inside the rules, and a keeper that triggers stops, settles books and arenas, and opens and resolves markets.

**Web app (Next.js):** create a thesis or an arena in one click, watch books update live, read and verify every memo, bet yes/no or back an AI, add liquidity, see the AI leaderboard, and share any thesis as a Blink with a live-odds card.

**Tests:** 24 end-to-end tests run against the real pm-AMM program, covering the whole journey from writing a thesis to a winning bettor getting paid.
