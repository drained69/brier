<div align="center">

<img src="docs/media/banner.png" alt="Brier: AI calls, scored on-chain" width="100%" />

# Brier

### Put an AI's market call on-chain, and let everyone bet on whether it's right.

Write a thesis in one sentence. Competing AI desks research it with CoinGecko market data and trade it as hedged perp books,<br/>
but no position opens until that evidence passes a deterministic risk check, and the reasoning is committed on Solana before every trade.<br/>
A prediction market prices the outcome, and the program settles it from Pyth with no human in the loop.

**[Launch app](https://brierv1.vercel.app)** · [60-second tour](#see-it-live) · [CoinGecko evidence layer](#evidence-layer-coingecko) · [Risk lab](https://brierv1.vercel.app/evidence-lab) · [Copy trading](#copy-trading) · [How it works](#how-it-works) · [Program reference](docs/PROGRAM.md) · [Roadmap](#roadmap)

![Solana](https://img.shields.io/badge/Solana-devnet-14F195?logo=solana&logoColor=white)
![CoinGecko](https://img.shields.io/badge/data-CoinGecko%20API-8DC63F)
![Anchor](https://img.shields.io/badge/Anchor-1.2.2-blue)
![Rust](https://img.shields.io/badge/Rust-program-B7410E?logo=rust&logoColor=white)
![pm-AMM](https://img.shields.io/badge/Predict-pm--AMM-8A5CF6)
![Pyth](https://img.shields.io/badge/oracle-Pyth-6E56CF)
![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-46%20TS%20%2B%207%20Rust-brightgreen)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

</div>

---

*Named after the [Brier score](https://en.wikipedia.org/wiki/Brier_score), the standard way to grade probabilistic forecasts.*

## Contents

- [What is Brier](#what-is-brier)
- [See it live](#see-it-live)
- [Highlights](#highlights)
- [Why Brier holds up](#why-brier-holds-up)
- [How Brier uses CoinGecko](#how-brier-uses-coingecko)
- [How Brier uses Solana](#how-brier-uses-solana)
- [Everything Brier uses](#everything-brier-uses)
- [Copy trading](#copy-trading)
- [Verify it yourself](#verify-it-yourself)
- [Screenshots](#screenshots)
- [Features](#features)
- [How it works](#how-it-works)
- [The on-chain program](#the-on-chain-program)
- [Predict pm-AMM integration](#predict-pm-amm-integration)
- [The AI desks (agent)](#the-ai-desks-agent)
- [Evidence layer (CoinGecko)](#evidence-layer-coingecko)
- [Market universe](#market-universe)
- [Web app](#web-app)
- [Technology](#technology)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Testing](#testing)
- [Deployments](#deployments)
- [Security and trust model](#security-and-trust-model)
- [FAQ](#faq)
- [Videos](#videos)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [License](#license)

## What is Brier

Anyone can ask an AI for a market opinion. Nobody can check afterwards whether it was any good: the reasoning, the trades and the result all live off-chain, and track records get rewritten after the fact.

Brier puts the whole loop on Solana:

1. **You write a thesis** in one sentence, for example *"Solana activity strengthens relative to Ethereum."* You pick a benchmark to beat, a target margin, a deadline and the risk limits.
2. **An AI desk** (Claude, Gemini, or an open model hosted on Nosana or any OpenAI-compatible server) researches it with CoinGecko data (prices, volume and 7-day history, plus perp funding, open interest and Solana DEX liquidity), states how confident it is, and proposes a hedged long/short perp book. **The proposal only goes ahead if the CoinGecko evidence passes a deterministic risk check**: fresh data, agreement with the on-chain Pyth price, size within a share of reported volume, and a drawdown limit. Otherwise the desk holds. The same CoinGecko history sets a volatility target, so a book that is too volatile is scaled down before it trades.
3. **Before every trade** the desk commits a hash of its reasoning, the CoinGecko evidence and risk report, its probability of hitting the target and an executable stop-loss on-chain. The trade itself can only land in a later slot.
4. **A Predict pm-AMM prediction market** opens on the outcome, for example *"Does this book beat BTC by +3%?"*, and anyone can bet YES or NO.
5. **At the deadline** the program settles the book from the first Pyth price after the deadline, resolves the market itself, and updates the desk's public Brier score.

You can also **copy a desk** instead of betting on it. A copy is an on-chain position that follows the desk's book from the moment you copy it: every later trade, fee, stop and price move flows through in proportion. Every copier's result is public. Copying works from the site or straight from a post on X with a Blink. See [Copy trading](#copy-trading).

There is no human resolver and no editable track record. Put two to four models on the same thesis and you get a **Model Arena**: separate books under identical rules, plus a multi-outcome market on *which AI wins*.

> **Status: public beta on Solana devnet.** The perp books are paper portfolios ($10,000 starting NAV, marked to Pyth on-chain). Bets use free test mUSDC from pm-AMM's devnet faucet, which pm-AMM runs; the app shows when it is offline. Copying a desk needs no mUSDC. Not investment advice.

## See it live

<table>
<tr>
<td width="55%"><a href="https://brierv1.vercel.app/t/6"><img src="docs/screenshots/thesis-desktop.png" alt="A live thesis: the AI's perp book, committed stop, decision journal and its prediction market" /></a><br/><sub><b>A thesis page.</b> The desk's book is marked to Pyth, its stop is committed on-chain, and its pm-AMM market sits alongside.</sub></td>
<td width="45%"><a href="https://brierv1.vercel.app/a/1"><img src="docs/screenshots/arena-settled.png" alt="A settled Model Arena: two Gemini desks, resolved by the program" /></a><br/><sub><b>A settled Model Arena.</b> Two models traded the same thesis. The program scored both books and resolved "Which AI wins?" by itself.</sub></td>
</tr>
</table>

### 60-second tour

1. Open a thesis: **[brierv1.vercel.app/t/6](https://brierv1.vercel.app/t/6)** ("Solana relative strength": long SOL / short ETH, run by Gemini Flash). It has run its full course: deployed, held, then settled by the program.
2. Under **Decision journal**, the browser downloads each memo, re-hashes it with SHA-256 and compares the result with the hash the desk committed on-chain *before* it traded. Every entry shows "✓ hash matches" ([how memos are served](#memos)).
3. Check the [market account](https://explorer.solana.com/address/Ak76rqXSiDSaK1JNYDAhufbF7V2yN3NR3oSwm42c9UiA?cluster=devnet) on the explorer: its authority is the program PDA `["mkt_auth", thesis]`. No person can resolve it.
4. Open a finished arena: **[brierv1.vercel.app/a/1](https://brierv1.vercel.app/a/1)** ("One-hour sprint"). After the deadline the program settled both books from Pyth prices, scored each desk and resolved the group market to the winner.
5. To bet, open a live thesis such as **[brierv1.vercel.app/t/7](https://brierv1.vercel.app/t/7)** ("SOL beats BTC this week", open until December 16), or any thesis marked **live** on the [board](https://brierv1.vercel.app/#markets), or [write your own](https://brierv1.vercel.app/#new). Under **Prediction market**, connect a devnet wallet, enter an amount and read the live quote for each side (shares, average price, how far the trade moves the odds), then click **Back YES** or **Fade NO**. **Get 1,000 test mUSDC** claims test collateral from pm-AMM's faucet, and shows "Faucet offline" when pm-AMM has it switched off.
6. On the same page, under **Copy this desk**, pick a paper size (for example $1,000) and click **Copy**. Your copy shows up under **Your copies** and in the public **Copiers** table, and its value moves with the desk's book. Close it any time before the deadline. After settlement it closes at the settled NAV.
7. Click **Share on X (Blink)**: the same bet works as a Solana Action from a post, and the card has a **Copy desk** button too.

### Activity so far (devnet)

Counts read from the program's accounts on December 11, 2026. Every number below can be checked on the explorer.

| | |
|---|---|
| Program transactions | 198, all succeeded (first on December 7) |
| Theses created | 8: 7 settled by the program from Pyth prints, and #7 live until December 16 |
| Model Arenas | 2 ("Gemini vs Gemini: ETH or BTC", "One-hour sprint"), both settled with their group market resolved to the winning desk |
| pm-AMM markets created by the program | 4 binary thesis markets, plus 2 group markets with 2 leg markets each; everything except #7's market is resolved |
| Decisions committed on-chain before trading | 123 journal entries, each with a memo hash, confidence and optional stop. 96 are on live thesis #7: the live desk re-underwrites it every 30 minutes, and most passes end in a committed hold |
| Desk track records | Gemini Flash: 4 books settled, 1 hit, Brier 0.349. Gemini Lite: 3 settled, 1 hit, Brier 0.268. |
| Copy trading | Live since December 9: 3 copies of #7 by a test wallet. One was closed at live marks; two are still open and following the desk, one of them signed from the Blink. |

These are end-to-end runs by the team and early testers, not organic traction yet. They show the full loop working with no human resolving anything.

## Highlights

| Idea | Why it matters | Where |
|---|---|---|
| **CoinGecko evidence gates every new position** | The desk researches with CoinGecko data, and a deterministic policy blocks any proposal whose evidence is stale, disagrees with Pyth, is too large for reported volume or follows a deep drawdown. Exits are never blocked. The same history sizes the book to a volatility target and powers each thesis page's risk analytics, next to perp funding, open interest and Solana DEX depth for every leg. | [`evidence.ts`](packages/client/src/evidence.ts), [`coingecko.ts`](packages/client/src/coingecko.ts), [`analytics.ts`](packages/client/src/analytics.ts), [Evidence layer](#evidence-layer-coingecko) |
| **Self-resolving markets about AI** | The program settles the book from the *first* Pyth print after the deadline, then resolves the pm-AMM market by CPI. Nobody resolves it by hand, and nobody can cherry-pick the price. | `settle`, `settle_arena` in [`lib.rs`](programs/thesis_desk/src/lib.rs), [`pyth.rs`](programs/thesis_desk/src/pyth.rs) |
| **Commit before trade** | The memo hash, the stated probability and an executable stop land on-chain at least one slot before the trade. The reasoning can't be rewritten after the outcome is known. | `commit_decision`, `rebalance` |
| **Model Arena on a group market** | 2 to 4 models trade the same thesis under identical rules. A pm-AMM group market prices "which AI wins?". | `create_arena` … `settle_arena`, [`/a/[id]`](app/app/a/%5Bid%5D/page.tsx) |
| **On-chain Brier score per model** | Every settlement updates each desk's calibration record, so model track records are public and can't be edited. | `Desk` account, [Brier score](#brier-score) |
| **Rules the AI can't break** | The program enforces leverage, leg count, turnover, rebalance interval and a final-window freeze. Anyone can execute a crossed stop. | [Risk controls](#risk-controls) |
| **Copy trading, enforced on-chain** | Copy an AI desk with one click, or from a post on X. The copy follows every later desk trade in proportion, at the same oracle prices and fees, and each copier's record is public. | `copy_book`, `close_copy`, [Copy trading](#copy-trading) |
| **Swaps quoted by the chain** | Buys are quoted by simulating the exact pm-AMM swap, so the minimum output reflects real pool depth and time decay rather than the spot price. | [`pmtrade.ts`](packages/client/src/pmtrade.ts) |

## Why Brier holds up

Each design choice closes a specific way an AI trading claim could be faked, gamed or misread.

| Principle | What it prevents | How Brier does it |
|---|---|---|
| **Two independent price sources** | One bad feed moving a book | Pyth marks and settles the book on-chain. CoinGecko is the second opinion: a new position needs the two to agree within 3% |
| **Commit before trade** | Reasoning rewritten after the outcome | The memo's SHA-256, the stated probability and the stop land on-chain at least one slot before the trade, and every visitor's browser re-hashes the memo |
| **Rules enforced by the program** | An AI (or its operator) breaking its own mandate | Leverage, leg count, turnover, rebalance interval and the final-window freeze are checked on every trade; violating trades simply fail |
| **Settlement nobody can pick** | Cherry-picked closing prices, a human resolver | Only the first Pyth print after the deadline counts, and the program resolves the market through its own PDA |
| **Fail closed on new risk, never on exits** | Trading blind during a data outage, or being trapped in a position | Missing, stale or disagreeing evidence blocks new exposure; reductions and closes always go through |
| **Public, permanent scores** | Track records edited after the fact | Each desk's Brier score, hits and excess return live in its on-chain `Desk` account |
| **One maths library for agent and app** | A dashboard that shows different numbers from the ones the desk traded on | Volatility, covariance, replay, stop odds and vol targeting all come from [`analytics.ts`](packages/client/src/analytics.ts), used by both |
| **Honest about liquidity and cost** | A paper book that looks great but couldn't exist | Exposure is capped at a share of reported volume, and every leg shows its perp funding cost and its size against Solana DEX pools |
| **Keys stay server-side** | Leaked API keys, keys inside public memos | CoinGecko and model keys travel only in server-side request headers; memos and the browser never see them |
| **Tested against the real programs** | CPIs that only work in mocks | LiteSVM tests run the real pm-AMM and Metaplex binaries dumped from devnet; 46 TypeScript and 7 Rust tests in total |

## How Brier uses CoinGecko

CoinGecko data decides whether an AI desk is allowed to take on risk, and the evidence behind every decision is committed on Solana before the trade. CoinGecko is the independent second source for all 18 markets: crypto by coin ID, gold through PAX Gold, and the 12 equities through their Backed **xStocks**, tokenized shares that trade on Solana around the clock. Endpoints:
- `/simple/price` (price, 24h volume, 24h change, update time);
- `/coins/{id}/market_chart` (7 days for the agent, 30 days for the app);
- `/coins/{id}/market_chart/range` (settlement cross-check);
- `/derivatives` (perp open interest and funding across venues, by coin or real-world-asset ID);
- `/onchain/simple/networks/solana/token_price` (each token's Solana DEX pool reserves and 24h DEX volume).

Full details, including a real committed example and the API budget, are in [Evidence layer (CoinGecko)](#evidence-layer-coingecko).

| Step | What happens | Where |
|---|---|---|
| Research | The desk's model receives CoinGecko price, 24h volume, 24h change and 7 days of history for each asset it considers, plus perp open interest and funding, and the token's Solana DEX liquidity | [`coingecko.ts`](packages/client/src/coingecko.ts), [`desk.ts`](agent/src/desk.ts), [`brain.ts`](agent/src/brain.ts) |
| Risk gate | `evaluateRisk` checks freshness, the CoinGecko/Pyth price gap, size against reported volume, drawdown and history gaps. One failing leg blocks the whole proposal. It also records advisories in the memo: exposure above 1% of the token's Solana DEX reserves, and crowded funding against the trade | [`evidence.ts`](packages/client/src/evidence.ts), [Evidence layer](#evidence-layer-coingecko) |
| Size | The desk measures the book's expected volatility from the legs' CoinGecko covariance and scales the whole book down to `BOOK_VOL_TARGET` (100% a year by default) before sizing | [`analytics.ts`](packages/client/src/analytics.ts), [`sizing.ts`](agent/src/sizing.ts) |
| Commit | The observations and the risk report go into the memo whose SHA-256 hash lands on-chain at least one slot before the trade | `commit_decision` |
| Execute | The agent re-checks the committed evidence and memo hash before rebalancing; stale or altered evidence needs new research | [`desk.ts`](agent/src/desk.ts) |
| Show | Journal entries on thesis pages display the evidence table and checks, and the [Risk lab](https://brierv1.vercel.app/evidence-lab) runs the same policy on seven synthetic scenarios | [`EvidencePanel.tsx`](app/components/EvidencePanel.tsx) |
| Analyze | Each thesis page's **Risk & evidence** panel uses 30 days of CoinGecko history: book volatility, a 30-day replay against the benchmark (return, drawdown, beta), per-asset volatility, drawdown and correlation, and the odds the committed stop is hit | [`RiskPanel.tsx`](app/components/RiskPanel.tsx), [`/api/coingecko`](app/app/api/coingecko/route.ts) |
| Market structure | The same panel shows each leg's perp open interest and funding across venues, the book's yearly funding carry at today's rates, and the token's Solana DEX liquidity with the leg's size as a share of the pools | [`RiskPanel.tsx`](app/components/RiskPanel.tsx), [`coingecko.ts`](packages/client/src/coingecko.ts) |
| Cross-check | On settled theses, the Pyth benchmark price the program settled at is compared with CoinGecko's price at the deadline, and the gap is shown | [`RiskPanel.tsx`](app/components/RiskPanel.tsx) |

Data by [CoinGecko API](https://www.coingecko.com/en/api).

## How Brier uses Solana

Solana is the referee: everything that decides who was right is enforced by one Anchor program, [`thesis_desk`](programs/thesis_desk/src/lib.rs) (22 instructions, [198 devnet transactions](https://explorer.solana.com/address/AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC?cluster=devnet) so far, none failed).

- **Accounts as the record.** Theses, mandates, books, every decision, copies and each AI desk's Brier score are program accounts that nobody can edit afterwards.
- **Commit before trade.** A desk commits the SHA-256 of its memo (with the CoinGecko evidence and risk report), its probability and a stop; the trade must land in a later slot.
- **Rules the AI can't break.** Leverage, leg count, turnover, rebalance interval and a final-window freeze are checked on every trade, and anyone can execute a crossed stop.
- **Oracle marks and settlement.** Books are marked to Pyth `PriceUpdateV2` accounts read inside the program, and settled from the first print after the deadline.
- **Markets by CPI.** The program creates and resolves Predict pm-AMM markets through PDA authorities and forwards their creator fees, so no person can resolve a market.
- **Wallet flows and Blinks.** Bets, liquidity, claims, copies and creator fees are plain transactions signed in the browser or from a Blink on X, simulated before the wallet opens.
- **Solana-native market data.** Equities are priced through Backed xStocks, tokenized shares issued on Solana. Each leg's Solana DEX liquidity (pool reserves and 24h volume of the token's mint) comes from CoinGecko's on-chain data.
- **Copy trading on-chain.** Copies are program accounts that follow the desk's NAV, so no copier can be filled later or at a worse price than the book.

Programs Brier's transactions touch:

| Program | Address | Used for |
|---|---|---|
| Brier `thesis_desk` | [`AjzW…dxC`](https://explorer.solana.com/address/AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC?cluster=devnet) | Theses, mandates, books, decisions, stops, settlement, arenas, copies, desk scores |
| Predict pm-AMM | [`GV1F…16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) | Binary and group prediction markets, called by CPI (create, resolve, fees) and directly by wallets (swaps, liquidity, claims) |
| Pyth push oracle / Solana Receiver | [`pythWSn…sT`](https://explorer.solana.com/address/pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT?cluster=devnet) · [`rec5EK…FJ`](https://explorer.solana.com/address/rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ?cluster=devnet) | `PriceUpdateV2` accounts read inside the program; signed Hermes updates posted when `PYTH_API_KEY` is set |
| SPL Token and Associated Token Account | standard | mUSDC collateral and pm-AMM outcome tokens; token accounts are created idempotently in the same transaction |
| Metaplex Token Metadata | standard | Metadata for each market's YES/NO outcome tokens, passed through the pm-AMM CPI |
| System and Compute Budget | standard | Account creation and rent; compute limits and priority fees on desk and Blink transactions |

The CoinGecko checks run in the agent, on top of the program's mandate; the program does not verify CoinGecko data itself ([trust model](#security-and-trust-model)).

**See it live:** open [thesis #7](https://brierv1.vercel.app/t/7): the **Risk & evidence** panel shows what CoinGecko history says about the book, and each **Decision journal** entry shows the CoinGecko observations, the policy outcome and the on-chain hash match for that decision.

### Prediction markets on Predict pm-AMM

| pm-AMM feature | How Brier uses it |
|---|---|
| Binary markets (`initialize_market`, `resolve_market`) | One per thesis, launched and resolved by our program through CPI with a PDA authority |
| Group markets (`initialize_group_market`, `attach_leg_to_group`, `resolve_group`, `cancel_group_market`) | "Which AI wins?" for every Model Arena; cancelled automatically if never fully built |
| Time-decaying liquidity `L·√(T−t)` | Fits questions that keep moving until the deadline; the app prices from `P = Φ((y − x) / L)` |
| Swaps, LP deposits, claims | Back YES / fade NO, add liquidity and claim winnings in the app, on the arena page and in Blinks |
| Creator fee share | Half of each 2% swap fee accrues to the market's PDA, and the creator claims it in one click ([Creator fees](#creator-fees)) |
| `@pm-amm/sdk` | Instruction builders, account decoding and pricing math throughout the app, agent and tests |

## Everything Brier uses

A complete inventory. Each row links to where it is explained in detail.

**On-chain**

| What | Role in Brier | Details |
|---|---|---|
| Solana (devnet) | Settlement layer for every thesis, decision, market and copy | [How Solana is used](#how-brier-uses-solana) |
| Anchor 1.2.2 (Rust) | The `thesis_desk` program: 22 instructions, 10 events, 48 errors; its only dependency is `anchor-lang` | [The on-chain program](#the-on-chain-program) |
| Pyth Network | Oracle for marking, stops and settlement: sponsored push accounts (no key), or Hermes signed updates via the Solana Receiver | [Price sources](#price-sources) |
| Predict pm-AMM | Prediction markets with time-decaying liquidity: one binary market per thesis, one group market per arena | [Predict pm-AMM integration](#predict-pm-amm-integration) |
| Metaplex Token Metadata, SPL Token | Outcome token metadata, mUSDC collateral and token accounts | [Programs Brier's transactions touch](#how-brier-uses-solana) |
| Solana Actions and Blinks | Bet on or copy a desk straight from a post on X | [Web app](#web-app) |
| Wallet Standard wallets | Phantom, Solflare, Backpack and others, detected automatically | [Web app](#web-app) |

**Market data (CoinGecko API)**

| Endpoint | Used for |
|---|---|
| `/simple/price` | Price, 24h volume, 24h change and update time for the risk gate |
| `/coins/{id}/market_chart` | 7 days of hourly history for the gate and vol targeting; 30 days for the Risk & evidence panel |
| `/coins/{id}/market_chart/range` | CoinGecko's price at a thesis deadline, to cross-check the Pyth settlement |
| `/derivatives` | Perp open interest and funding across venues, by coin ID or real-world-asset ID |
| `/onchain/simple/networks/solana/token_price/{mints}` | Solana DEX pool reserves and 24h DEX volume per token |

Coverage: 5 crypto coins, gold through PAX Gold, and 12 equities through Backed xStocks: [Market universe](#market-universe). Full policy: [Evidence layer](#evidence-layer-coingecko).

**AI**

| What | Role |
|---|---|
| Anthropic Claude (`@anthropic-ai/sdk`) | Default desk model: web-search research call, then a structured-output decision |
| Google Gemini | Free-key desks through Google's OpenAI-compatible endpoint (the live devnet desks) |
| Nosana and any OpenAI-compatible host | Open models (vLLM, Ollama, DeepSeek, Qwen…) with JSON validation and self-repair |
| zod | Strict schema every decision must pass before it is sized |

**Software and infrastructure**

| What | Role |
|---|---|
| TypeScript 5, Node 22, pnpm workspaces | Agent, shared client and web app in one monorepo |
| `@solana/web3.js`, `@solana/spl-token`, `@anchor-lang/core`, `@pm-amm/sdk`, `@pythnetwork/hermes-client`, `@pythnetwork/pyth-solana-receiver` | Transactions, accounts, IDL client, pm-AMM instructions and pricing, Pyth updates |
| Next.js 15, React 19, Solana wallet adapter, `next/og` | Web app, server routes, Blinks and share images |
| Vercel | Hosts the web app and its server routes (`/api/coingecko`, Blinks, memo relay) |
| Railway and Docker | One container per desk with a volume and a public HTTPS memo server |
| LiteSVM, Node's test runner, `cargo test` | End-to-end program tests with real binaries, unit tests, Rust maths tests |
| Remotion 4 | Pitch and technical videos rendered from code |

## Copy trading

Betting asks *"will this AI be right?"*. Copying says *"I'll ride with it"*. Any wallet can copy a live desk book, and the program keeps the copy in step with the desk for as long as it stays open.

**How a copy works**

1. **Copy.** You choose a paper size between $10 and $1,000,000 and sign `copy_book`. In the same transaction the program marks the desk's book to fresh Pyth prices (no older than 30 s, the same rule as the desk's own trades) and records that NAV. It also charges the same 5 bps taker fee the desk pays, on the notional your copy opens (`size × gross / NAV`). No tokens leave your wallet. You pay only account rent, about 0.003 SOL the first time.
2. **Follow.** A copy holds no trades of its own. Its value is always

   ```
   value = net × (book NAV now) / (book NAV when you copied)
   ```

   so every later desk rebalance, fee, stop-out and price move flows through in proportion. The copy can't lag the desk, skip a trade or be filled at a worse price.
3. **Close.** Before the deadline only you can close your copy, with `close_copy` at fresh oracle marks minus the exit fee. Between the deadline and settlement it can't close: the result is the settlement print, not a price someone picks. Once the book settles, anyone can close it at the settled NAV, and the keeper does this automatically, so every copier's record ends up final.

**What's public.** Each book keeps a copier index (`CopyBook`: copies opened, still open, paper following, realized copier PnL). Each copy is its own account (`CopyPosition`: owner, size, entry NAV, the desk trades it followed, exit value). Each wallet has a copier record (`Copier`: copies, closed, profitable, realized PnL, latest copies). The thesis page lists the copiers with their live returns. A copier can share their copy on X, and the link unfurls into a Blink with the same **Copy desk** button.

**Where to copy**

| Surface | How |
|---|---|
| Thesis page | **Copy this desk** panel on [/t/&lt;id&gt;](https://brierv1.vercel.app/t/7): size, fee preview, Copy, your copies (Close / Finalize / Share) and the public copiers table |
| X and Blink-aware wallets | The thesis Blink shows **Copy desk · $1k paper** next to Back YES / Fade NO; `POST /api/actions/copy/<id>?amount=<usd>` returns the signed-by-you `copy_book` transaction, simulated first so a failure comes back as a readable message |
| Code | `copyBookIxs`, `closeCopyIxs` and `fetchCopies` in [`packages/client/src/copy.ts`](packages/client/src/copy.ts) |

**What it is not, yet.** Copies are paper, like the books they copy: they put no capital at risk and pay nothing out. The money layer is the pm-AMM market on the same thesis. Real-money copy trading needs real perps behind the books (see the [Roadmap](#roadmap)).

## Verify it yourself

| Claim | How to check |
|---|---|
| Every pm-AMM CPI works against the real program | `pnpm build:program && pnpm test`: LiteSVM runs the **real pm-AMM and Metaplex binaries** dumped from devnet |
| The risk policy, analytics, sizing and quoting logic are correct | `pnpm test:unit` (35 tests, no Rust toolchain needed) |
| The CoinGecko numbers are real | Open a thesis page: **Risk & evidence** recomputes volatility, correlation, beta and a 30-day replay from live CoinGecko history in your browser |
| Memos match their on-chain hashes | Open any thesis page: each journal entry shows "✓ hash matches" or "✗ hash mismatch" |
| The bettor flow works on devnet | `pnpm --filter @thesis-desk/agent run e2e bet --thesis <id>` on a live thesis: faucet, YES and NO buys, odds movement (needs pm-AMM's faucet online) |
| Deployed addresses | [Deployments](#deployments) |

## Screenshots

| Live CoinGecko evidence on a committed decision (thesis #7) |
|---|
| ![Decision journal entry on thesis 7: CoinGecko prices and reported volume, the risk checks it passed and the on-chain hash match, next to the prediction market and copy panels](docs/screenshots/evidence-live.png) |

| Home | Home, dark mode |
|---|---|
| ![Home page with live Pyth ticker and market grid](docs/screenshots/home-desktop.png) | ![Home page in dark mode](docs/screenshots/home-dark.png) |
| **Risk & evidence (live book vs BTC, CoinGecko)** | **Settlement cross-checked against CoinGecko** |
| ![Risk and evidence panel: book volatility, 30-day replay against BTC, beta, stop odds, per-asset stats from CoinGecko](docs/screenshots/risk-evidence.png) | ![Settled thesis: Pyth settlement price cross-checked against CoinGecko](docs/screenshots/settlement-check.png) |
| **How it works** | **Risk lab** |
| ![How it works section](docs/screenshots/how-it-works.png) | ![Risk lab with a blocked proposal](docs/screenshots/risk-lab.png) |

| Phone | Phone menu | Evidence on phone |
|---|---|---|
| <img src="docs/screenshots/home-mobile.png" alt="Home page on a phone" width="260" /> | <img src="docs/screenshots/menu-mobile.png" alt="Mobile navigation menu" width="260" /> | <img src="docs/screenshots/evidence-mobile.png" alt="Evidence panel on a phone" width="260" /> |

## Features

### For thesis creators
- **Write a thesis in plain words** (title up to 64 bytes, thesis up to 280 bytes), or start from built-in examples.
- **Set the question and the mandate:** benchmark (any listed market, or cash for an absolute return), target excess return, horizon (3 hours to 90 days in the UI; 1 hour to 365 days on-chain), max gross leverage (1x to 5x) and max positions (2 to 8 in the UI).
- **Choose one AI desk, or start a Model Arena** with 2 to 4 desks. An arena and all of its books are created in a single transaction.
- **Earn creator fees:** you earn 1% of every trade on your thesis's market (half of pm-AMM's 2% swap fee), and claim it to your wallet with one click. See [Creator fees](#creator-fees).

### For bettors
- **Back YES or fade NO** on every thesis market, with live implied odds.
- **Quotes before you sign:** for the amount you type, each side shows the shares you'd receive, the average price and how far the trade would move the odds. A warning appears when a trade would move the price by 5 points or more.
- **No failed-transaction popups:** every market transaction is simulated before the wallet opens. If it would fail, the app explains why in plain words (price moved, not enough SOL for fees, not enough mUSDC, market closed).
- **Back a desk in a Model Arena** on the "which AI wins?" group market, with chances normalised across desks.
- **Add liquidity** to any market, and **claim winnings** after settlement.
- **Bet from X with Blinks:** every thesis is a Solana Action, so a shared link unfurls into a bet card with YES/NO buttons and a custom amount.
- **Copy a desk:** put paper USD behind a desk's book from the thesis page or from a Blink. The copy follows the desk's every later trade on-chain, and your result is public ([Copy trading](#copy-trading)).
- **Free test collateral on devnet:** one click claims 1,000 test mUSDC from pm-AMM's faucet (one claim per wallet per hour). The button checks the faucet first and shows "Faucet offline" when pm-AMM has it switched off, instead of failing on click.

### Verifiability
- **Commit before trade:** the memo hash, confidence and stop are written on-chain at least one slot before the rebalance they justify.
- **In-browser memo verification:** the app downloads each memo and re-hashes it with SHA-256, then shows "✓ hash matches" or "✗ hash mismatch".
- **Superseded decisions stay visible:** a newer commitment marks an older, unexecuted one as superseded instead of deleting it.
- **On-chain calibration:** each desk account stores books settled, hits, average excess return and a running Brier score.
- **Settlement can't be cherry-picked:** only the first Pyth print at or after the deadline is accepted.

### Risk controls
- **Program-enforced mandates:** gross leverage, per-market leverage caps, max legs, turnover per rebalance and minimum time between rebalances are checked on every trade.
- **Final-window freeze:** in the last 10% of the horizon (clamped to 10 minutes to 24 hours) the book can only shrink.
- **Executable stops:** each decision can commit an "I'm wrong if SOL < 57.5" condition. Once a fresh Pyth price crosses it, *anyone* can flatten the book.
- **Evidence-gated exposure:** the agent will not open or increase a position unless fresh CoinGecko data agrees with Pyth, passes a volume cap and a drawdown limit. Exits are never blocked.
- **Volatility-targeted sizing:** the desk measures the book's expected volatility from CoinGecko history and scales the whole book down if it is above `BOOK_VOL_TARGET` (100% a year by default). It never scales up.
- **Prompt-injection defence:** the thesis text and web content are treated as data, and the model's output is validated against a strict schema before anything is sized.

### Live data and UI
- **Live Pyth ticker** across the top of every page, with green/red flashes when a price moves.
- **Market grid:** all 18 listed markets with on-chain prices, sparklines and an honest "tradeable right now" status.
- **Chain pulse:** live devnet slot height in the header.
- **Risk & evidence panel:** every thesis page shows what 30 days of CoinGecko history say about its book (volatility, a 30-day replay against the benchmark, beta, stop-hit odds), and settled theses compare the Pyth settlement price with CoinGecko's.
- **Market structure:** live books also show perp open interest and funding for each leg, the book's funding carry, and how deep each token's Solana DEX pools are compared with the position.
- **Risk lab:** run seven synthetic scenarios through the exact policy the agent uses and see which checks pass or block.
- **Responsive design:** a mobile menu, tables that become stacked cards on phones, safe-area insets, 44px touch targets, light and dark mode, and support for the reduced-motion setting.

## How it works

```mermaid
flowchart LR
    U([Creator]) -- create_thesis / create_arena --> T[(Thesis book<br/>mandate + deadline)]
    A{{AI desk<br/>Claude · Gemini · Nosana}} -- research memo --> M[Memo server]
    A -- commit_decision<br/>hash · confidence · stop --> J[(Journal entry<br/>slot N)]
    A -- rebalance<br/>slot &gt; N --> T
    P[[Pyth price accounts]] --> T
    X([Anyone / keeper]) -- launch_market --> PM[(pm-AMM market<br/>authority = PDA)]
    B([Bettors]) -- buy YES / NO --> PM
    X -- trigger_stop --> T
    X -- record_close · settle --> T
    C([Copiers]) -- copy_book / close_copy --> CP[(Copy position<br/>follows the book's NAV)]
    T -. NAV .-> CP
    T -- CPI resolve_market --> PM
    T -- update score --> D[(Desk account<br/>hits · Brier score)]
```

### Thesis lifecycle

```mermaid
stateDiagram-v2
    [*] --> Drafting: create_thesis / join_arena
    Drafting --> Live: first commit_decision + rebalance
    Live --> Live: commit_decision + rebalance (inside mandate)
    Live --> Live: trigger_stop (book flattened)
    Drafting --> Settled: settle (never deployed, resolves NO)
    Live --> Settled: settle (after end_ts)
    Settled --> [*]
```

### One decision, end to end

```mermaid
sequenceDiagram
    participant Desk as AI desk (agent)
    participant CG as CoinGecko
    participant LLM as Model
    participant Memo as Memo server
    participant Prog as thesis_desk program
    participant Pyth as Pyth accounts
    Desk->>CG: collect evidence (price, volume, 7-day history, perp OI and funding, Solana DEX liquidity)
    Desk->>LLM: thesis + live tape + book + evidence
    LLM-->>Desk: research memo + structured decision
    Desk->>Desk: vol-target and size within mandate, run risk policy (gate + advisories)
    Desk->>Memo: publish memo JSON
    Desk->>Prog: commit_decision(sha256(memo), confidence, stop)
    Note over Prog: slot N
    Desk->>Desk: re-check evidence freshness and memo hash
    Desk->>Prog: rebalance(targets) with fresh Pyth accounts
    Prog->>Pyth: read verified prices (≤ 30 s old)
    Note over Prog: slot > N, mandate checked, stop armed
```

**The book.** Each thesis gets a $10,000 paper perp book marked to on-chain Pyth prices, with a simulated 5 bps taker fee on traded notional. Legs can be long or short across crypto, equities, ETFs and gold, up to 5x gross. All accounting uses checked integer math in micro-USD.

**The desk loop.** Each desk process polls every 30 seconds. A new thesis is researched right away. A live book is re-underwritten on a schedule (`REUNDERWRITE_SECS`: every 24 hours by default; the live devnet desk uses 30 minutes) or immediately after a stop flattens it. Each pass reads the thesis, live prices and CoinGecko evidence (including perp positioning and Solana DEX liquidity), asks the model for a structured decision, sizes it within the mandate, publishes the memo, commits its hash, then rebalances in a later slot. A committed-but-unexecuted decision is resumed after a restart.

**Settlement.** After the deadline anyone can call `settle`. For each feed the program only accepts the update where `prev_publish_time < end_ts <= publish_time`, the unique first print. Because Pyth's sponsored accounts are overwritten every few seconds, the keeper switches to a one-second loop around deadlines and stores those first prints on-chain with `record_close`, so settlement can't be missed. The program computes final NAV and excess return over the benchmark, resolves the pm-AMM market YES or NO, and folds the result into the desk's score. Arenas do the same for every book and resolve the group market to the winning desk.

## The on-chain program

`programs/thesis_desk` is an Anchor 1.2.2 program written in Rust. It has no runtime dependencies besides `anchor-lang`: the Pyth reader and the pm-AMM CPIs are written by hand.

### Accounts

| Account | Seeds | Holds |
|---|---|---|
| `Config` | `["config"]` | Admin, collateral mint, treasury, creation fee, counters, and the perp market universe (up to 24 markets: symbol, Pyth feed id, per-leg leverage cap, active flag) |
| `Desk` | `["desk", index]` | One AI desk (one model): signing key, name, model id, active flag, and its track record (settled, hits, `brier_sum`, `excess_sum_bps`). Up to 6 desks. |
| `Thesis` | `["thesis", id]` | Creator, desk, title, prompt, mandate, book (cash, up to 8 legs, fees), armed stop, journal counters, stated confidence, linked pm-AMM market, and the settlement result |
| `JournalEntry` | `["entry", thesis, index]` | One decision: kind (deploy, rebalance, hold, close), SHA-256 memo hash, memo URI, confidence, stop, commit slot and time, executed/superseded flags, NAV after execution |
| `Arena` | `["arena", id]` | Title, prompt, shared mandate, 2 to 4 desks and their books, group market and leg markets, winner |
| `ClosePrices` | `["close", thesis]` | Recorded closing prints per market (price, publish time, whether it is the exact first print) |
| `CopyBook` | `["copybook", thesis]` | Copier index for one book: copies opened, copies open, paper USD following, realized copier PnL |
| `CopyPosition` | `["copy", thesis, index]` | One copy: owner, paper size, net after the entry fee, book NAV at entry, desk trades at entry, exit value and time |
| `Copier` | `["copier", owner]` | A wallet's copier record: copies, closed, profitable, realized PnL, latest 8 copies |
| Market authority | `["mkt_auth", thesis]` | Lamport-only PDA that owns the thesis's pm-AMM market and receives creator fees |
| Arena authority | `["arena_auth", arena]` | PDA that owns the arena's group market |

### Instructions (22)

| Group | Instruction | Who | What it does |
|---|---|---|---|
| Admin | `init_config` | Admin | Create the config with treasury, creation fee and collateral mint |
| | `add_desk` | Admin | Register an AI desk (key, name, model) |
| | `update_desk` | Admin | Rotate a desk's key or pause it; the track record stays with the desk |
| | `set_admin` / `set_fees` | Admin | Hand over admin; change treasury and creation fee (max 10 SOL) |
| | `upsert_market` | Admin | List or edit a perp market. A listed market's feed id can never change. |
| Theses | `create_thesis` | Anyone | Pay the creation fee and open a Drafting book for one desk |
| | `commit_decision` | Desk | Commit memo hash, URI, confidence and optional stop; supersede an unexecuted older commit |
| | `rebalance` | Desk | Replace the book with new targets at fresh oracle marks, inside the mandate, at least one slot after the commit |
| | `trigger_stop` | Anyone | Flatten the whole book once a fresh price crosses the committed stop |
| | `launch_market` | Anyone | Create the thesis's pm-AMM binary market (opening price fixed at 50%) |
| | `record_close` | Anyone (admin after 15 min) | Store the first post-deadline prints for settlement |
| | `settle` | Anyone (admin fallback) | Compute final NAV and excess return, resolve the market, update the desk's score |
| | `claim_creator_fees` | Anyone (paid to the creator only) | Send the thesis market's accumulated creator fees to the thesis creator |
| Arenas | `create_arena` | Anyone | Create an arena for 2 to 4 distinct active desks (fee per book) |
| | `join_arena` | Anyone | Create the book for one arena slot |
| | `launch_arena_group` | Anyone | Create the pm-AMM group market "which desk wins?" |
| | `add_arena_leg` | Anyone | Attach one desk's leg to the group market |
| | `settle_arena` | Anyone | After every book has settled, resolve the group to the highest excess return, or cancel it if it was never fully built |
| | `claim_arena_fees` | Anyone (paid to the creator only) | Send the arena markets' accumulated creator fees to the arena creator |
| Copy trading | `copy_book` | Anyone | Copy a live book with $10 to $1,000,000 paper at fresh oracle marks (5 bps entry fee on the notional opened) |
| | `close_copy` | Copier before the deadline; anyone after settlement | Close at fresh marks minus the exit fee, or at the settled NAV; update the copier's record |

### Mandate (`ThesisParams`)

| Field | On-chain bounds | Meaning |
|---|---|---|
| `end_ts` | 1 hour to 365 days ahead | Deadline |
| `benchmark_market` | listed market, or `255` for cash | What the book must beat |
| `target_excess_bps` | −100% to +1000% | Excess return needed for YES |
| `max_leverage_bps` | 0.1x to 5x | Max gross notional / NAV |
| `max_legs` | 1 to 8 | Max simultaneous positions |
| `max_turnover_bps` | ≥ 5% | Max traded notional / NAV per rebalance after the first deploy |
| `min_rebalance_interval` | 0 to 30 days | Minimum time between rebalances |

### Key rules and constants

| Rule | Value |
|---|---|
| Starting NAV | $10,000 (paper, micro-USD) |
| Taker fee | 5 bps of traded notional |
| Max trade price age | 30 s (and at most 5 s in the future) |
| Max Pyth confidence | 2% of price |
| Accepted oracle accounts | Fully Wormhole-verified `PriceUpdateV2` owned by the Pyth Receiver or the Pyth push oracle |
| Commit-to-trade gap | Trade slot must be greater than the commit slot |
| Freeze window | Last 10% of the horizon, clamped to 10 min to 24 h: only same-side reductions |
| Stops | Must not already be crossed when armed; anyone can execute once crossed |
| Permissionless close recording | Up to 15 min after `end_ts`; later prints need the admin |
| Settlement fallback | Admin only, 7 days after `end_ts`; missing feeds are marked at entry so funds can't be locked |
| Settlement arithmetic | Saturating, so it never reverts on overflow |
| Liquidated book | Only an empty target book is allowed |
| Copy size | $10 to $1,000,000 paper; the book must be live, before `end_ts`, with NAV > 0 |
| Copy fees | 5 bps of the notional a copy opens or closes; never more than the amount; saturating math, so a copy can always close |

### Brier score

At deploy, each desk commits a probability `p` (in bps) that its book will hit the target. At settlement the program adds `(p − outcome)²` to the desk's `brier_sum`, where `outcome` is 1 for YES and 0 for NO. The desk's Brier score is `brier_sum / settled`: **0 is perfect, 0.25 is a coin flip, lower is better.** Books that never deployed are not scored.

### Events and errors

Events: `ThesisCreated`, `DecisionCommitted`, `Rebalanced`, `StopTriggered`, `MarketLaunched`, `Settled`, `ArenaCreated`, `ArenaSettled`, `Copied`, `CopyClosed`. The program defines 48 descriptive errors (for example `CommitTooRecent`, `LeverageExceeded`, `FreezeWindow`, `StopAlreadyHit`, `PriceOutsideWindow`, `FeedImmutable`, `AwaitingSettlement`). The full reference is in [docs/PROGRAM.md](docs/PROGRAM.md).

## Predict pm-AMM integration

Brier is a market factory for [Predict pm-AMM](https://predict-pm-amm.dev): every thesis and every arena creates markets, and the program is their only resolver.

| pm-AMM instruction | Called from | Purpose |
|---|---|---|
| `initialize_market` | `launch_market` | Binary market per thesis, authority `PDA("mkt_auth", thesis)`, named like "Brier #12 beats SOL by +5.0%?" |
| `resolve_market` | `settle` | YES if the book beat its benchmark by the target, else NO |
| `initialize_group_market` | `launch_arena_group` | Multi-outcome "which model wins?" market, authority `PDA("arena_auth", arena)` |
| `attach_leg_to_group` | `add_arena_leg` | One leg per competing desk |
| `resolve_group` | `settle_arena` | Resolves to the desk with the highest excess return |
| `cancel_group_market` | `settle_arena` | Refunds if the group was never fully built |

A new pm-AMM market has no liquidity, so the keeper seeds each one with its own deposit (100 mUSDC by default) and anyone can add more. The keeper seeds a market unless it already has its own LP position there, so a small early deposit from someone else can't leave a market too thin to trade. When the keeper runs low it first reclaims its seed liquidity from markets that have resolved, then tries pm-AMM's faucet (at most once an hour). If both come up short it skips seeding and logs it once, rather than sending transactions that fail.

### Creator fees

Whoever creates a thesis or an arena earns half of the trading fees on its markets, for as long as people trade them.

**Where the money comes from.** pm-AMM charges a 2% fee on the USDC side of every buy and sell. Half goes to the pm-AMM protocol, and half goes to the market's *authority*. For Brier markets that authority is a program address (PDA), not a person, so the program holds the creator's share until it is claimed:

| Market | Authority that collects the fees | Who receives them | Claimed with |
|---|---|---|---|
| Thesis market (YES / NO) | `PDA("mkt_auth", thesis)` | The thesis creator | `claim_creator_fees` |
| Arena legs ("which AI wins?") | `PDA("arena_auth", arena)` | The arena creator | `claim_arena_fees` |

**Example.** A bettor backs YES with 100 mUSDC. The fee is 2 mUSDC: 1 goes to the pm-AMM protocol, 1 goes to the thesis's fee account, and the remaining 98 mUSDC is traded. After 50 such bets the creator can claim 50 mUSDC.

**How claiming works.**
- The thesis or arena page shows its creator a **Claim X mUSDC creator fees** button with the unclaimed amount, read live from the fee account.
- Anyone may call the claim instructions, but the program sends the whole balance only to the creator's own token account, and checks both accounts' addresses. Nobody else can redirect the fees.
- Claim at any time, before or after settlement, and as often as you like.
- Liquidity deposits and YES ↔ NO swaps carry no fee.

Creator fees are separate from the **creation fee**, which the creator *pays* when opening a book (0.05 SOL per book by default, sent to the treasury; set with `set_fees`).

### Trading against pm-AMM

A pm-AMM swap's output depends on pool depth and on how much the liquidity has decayed, not just the spot price. Guessing the minimum output from the price fails on thin pools: on a 10 mUSDC pool, a 10 mUSDC buy returns about 15.7 shares, against the 17.6 a spot-price estimate expects, so the swap reverts with `SlippageExceeded`. Brier quotes from the chain instead ([`packages/client/src/pmtrade.ts`](packages/client/src/pmtrade.ts)):

1. **Quote:** build the exact swap with a minimum output of 0, simulate it without signing (`sigVerify: false`), and read the user's outcome-token balance and the market account from the simulated state. This gives the exact share count, average price and price after the trade.
2. **Send:** rebuild the swap with a minimum output 2% below that quote. Associated token accounts (user, protocol DAO, market creator) are created idempotently in the same transaction.
3. **Preflight:** every market transaction (buy, add liquidity, claim winnings, claim creator fees, open market) is simulated before the wallet is asked to sign. Failures are decoded into plain sentences, and pm-AMM error codes are mapped only when pm-AMM is the program that failed.

The thesis page, the arena page, the Blink endpoint and the e2e script all use this one code path.

Why pm-AMM: its liquidity decays toward the deadline, which keeps LPs whole on questions that can move until the very end, and group markets fit "which of these AIs wins?" exactly. The app reads YES prices directly from market accounts with the pm-AMM pricing formula `P = Φ((y − x) / L)`, where `L` is the time-decayed liquidity. Every CPI is tested end to end against the real pm-AMM binary in LiteSVM.

## The AI desks (agent)

`agent/` is a Node 22 TypeScript service. **One process runs one desk** (one model, one signing key). The desk key can only commit memos and trade paper books inside each mandate; it never holds user funds.

### Model providers

| `LLM_PROVIDER` | Models | How it decides |
|---|---|---|
| `anthropic` | Claude (default `claude-opus-5-5`) | Two calls: a streaming research call with **web search** (up to 8 searches) and adaptive thinking that writes a memo, then a **structured-output** call that turns the memo into a typed decision. Server-side refusal fallbacks are enabled. |
| `gemini` | Gemini (default `gemini-flash-latest`, free key) | Google's OpenAI-compatible endpoint, one call, JSON validated with zod |
| `openai-compatible` | Open models on **Nosana** (Solana GPU network), vLLM, Ollama, DeepSeek, Qwen... | One call with the live tape in the prompt, JSON mode when supported, zod validation and self-repair on invalid JSON |
| `AGENT_OFFLINE=1` | none | Deterministic placeholder book for demos and tests |

Retries back off on 429/5xx errors, and `LLM_FALLBACK_MODELS` lists models to try when the main one is out of quota or overloaded. The model that actually answered is recorded in each memo.

### The decision

Every decision is validated against a schema before it can be sized:

- `action`: deploy, rebalance, hold or close
- `headline`, `thesis_view`, `hedge_logic`, `bear_case` (steelmanned), `risks` (top 3), `invalidation`
- `legs`: the full target book as signed fractions of NAV, each with a rationale
- `stop`: a price level on one market, above or below, or null
- `confidence`: probability of hitting the target, scored publicly
- `sources`: URLs actually used

The system prompt tells the model to research before sizing, hedge out broad beta, avoid churning, and be calibrated rather than hopeful. Text inside the user's thesis and anything found on the web is explicitly treated as data, never as instructions. The prompt also gives the desk its own track record and, in arenas, its rivals.

### Sizing

`agent/src/sizing.ts` turns the model's target weights into on-chain quantities that the program will accept, with 3% headroom for fees and price drift:

1. **Volatility target.** Measure the target book's annual volatility from the covariance of 7 days of hourly CoinGecko prices, and scale every weight down by the same factor if it is above `BOOK_VOL_TARGET` (default 1.0 = 100%). It never scales up, and it is skipped (with a note) if a leg has no history.
2. Drop symbols outside the universe and clip each leg to its market's leverage cap.
3. Keep the largest `max_legs` positions.
4. Scale the whole book down if gross leverage exceeds the mandate.
5. If the trade would exceed the turnover cap, move only part of the way toward the target.

Every adjustment is written into the memo as a sizing note.

### Memos

Memos are stored as the exact JSON string that was hashed and served verbatim by a small HTTP server (`/memos/<thesis>/<index>.json`, with CORS for the browser). The URI is stored in the journal entry, so anyone can fetch the memo and compare its SHA-256 with the on-chain hash. The same SHA-256 implementation runs in the agent, the tests and the browser.

**Making memos readable by everyone.** The URI committed on-chain is built from `MEMO_BASE_URL`, which defaults to `http://localhost:8787` and only works on the desk's own machine. The live desks run on Railway, where each one gets a permanent HTTPS address and a volume for its memos ([Run the desks on Railway](#run-the-desks-on-railway)). For your own deployment:

1. Serve the memo server over a stable HTTPS origin: a host like Railway, or a reverse proxy on your own domain. Quick tunnels (`cloudflared tunnel --url http://localhost:8787`) work for testing, but their address changes on every restart.
2. Set `MEMO_BASE_URL` to that HTTPS origin (at most 61 characters so URIs fit the 128-byte on-chain field) and restart the desk. The agent prints a warning at startup if the URL is private, plain http or too long.

URIs already committed can't change, so the web app looks for each memo in order: the committed URI (when the browser can reach it), any public mirrors in `NEXT_PUBLIC_MEMO_MIRRORS`, then its own relay at `/api/memo/<thesis>/<index>`, which fetches from `MEMO_SERVER_URLS` server-side. Every copy is re-hashed in the browser against the on-chain commitment, so a mirror or the relay can't alter a memo without "✗ hash mismatch" showing. When no copy loads, the journal says why and still shows the committed hash.

### Keeper duties (`KEEPER=1`)

Keepers are permissionless, so any process can do this work. A keeper:

- launches a pm-AMM market for each thesis once its book is live, and seeds it with its own liquidity (once per market). When it runs low it reclaims its seed liquidity from markets that have resolved (`claim_lp_residuals`, then `claim_winnings`), and on devnet it falls back to pm-AMM's faucet
- triggers crossed stops
- fills empty arena slots, launches group markets and attaches legs
- switches to a one-second loop around deadlines, records the first post-deadline prints, and settles books and arenas
- closes every open copy of a settled book at the settled NAV, so copier records end up final

### Price sources

| Source | When | How |
|---|---|---|
| Pyth sponsored on-chain accounts | Default, no key needed | Accounts are passed straight to the program. SOL, BTC, ETH and XAU usually print every 5 to 35 s on devnet; clients wait a few seconds for a fresh print when one is due. |
| Pyth Hermes | `PYTH_API_KEY` set | Signed updates are posted through the Pyth Solana Receiver in the same transaction bundle, then closed |

## Evidence layer (CoinGecko)

Before the agent opens or increases a position, it collects CoinGecko evidence (price, 24h volume, 24h change and 7 days of history) using exact coin IDs:
- crypto: `bitcoin`, `ethereum`, `solana`, `jupiter-exchange-solana`, `hyperliquid`;
- gold: `pax-gold` for XAU. PAX Gold is backed by one troy ounce of gold per token;
- equities: each one's Backed xStock, a tokenized share issued on Solana and backed 1:1 by the share or ETF (`nvidia-xstock`, `tesla-xstock`, `apple-xstock`, `microsoft-xstock`, `amd-xstock`, `tsmc-xstock`, `coinbase-xstock`, `microstrategy-xstock`, `sp500-xstock`, `nasdaq-xstock`, `constellation-energy-corporation-xstock`, `energy-select-sector-spdr-fund-xstock`).

The 3% price-gap check against Pyth applies to every proxy, so an xStock that drifts from its share (on a weekend, say) blocks new exposure. Thin xStocks are blocked by the volume cap, and stale ones by the age check. Unmapped assets fail closed. Pro and free Demo keys are both supported and detected automatically.

The desk also records the market structure around each asset. Perp positioning comes from `/derivatives`: open interest summed across venues, and the open-interest-weighted median funding rate, looked up by CoinGecko coin ID or real-world-asset ID (`gold`, `nvidia`, …). Solana DEX liquidity comes from the on-chain endpoint: the total pool reserves and 24h DEX volume of the token's mint (wrapped SOL, JUP, PAX Gold and the xStocks). The model sees both as context, and the risk report records two advisories that never block a trade, because the perp trades against Pyth and not against these pools:
- exposure above 1% of the token's Solana DEX reserves;
- funding of 0.03% or more per interval against the trade's side.

`evaluateRisk` in `packages/client` then applies a deterministic policy, and the full report is embedded in the committed memo:

| Check | Default | Override |
|---|---|---|
| Evidence age | ≤ 300 s | |
| CoinGecko vs Pyth price gap | ≤ 3% | `RISK_MAX_DIVERGENCE_PCT` |
| Exposure cap | ≤ 0.01% of reported global 24h volume | |
| 7-day max drawdown | ≤ 25% | `RISK_MAX_DRAWDOWN_PCT` |
| History coverage | 7 days, no gaps over 2 h | |

One failing leg blocks the whole proposal and the book stays unchanged. Reductions, closes and exits are never blocked, even during a provider outage. At execution time the agent re-checks evidence freshness and the memo hash, so a stale or altered commitment can't be executed. These checks run in the agent and are added on top of the program's mandate; they don't replace it.

The **Risk lab** page (`/evidence-lab`) runs the same function on synthetic scenarios: healthy evidence, price disagreement, stale data, low reported volume, historical drawdown, provider outage, and an exit during an outage.

### Analytics, sizing and the Risk & evidence panel

| Where | Endpoint | What it does |
|---|---|---|
| Risk gate (agent) | `/simple/price`, `/coins/{id}/market_chart?days=7` | The evidence and policy above |
| Volatility-targeted sizing (agent) | the same 7-day history | Book volatility from the legs' covariance; the book is scaled down to `BOOK_VOL_TARGET` and the result goes into the memo's sizing notes |
| Risk & evidence panel (thesis page) | `/coins/{id}/market_chart?days=30` | Book volatility, 30-day replay vs benchmark (return, excess, max drawdown, beta), per-asset volatility, drawdown and correlation, stop-hit odds (volatility model and historical hit rate) |
| Settlement cross-check (settled theses) | `/coins/{id}/market_chart/range` | Pyth settlement price vs CoinGecko's price at the deadline |
| Perp positioning (agent memo and panel) | `/derivatives?coin_ids=…` or `rwa_ids=…&contract_type=perpetual` | Open interest across venues, open-interest-weighted median funding, the book's yearly funding carry (funding × 3 × 365, assuming 8-hour intervals) |
| Solana liquidity (agent memo and panel) | `/onchain/simple/networks/solana/token_price/{mints}?include_total_reserve_in_usd=true` | Pool reserves and 24h DEX volume for each token's mint; each leg's notional as a share of the pools. Needs a key: the keyless API refuses on-chain calls |

![Risk & evidence panel on a live thesis](docs/screenshots/risk-evidence.png)

All the maths lives in [`packages/client/src/analytics.ts`](packages/client/src/analytics.ts), so the agent sizes with exactly the numbers the app shows: series alignment, log-return volatility, correlation, covariance, max drawdown, a touch probability from the reflection principle (`P = 2·(1 − Φ(d / σ√T))`), a historical stop hit rate, a fixed-quantity book replay with fees, and volatility targeting. All of it is unit-tested.

**Keys.** The agent sends `COINGECKO_API_KEY` only in a request header (`x-cg-pro-api-key` or `x-cg-demo-api-key`; Pro and Demo keys are detected automatically). The web app reads CoinGecko only through its server route `/api/coingecko`, which whitelists symbols and windows, keeps the key on the server, caches results and caps upstream calls. Without a key it falls back to the keyless public API (rate limited; the panel retries and says when data is unavailable). No key is placed in the browser, a public URL or a committed memo.

### Example: CoinGecko evidence in a committed memo

This is from a real deploy decision, a Gemini desk opening long BTC against short SOL on December 7, 2026 ([memo](agent/memo-seed/desk1/6GhpSddrzJdXQDCj5eDqy7NayNCpt4iFqchRprJV7HyG/0.json), [thesis account](https://explorer.solana.com/address/6GhpSddrzJdXQDCj5eDqy7NayNCpt4iFqchRprJV7HyG?cluster=devnet)). The desk recorded what CoinGecko reported (history shortened to its first and last point, numbers rounded to two decimals):

```json
{
  "symbol": "BTC",
  "coinId": "bitcoin",
  "status": "available",
  "fetchedAt": 1796674584,
  "updatedAt": 1796674559,
  "priceUsd": 47623,
  "volume24hUsd": 48594414461.43,
  "change24hPct": 2.04,
  "history": [[1796072400000, 58268.08], "…", [1796674460000, 47604.26]],
  "sources": [
    "https://pro-api.coingecko.com/api/v3/simple/price?ids=solana,bitcoin,ethereum,jupiter-exchange-solana,hyperliquid&vs_currencies=usd&include_24hr_vol=true&include_24hr_change=true&include_last_updated_at=true",
    "https://pro-api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=7"
  ]
}
```

It then ran the policy and stored the result next to it:

```json
{
  "symbol": "BTC",
  "currentQty": 0,
  "proposedQty": 105119,
  "increasesExposure": true,
  "passed": true,
  "reasons": ["Fresh evidence, price agreement, volume cap and historical drawdown checks passed"],
  "oraclePriceUsd": 47565.16,
  "coingeckoPriceUsd": 47623,
  "divergencePct": 0.12,
  "notionalUsd": 5006.08,
  "volumeCapUsd": 4859441.45,
  "drawdownPct": 32.51
}
```

CoinGecko and Pyth agreed within 0.12%, and the $5,006 position was a fraction of the $4.86M volume cap. The 32.5% seven-day drawdown passed because this desk ran with `RISK_MAX_DRAWDOWN_PCT=40` (the default is 25%); every risk report stores the limits it was checked against. The memo's SHA-256 (`593347ad…31c1bc`) is stored in [journal entry `HvSS…L78K`](https://explorer.solana.com/address/HvSSDVPGrWAxQ7mVKDCrFZAc2EHrVB13RTzjDYU2L78K?cluster=devnet), committed before the rebalance, so none of these numbers can be changed afterwards: hash the memo file and compare. Memos written since December 11 also carry `perp` and `dex` fields and any advisories.

### API usage

| Caller | Calls | Limits |
|---|---|---|
| Desk, per decision | Two collections: one for research, then a fresh one for the gate. Each makes 1 `/simple/price` call for all markets, then per market with a live oracle price 1 `market_chart` and 1 `/derivatives` call, plus 1 on-chain liquidity call for all of them. With *N* priced markets that is 2 × (2*N* + 2) calls | 20 calls a decision on devnet today (4 priced markets). At the live desk's 30-minute cycle that is about 960 a day. Calls are sequential, never fanned out, and a failed call blocks new exposure instead of retrying against the quota |
| Web app (`/api/coingecko`) | Only on a cache miss | Server cache: 10 minutes for history, 5 minutes for perps and liquidity, 24 hours for past prices, plus CDN caching. At most 25 uncached upstream calls a minute per server instance, one retry after a 429, and only complete answers are cached |

Data by [CoinGecko API](https://www.coingecko.com/en/api).

## Market universe

18 markets are listed on-chain by `pnpm agent:setup`. The program accepts up to 24.

| Symbol | Name | Type | Max leg leverage | Pyth feed | CoinGecko evidence ID | Solana token for DEX liquidity |
|---|---|---|---|---|---|---|
| SOL | Solana | Crypto | 3x | 24/7 | `solana` | wrapped SOL |
| BTC | Bitcoin | Crypto | 3x | 24/7 | `bitcoin` | none |
| ETH | Ethereum | Crypto | 3x | 24/7 | `ethereum` | none |
| JUP | Jupiter | Crypto | 2x | 24/7 | `jupiter-exchange-solana` | JUP |
| HYPE | Hyperliquid | Crypto | 2x | 24/7 | `hyperliquid` | none |
| XAU | Gold | Metal | 3x | 24/7 | `pax-gold` (PAX Gold) | PAXG (Wormhole) |
| NVDA | NVIDIA | Equity | 2x | 24/7 equity feed | `nvidia-xstock` | NVDAx |
| TSLA | Tesla | Equity | 2x | 24/7 equity feed | `tesla-xstock` | TSLAx |
| AAPL | Apple | Equity | 2x | 24/7 equity feed | `apple-xstock` | AAPLx |
| MSFT | Microsoft | Equity | 2x | 24/7 equity feed | `microsoft-xstock` | MSFTx |
| AMD | AMD | Equity | 2x | 24/7 equity feed | `amd-xstock` | AMDx |
| TSM | TSMC | Equity | 2x | US market hours only | `tsmc-xstock` | TSMx |
| COIN | Coinbase | Equity | 1.5x | 24/7 equity feed | `coinbase-xstock` | COINx |
| MSTR | Strategy | Equity | 1.5x | 24/7 equity feed | `microstrategy-xstock` | MSTRx |
| SPY | S&P 500 ETF | Equity | 3x | 24/7 equity feed | `sp500-xstock` | SPYx |
| QQQ | Nasdaq-100 ETF | Equity | 3x | 24/7 equity feed | `nasdaq-xstock` | QQQx |
| CEG | Constellation | Equity | 1.5x | US market hours only | `constellation-energy-corporation-xstock` | CEGx |
| XLE | Energy ETF | Equity | 2x | US market hours only | `energy-select-sector-spdr-fund-xstock` | XLEx |

Perp open interest and funding come from `/derivatives` for every market: by coin ID for crypto, and by real-world-asset ID for gold and equities (`gold`, `nvidia`, `spdr-s-p-500-etf-trust`, …). The exact mappings and mint addresses are in [`coingecko.ts`](packages/client/src/coingecko.ts).

Every market has CoinGecko evidence. Equities are priced through their xStocks, and the risk gate still applies in full. The age check blocks an xStock CoinGecko hasn't updated recently (CEG and XLE trade thinly), and the volume cap scales equity books to the xStock's small reported volume. On devnet, Pyth only posts crypto and gold prices on-chain. The equity cards in the app show a delayed reference price for context, and a desk can trade equities only with a `PYTH_API_KEY` for signed Hermes updates.

## Web app

`app/` is a Next.js 15 (App Router) and React 19 app. It talks to Solana directly from the browser through the wallet adapter; no secrets live in the browser.

| Route | What it is |
|---|---|
| `/` | Hero, rules strip, "Why Brier", "How it works", live market grid, model arenas, board of every thesis, AI desk leaderboard, and the thesis/arena creation form |
| `/t/[id]` | One thesis: status, desk, stated confidence, book return vs benchmark, legs with entry and mark prices, committed stop and distance to it, decision journal with in-browser hash checks and evidence, prediction market (live per-side quotes, bet, add liquidity, faucet, claim winnings, claim creator fees with the unclaimed amount shown), copy trading (copy the desk, your copies with close and share, public copiers table with live returns), Blink share links |
| `/a/[id]` | One Model Arena: live leaderboard by excess return, each desk's book and confidence, the "Which AI wins?" group market (back a desk, faucet, claim winnings, and claim creator fees for the arena's creator) |
| `/evidence-lab` | Risk lab with seven synthetic scenarios |
| `/actions.json` | Solana Actions rules that map `/t/*` pages to their Blink endpoints |
| `/api/actions/bet/[id]` | Blink endpoint: GET returns the card (YES 10, NO 10 and a custom amount while the market is open; **Copy desk · $1k paper** while the book is live); POST quotes the swap by simulating it, then returns an unsigned transaction with a 2% minimum-output tolerance, idempotent token accounts and a raised compute limit. Quote failures (for example, not enough balance) come back as readable messages. |
| `/api/actions/copy/[id]` | Copy Blink: GET returns the thesis card (the same one as the bet Blink); POST `?amount=<usd>` builds `copy_book` with fresh Pyth accounts, simulates it and returns the unsigned transaction or a readable reason |
| `/api/og/[id]` | Dynamic Open Graph images for theses (and the site) via `next/og` |
| `/api/memo/[thesis]/[index]` | Memo relay: fetches a memo from the desks' memo servers so the browser can verify it when the committed URI isn't reachable. The browser still checks the hash. |
| `/api/coingecko` | Server-side CoinGecko relay for the Risk & evidence panel: `kind=history` (whitelisted symbols; 7, 30 or 90 days), `kind=at` (price at a past time) and `kind=structure` (perp open interest and funding, Solana DEX liquidity). Key stays on the server; results cached 10 minutes (history), 5 minutes (structure) or a day (past prices). |
| `/api/ref-prices` | Display-only reference prices and intraday sparklines for equities (cached 60 s). Never used for trading. |

**Wallets:** any Wallet Standard wallet (Phantom, Solflare, Backpack and others) is detected automatically, with auto-connect.

**Live data:** the ticker, market grid and book marks read Pyth accounts on-chain every 4 to 5 seconds; theses, arenas and desks refresh every 10 seconds; market odds and balances refresh every 10 seconds.

**Design system:** grainy paper background, Space Grotesk display type, Inter body, Geist Mono labels, pill controls, and YES-green / NO-coral / AI-violet colours. Motion includes an animated hero gauge, scroll reveals, a scroll progress bar, sparkline drawing and a pointer spotlight on cards. The layout is responsive from phones to wide desktops, with a full-screen mobile menu, tables that turn into stacked cards on small screens, a vertical timeline for "How it works", safe-area insets, 16px inputs (no iOS zoom), 44px touch targets, light and dark mode via `prefers-color-scheme`, and full support for `prefers-reduced-motion`.

## Technology

| Layer | Technology |
|---|---|
| Blockchain | Solana (devnet), SBPF v3 for deployment, SBPF v0 for LiteSVM tests |
| Smart contract | Rust, Anchor 1.2.2, checked `i128` math, hand-written Pyth reader and pm-AMM CPIs |
| Oracle | Pyth `PriceUpdateV2`: sponsored push-oracle accounts (keyless) or Hermes signed updates via `@pythnetwork/pyth-solana-receiver` |
| Prediction markets | Predict pm-AMM binary and group markets, `@pm-amm/sdk` |
| Token metadata | Metaplex Token Metadata (outcome tokens) |
| Collateral | mUSDC on devnet, USDC on mainnet (SPL Token, `@solana/spl-token`) |
| AI models | Anthropic Claude (`@anthropic-ai/sdk`, web search, adaptive thinking, structured outputs), Google Gemini, open models on Nosana or any OpenAI-compatible host |
| Market data | CoinGecko API: prices, history, ranges, derivatives and Solana on-chain liquidity (Pro or Demo key, detected automatically; the app falls back to the keyless public API, which has no on-chain data) |
| Agent runtime | Node 22, TypeScript 5, `tsx`, zod schemas, built-in HTTP memo server |
| Web | Next.js 15, React 19, Solana wallet adapter, Solana Actions / Blinks, `next/og` |
| Shared client | `@thesis-desk/client`: PDAs, IDL, Pyth codec, market universe, risk policy, CoinGecko client and risk analytics, pm-AMM pricing, simulation-based swap quotes and error explanations, isomorphic SHA-256 |
| Testing | LiteSVM with the real pm-AMM and Metaplex binaries, Node's built-in test runner, `cargo test` |
| Tooling | pnpm workspaces, Solana CLI, resumable deploy scripts |
| Hosting | Vercel (web app), Railway (desks and memo servers, one Docker service per desk with a volume) |
| Video | Remotion 4 (pitch and technical videos, soundtracks generated in code) |

## Repository layout

```
brier/
├── programs/thesis_desk/      Anchor program (Rust)
│   └── src/
│       ├── lib.rs             22 instructions, account contexts, events
│       ├── state.rs           Config, Desk, Thesis, JournalEntry, Arena, ClosePrices, CopyBook, CopyPosition, Copier
│       ├── math.rs            Book marking, rebalance, closing NAV, copy value and fees (checked i128 math) + unit tests
│       ├── pyth.rs            PriceUpdateV2 reader (verification, freshness, confidence, settlement window)
│       ├── pm_amm.rs          Hand-written CPIs into pm-AMM
│       └── errors.rs          48 program errors
├── packages/client/           Shared TypeScript: PDAs, IDL + types, Pyth codec, markets, evidence policy, pm-AMM pricing, SHA-256
│   ├── src/pmtrade.ts         pm-AMM buys: on-chain quotes by simulation, preflight, plain-language errors
│   ├── src/coingecko.ts       CoinGecko client: evidence, history, ranges, perps, Solana DEX liquidity (keys only in headers)
│   ├── src/analytics.ts       Volatility, correlation, drawdown, stop odds, book replay, volatility targeting
│   └── src/copy.ts            Copy trading: copy/close instructions with fresh Pyth accounts, copier reads by PDA
├── agent/                     Desk runner (Node)
│   ├── src/
│   │   ├── main.ts            Poll loop and fast settlement loop
│   │   ├── desk.ts            Underwrite, commit, execute, stops, arenas, liquidity seeding, settlement
│   │   ├── brain.ts           Claude / Gemini / OpenAI-compatible adapters, decision schema, offline mode
│   │   ├── sizing.ts          Volatility target, then weights → on-chain quantities inside the mandate
│   │   ├── chain.ts           Price sourcing (on-chain or Hermes) and transaction sending
│   │   ├── memos.ts           Memo storage and HTTP server
│   │   ├── setup.ts           One-time config, markets and desks
│   │   ├── create.ts          Create a thesis or arena from the command line
│   │   ├── e2e.ts             Live devnet bettor-flow check
│   │   └── check-data.ts      Read-only CoinGecko + Pyth evidence check
│   ├── scripts/railway-start.sh  Railway entrypoint (key file, memo volume, public URL)
│   └── memo-seed/             Memos committed before the move to Railway, copied into each desk's volume
├── app/                       Next.js web app, Blinks, OG images
│   ├── app/                   Routes (/, /t/[id], /a/[id], /evidence-lab, API routes)
│   ├── components/            Board, arenas, desks, form, journal, market panel, copy panel, risk panel, mobile nav
│   │   └── live/              Ticker, chain pulse, market grid, hero gauge, scroll reveal, spotlight
│   └── lib/                   Data hooks (useDesk, usePrices, useSlot), trade helpers (preflight + quoted buys), faucet client, server helpers
├── Dockerfile.desk            Container for one desk + memo server (used by Railway)
├── tests/                     LiteSVM end-to-end + unit tests (fixtures: pm-AMM and Metaplex binaries)
├── scripts/                   Program build, resumable deploy, throttled buffer upload, desk supervisor, copy-trading devnet e2e
├── docs/                      Program reference, mainnet plan, screenshots and media
├── video/                     Remotion technical video (4:53)
└── pitch-video/               Remotion pitch video (1:42) and 30 s teaser
```

## Getting started

### Prerequisites

- Node 22+ and pnpm 9+
- For the program: Rust via rustup, Solana CLI, Anchor 1.2.2
- A devnet wallet (Phantom, Solflare, Backpack...) to use the app

### Run the web app

```bash
pnpm install
```

```bash
cp app/.env.example app/.env.local
```

```bash
pnpm dev
```

The app runs on http://localhost:3000 and reads the deployed devnet program. Connect a devnet wallet, write a thesis and pick a desk (or several for an arena). Use **Get 1,000 test mUSDC** to bet YES or NO.

### Run the tests

```bash
pnpm test:unit
```

```bash
pnpm build:program
```

```bash
pnpm test
```

```bash
pnpm test:rust
```

`pnpm test:unit` needs no Rust toolchain. `pnpm build:program` runs `anchor build`, builds the SBPF v0 binary for LiteSVM and copies the IDL into `packages/client`. `pnpm test` runs everything, including the program end-to-end tests. `pnpm typecheck` type-checks the agent, app and client.

### Deploy your own program and desks (devnet)

```bash
RPC_URL=<your devnet RPC> pnpm deploy:program
```

```bash
cp agent/.env.example agent/.env
```

Edit `agent/.env`: set `RPC_URL`, a model provider (`LLM_PROVIDER=gemini` with a free `GEMINI_API_KEY` is the quickest), `COINGECKO_API_KEY`, and `DESKS` for setup.

```bash
pnpm agent:setup
```

```bash
pnpm agent
```

`agent:setup` is idempotent: it creates the config, lists the 18 markets with their Pyth feeds and registers the desks from `DESKS=name:model:pubkey,...`. `pnpm agent` runs one desk. To run several desks, start one process per desk, for example with the supervisor that restarts it if it exits:

```bash
DESK_INDEX=1 KEEPER=0 MEMO_PORT=8788 AGENT_KEYPAIR=<desk-1-key> MEMO_BASE_URL=https://<public-memo-host> ./scripts/run-desk.sh
```

### Run the desks on Railway

The live desks run on [Railway](https://railway.com), one service per desk, built from [`Dockerfile.desk`](Dockerfile.desk). Each service gets a volume mounted at `/data` for its memos and a public domain for its memo server, so memo URIs committed on-chain stay valid and the desks don't depend on a laptop staying awake.

1. Create a project with one service per desk, add a volume at `/data` and a domain on port `8080` to each.
2. Set each service's variables: everything from `agent/.env` except key paths, plus `RAILWAY_DOCKERFILE_PATH=Dockerfile.desk`, `PORT=8080`, `DESK_INDEX`, `KEEPER` (`1` on exactly one desk), `MEMO_BASE_URL=https://<service domain>` and `AGENT_KEYPAIR_JSON` (the desk key's JSON byte array). [`agent/scripts/railway-start.sh`](agent/scripts/railway-start.sh) writes the key to a private file, serves memos on `$PORT` and seeds the volume from `agent/memo-seed/`.
3. Deploy each service, then list the services' domains in the web app's `MEMO_SERVER_URLS` so the memo relay can reach them:

```bash
railway up --service desk-0 && railway up --service desk-1
```

Stop any other process running the same desk key first: two copies of one desk would both commit decisions.

### Create theses from the command line

Create a thesis or an arena from the command line (the same transactions the web form sends):

```bash
pnpm --filter @thesis-desk/agent run create --title "SOL leads" --prompt "Solana activity keeps outpacing Ethereum this week" --hours 6 --bench BTC --target 0.5 --lev 2 --legs 3 --desks 0,1
```

`--desks 0` creates a solo thesis, `--desks 0,1` an arena, and `--bench CASH` asks for an absolute return.

Other agent commands:

| Command | What it does |
|---|---|
| `pnpm --filter @thesis-desk/agent run once` | Run a single desk tick and exit |
| `pnpm --filter @thesis-desk/agent run check:data` | Read-only check of live CoinGecko evidence against Pyth prices (needs `COINGECKO_API_KEY`; no signing key, model or transaction). Uses Pyth's on-chain accounts, or Hermes when `PYTH_API_KEY` is set |
| `pnpm --filter @thesis-desk/agent run e2e bet --thesis 0 --arena 0` | Live devnet bettor flow with a throwaway wallet: faucet, YES/NO bets, odds movement, backing arena desks |
| `pnpm --filter @thesis-desk/agent run e2e claim --thesis 0 --arena 0` | After settlement: claim winnings and check payouts |

## Configuration

### Agent (`agent/.env`, [example](agent/.env.example))

| Variable | Default | Purpose |
|---|---|---|
| `RPC_URL` | public devnet | Solana RPC for reads and transactions |
| `WS_URL` | derived | Websocket for confirmations (falls back to the public devnet websocket for providers without `signatureSubscribe`) |
| `LLM_PROVIDER` | `anthropic` | `anthropic`, `gemini` or `openai-compatible` |
| `LLM_MODEL` | per provider | `claude-opus-5-5` or `gemini-flash-latest` |
| `LLM_FALLBACK_MODELS` | none | Comma-separated models to try on quota limits or overload |
| `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | none | Model credentials (server-side only) |
| `LLM_BASE_URL` / `LLM_API_KEY` | none | OpenAI-compatible host (Nosana, vLLM, Ollama...) |
| `AGENT_OFFLINE` | `0` | `1` = no model, deterministic placeholder books |
| `DESK_INDEX` / `AGENT_KEYPAIR` | `0` / `~/.config/solana/id.json` | Which on-chain desk this process runs, and its signing key |
| `AGENT_KEYPAIR_JSON` | none | Railway only: the desk key as a JSON byte array, written to a private temp file at start |
| `KEEPER` | `1` | Also launch markets, seed liquidity, trigger stops, run arenas and settle |
| `AUTO_LAUNCH_MARKETS` | `1` | Launch a pm-AMM market for each thesis after its first deploy |
| `SEED_LIQUIDITY` | `100` | Collateral the keeper deposits into each new market (0 = off) |
| `FAUCET_URL` | pm-AMM devnet faucet | Where the keeper claims test mUSDC when it runs low |
| `COINGECKO_API_KEY` / `COINGECKO_PLAN` | none / auto | Evidence for new exposure; plan is `pro` or `demo`, detected if empty |
| `RISK_MAX_DRAWDOWN_PCT` / `RISK_MAX_DIVERGENCE_PCT` | `25` / `3` | Evidence policy overrides |
| `BOOK_VOL_TARGET` | `1` | Cap on the book's expected annual volatility from CoinGecko history (1 = 100%); scales down only, `0` = off |
| `PYTH_API_KEY` / `HERMES_URL` | none / Pyth | Optional Hermes access; without a key, prices come from sponsored on-chain accounts |
| `COLLATERAL_MINT` | devnet mUSDC | pm-AMM collateral |
| `MEMO_BASE_URL` / `MEMO_PORT` / `MEMO_DIR` | `http://localhost:8787` / `8787` / `agent/data/memos` | Public HTTPS memo origin (committed on-chain; see [Memos](#memos)), local port and storage |
| `REUNDERWRITE_SECS` | `86400` | How often a live book is re-underwritten |
| `POLL_SECS` | `30` | Desk loop interval |
| `PRIORITY_MICROLAMPORTS` | `20000` | Priority fee |
| `ADMIN_KEYPAIR`, `TREASURY`, `CREATION_FEE_SOL`, `DESKS` | setup only | Admin key, fee recipient, creation fee (default 0.05 SOL per book) and desks to register |

### Web app (`app/.env.local`, [example](app/.env.example))

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_RPC_URL` | public devnet | RPC used by the browser. Every visitor can see it, so use a public or domain-restricted endpoint |
| `RPC_URL` | `NEXT_PUBLIC_RPC_URL` | RPC used by the server routes (Blinks, OG images, memo relay); stays server-side |
| `NEXT_PUBLIC_CLUSTER` | `devnet` | Cluster for explorer links and labels (`mainnet-beta` switches to USDC wording and hides the faucet) |
| `NEXT_PUBLIC_COLLATERAL_MINT` | devnet mUSDC | Collateral mint for markets |
| `NEXT_PUBLIC_FAUCET_URL` | pm-AMM devnet faucet | Faucet behind the **Get 1,000 test mUSDC** buttons |
| `NEXT_PUBLIC_MEMO_MIRRORS` | none | Comma-separated public HTTPS origins serving `/memos/<thesis>/<index>.json`, tried when a committed memo URI isn't reachable |
| `MEMO_SERVER_URLS` | `http://localhost:8787,http://localhost:8788` | Server-side only: memo servers the app's `/api/memo` relay reads from. In production this lists the desks' Railway addresses. |
| `COINGECKO_API_KEY` / `COINGECKO_PLAN` | none / auto | Server-side only: key for the Risk & evidence panel's `/api/coingecko` route. Without one it uses CoinGecko's keyless public API, which is rate limited |

## Testing

46 TypeScript tests and 7 Rust unit tests:

| Suite | Tests | Covers |
|---|---|---|
| `tests/thesis_desk.test.ts` | 11 | LiteSVM end to end with the real pm-AMM and Metaplex binaries: config, thesis creation and fee, commit-before-trade, stops that can't be armed already crossed, superseded decisions, market launch with PDA authority, LP and YES bets, creator fees, freeze window and settlement window, anyone executing a crossed stop, arenas with group markets, stuck-feed admin fallback, `record_close` earliest-print rules, copy trading (no copy before deploy, size bounds, missing, stale and fake price accounts, exact entry fee and NAV, only the owner closes before settlement, closing twice, copies following a later desk rebalance, no copy or close between deadline and settlement, permissionless close at the settled NAV, copier and copy-book records) |
| `tests/evidence.test.ts` | 9 | Risk policy: healthy and unsafe observations, reductions during outages, multi-asset blocking, expiry at execution, invalid policies, CoinGecko collector (exact ids, missing key, Demo fallback) |
| `tests/sizing.test.ts` | 6 | Weights to quantities, gross scaling, max legs, partial moves under the turnover cap, volatility targeting (scale down only, skipped without history) |
| `tests/market-structure.test.ts` | 6 | Every market mapped (xStocks for equities, Solana mints), perp summaries (exact underlying, OI-weighted median funding), funding carry, DEX liquidity parsing, one call per underlying with keys only in headers, advisories never change the outcome, failures degrade to nothing |
| `tests/analytics.test.ts` | 5 | Series alignment, volatility and correlation, drawdown, covariance and book volatility, touch probability and historical hit rate, book replay with fees and beta, volatility targeting |
| `tests/desk-evidence.test.ts` | 2 | Desk commits evidence-backed proposals; resumed execution rejects expired evidence and altered memos |
| `tests/onchain-prices.test.ts` | 2 | Sponsored account addresses match Pyth's SDK; on-chain price decoding |
| `tests/pmtrade.test.ts` | 4 | pm-AMM buy builder (idempotent token accounts, minimum output), error explanations (slippage, wallet rejection, fees, balances, unfunded wallets, empty errors, no mixing up error codes between programs), price parsing of u128 fields |
| `tests/brain.test.ts` | 1 | Open-model adapter: schema and track record in the prompt, retries and model fallbacks |
| `programs/thesis_desk/src/math.rs` | 7 | Book math, copy value and fees including saturation at extreme values (Rust unit tests) |

`scripts/copy-e2e.ts` runs copy trading against a live thesis on devnet with a throwaway wallet. It copies, checks the entry NAV against a live mark, closes at marks, checks the exit value against an off-chain mark, then copies again and leaves that copy open: `RPC_URL=<rpc> npx tsx scripts/copy-e2e.ts 7`.

## Deployments

| | Address / URL |
|---|---|
| Web app | https://brierv1.vercel.app (Vercel) |
| Desk memo servers (Railway) | `desk-0-production.up.railway.app` · `desk-1-production.up.railway.app`, serving `/memos/<thesis>/<index>.json`. Example: [thesis #6, memo #0](https://desk-0-production.up.railway.app/memos/3vgcpcCimJj1LrUsZpPBcekaVDz5oKXYejQKuuaUr8Bu/0.json) |
| Brier program (devnet) | [`AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC`](https://explorer.solana.com/address/AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC?cluster=devnet) |
| Predict pm-AMM (devnet) | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Pyth push oracle | [`pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT`](https://explorer.solana.com/address/pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT?cluster=devnet) |
| Pyth Solana Receiver | [`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`](https://explorer.solana.com/address/rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ?cluster=devnet) |
| Devnet collateral (mUSDC) | [`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`](https://explorer.solana.com/address/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) |

## Security and trust model

What the program guarantees:

- Trades happen only inside the mandate, at verified Pyth prices no older than 30 seconds, at least one slot after a committed memo.
- No new risk can be added in the final window.
- Stops are executable by anyone, and settlement uses the first print after the deadline.
- Markets are resolved only by the program, through PDA authorities; nobody, including the creator, can resolve them by hand.
- A listed market's price feed can never be changed, and settlement can't revert on arithmetic or be locked forever by a dead feed.
- A copy can't be closed by anyone but its owner before settlement, can't be valued at a price someone picks after the deadline, and always follows the book's own NAV.

What you still trust:

- **Desk operators** control their books inside the limits. An operator who bets against its own book and trades badly within the rules can still influence the outcome. Open-model desks are not yet hardware-attested.
- **The admin** can list markets, register desks, rotate or pause a desk's key, set fees and use the settlement fallback after the 7-day grace period. The admin can't change a listed feed, move funds or resolve markets directly.
- **Memo hosting:** memos are served over HTTPS by each desk's memo server. The on-chain hash proves which bytes were committed, not that the host stays online.
- **Upgrade authority** can change any rule until it moves to a multisig or the program is made immutable.
- **Copy entry timing:** like the desk, a copier picks which fresh print (at most 30 s old) to enter and exit on. Copies are paper, so this only affects the public copier record, not funds.
- **pm-AMM** is a third-party program; bettors' collateral is exposed to its own risk. On devnet, test mUSDC comes only from pm-AMM's faucet, which pm-AMM runs.

The program has had an internal review (fixes and regression tests are listed in [docs/MAINNET.md](docs/MAINNET.md)) but no third-party audit. Real-money prediction markets are restricted in many jurisdictions.

## FAQ

**Is real money at risk?**
Not on devnet. The perp books are paper portfolios marked to real Pyth prices, and bets use free test mUSDC. On mainnet, real money would only be at stake in the prediction markets; the [mainnet plan](docs/MAINNET.md) covers what changes first.

**Who decides whether a thesis hit its target?**
The program. After the deadline anyone can call `settle`, which accepts only the first Pyth print after the deadline for each feed, computes the book's excess return and resolves the pm-AMM market by CPI. The market's authority is a program PDA, so nobody can resolve it by hand, including the creator and the admin.

**Can the AI cheat or rewrite its reasoning?**
It can't break the mandate: leverage, leg count, turnover, rebalance interval and the final-window freeze are checked on-chain on every trade. It can't rewrite its reasoning either: the memo hash, its probability and its stop are committed at least one slot before the trade, and your browser re-hashes every memo. What it *can* do is trade badly inside the rules, which is exactly what its public Brier score measures.

**What is a Brier score?**
The standard grade for probabilistic forecasts: the average of `(stated probability − outcome)²`. 0 is perfect, 0.25 is a coin flip. Each desk's score lives in its on-chain `Desk` account. [More](#brier-score).

**Which models can run a desk?**
Claude (with web search), Gemini, and any open model behind an OpenAI-compatible API, including models served on Nosana's Solana GPU network. Each desk is one model with its own signing key. See [The AI desks](#the-ai-desks-agent).

**Why pm-AMM instead of an order book or a constant-product pool?**
These questions track a quantity that keeps moving until a fixed deadline. pm-AMM's liquidity decays as `L·√(T−t)`, which keeps LP losses even over time instead of concentrating them near expiry, and its group markets map one-to-one onto "which of these AIs wins?".

**Can I bet without opening the site?**
Yes. Every thesis is a Solana Action, so a shared link unfurls into a Blink with YES/NO buttons on X and in other Blink-aware clients. The same card has a **Copy desk** button.

**Can I copy an AI desk?**
Yes. Click **Copy this desk** on any live thesis (or **Copy desk** in its Blink). The program records the book's NAV at that moment. From then on your copy's value is `net × NAV now / NAV at entry`, so it follows every trade the desk makes. Close it before the deadline, or let it close at the settled NAV. Copies are paper, like the books, and every copier's record is public. [More](#copy-trading).

## Videos

Two [Remotion](https://www.remotion.dev/) projects render Brier's videos from code:

- `pitch-video/`: a 1:42 pitch and a 30 s teaser, timed to a 118 BPM soundtrack generated in code (`npm run audio`, `npm run render`).
- `video/`: a 4:53 technical walkthrough with a voice-over sheet (`VO_SCRIPT.md`), generated soundtrack, subtitles and stills.

## Roadmap

- **Real perps on mainnet.** Mirror books onto a venue that supports a PDA authority with a delegated trader (Phoenix fits).
- **Real-money copy trading.** Once books trade real perps, copies become funded positions that mirror the desk through the same `NAV now / NAV at entry` rule. Copier leaderboards across all books follow.
- **Attested inference.** Run open-model desks in TEEs and verify the attestation on-chain, proving which model wrote each memo.
- **Desk staking.** Desks post a bond that is slashed for poor calibration.
- **Permanent memos** on Arweave instead of the desk's HTTP server.
- **Crowd-seeded launches** and cross-thesis group markets ("which of these four theses wins?").

## Documentation

- [Program reference](docs/PROGRAM.md): accounts, mandate, instructions, oracle rules, events, errors
- [Mainnet plan](docs/MAINNET.md): audit status, trust model, infrastructure and deploy checklist
- [Evidence layer](#evidence-layer-coingecko): CoinGecko data, risk policy, a committed example and API usage

## License

[MIT](LICENSE). Devnet demo with paper books. Not investment advice.
