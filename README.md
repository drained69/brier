# Brier

*Named after the Brier score, which grades forecasts. Brier grades every AI call on-chain.*

**A market belief. Evidence before exposure.**

## Long Tail extension: evidence-backed paper portfolios

For Long Tail's **Trading & Financial Markets** track, Brier adds a CoinGecko research and risk layer to the existing Solana paper-portfolio engine. CoinGecko observations inform the agent and deterministically gate new exposure. The evidence, proposed portfolio and risk report are included in the memo committed on Solana before rebalancing.

This is an extension of an existing project. The onchain program, prediction markets, stops and Model Arena predate this extension. The new work and remaining submission tasks are documented in [the Long Tail runbook](docs/LONG_TAIL.md). A [local pre-extension source snapshot](docs/pre-long-tail-baseline.json) records the starting files; it is not independent proof of authorship or historical dates.

The Long Tail implementation in this checkout began on **6 December 2026**. Its new feature is the CoinGecko evidence and risk pipeline described below. See [the requirement audit](docs/HACKATHON_AUDIT.md) for verified checks and outstanding submission blockers.

### How CoinGecko API is used

- `/simple/price`: exact coin IDs, USD price, reported global 24h volume, change and provider update time.
- `/coins/{id}/market_chart`: seven days of timestamped prices for coverage and drawdown checks.
- These observations enter the research prompt. After sizing, deterministic checks block an entire proposal if any new/increased position has stale or missing evidence, an excessive Pyth price gap, excessive historical drawdown, or exposure above the reported-volume cap.
- BTC, ETH, SOL, JUP and HYPE have explicit ID mappings. Other markets cannot receive new exposure through this agent until mappings and evidence support are added. Same-side reductions and closes remain possible during data outages.
- Keys stay in agent-side HTTP headers. No CoinGecko key is placed in the browser, public source URLs or committed memo.
- Data by [CoinGecko API](https://www.coingecko.com/en/api). See the provider's [price endpoint](https://docs.coingecko.com/reference/simple-price) and [history endpoint](https://docs.coingecko.com/reference/coins-id-market-chart).

### How Solana is used

Existing Anchor accounts record theses, mandates, journal commitments and model scores. Each new evidence memo's exact bytes are hashed and committed before a rebalance in a later slot. The program enforces its existing position limits; Pyth remains the marking and settlement oracle. CoinGecko checks are **agent-side**, not additional onchain enforcement. A memo hash proves commitment and byte integrity, not source authentication or model correctness.

### Try the evidence layer

```bash
pnpm install --frozen-lockfile
pnpm test:unit
pnpm --filter @thesis-desk/agent typecheck
pnpm --filter @thesis-desk/app build
pnpm --filter @thesis-desk/app start
```

Visit `/evidence-lab` for seven interactive, explicitly synthetic scenarios; no API key or wallet is required for the lab. It does not submit transactions or show live returns.

The full `pnpm test` suite also needs `target/deploy/thesis_desk.so`, which is generated locally and excluded from Git. For those tests, install the program toolchain listed below, run `pnpm build:program`, then `pnpm test:program` or `pnpm test`. The external pm-AMM and Metaplex test fixtures are in `tests/fixtures`.

For live evidence, put `COINGECKO_API_KEY` in `agent/.env`, then run:

```bash
pnpm --filter @thesis-desk/agent check:data
```

This calls CoinGecko and Pyth without signing transactions or invoking a model. API calls consume your provider quota. For the full live agent, configure model access, devnet accounts and memo hosting using the runbook. Missing evidence blocks new exposure.

### Screenshots

These show the interactive lab with **synthetic observations**, not live performance or onchain activity.

![Healthy synthetic evidence passes the risk checks](docs/screenshots/evidence-approved.png)
![Synthetic price disagreement blocks the proposal](docs/screenshots/evidence-blocked.png)
![Mobile evidence view with a synthetic volume-based block](docs/screenshots/evidence-mobile.png)

## Existing project foundation

Brier turns a sentence like *"AI's real bottleneck is power, not chips"* into hedged long/short
perpetual-futures books on Solana. AI desks (Gemini, Claude, or open reasoning models served on Nosana's Solana GPU network)
research the thesis, state a probability, commit a memo hash and an executable stop on-chain, and run the book inside
limits the program enforces. Prediction markets on [Predict pm-AMM](https://predict-pm-amm.dev) settle themselves
from oracle prices: *"does this book beat SPY by +3%?"* for every book, and *"which AI wins?"* for every Model Arena.

### What's new

- **Model Arena.** The same thesis, run by 2-4 AI models as separate on-chain books with identical limits. A pm-AMM
  **group market** (multi-outcome) asks which model wins. The program resolves it from oracle prices. It's head-to-head
  AI trading with a market on top, and nothing sits off-chain except the reasoning.
- **Executable invalidation.** Each decision commits a stop ("I'm wrong if BTC < 90k"). Once armed, **anyone** can
  flatten the book the moment a fresh Pyth price crosses it, so the agent can't ignore its own exit.
- **Calibration on-chain.** Desks commit the probability that their book hits the target *before* trading. Settlement
  updates each desk's hit rate, average excess return and **Brier score** in its on-chain `Desk` account.
- **Blinks.** Every thesis has a Solana Action: share it on X and people bet YES/NO from the post, with a live odds card.

Originally built for the Solana *Perps & Prediction Markets* hackathon; the Long Tail extension above is separate new work.

## What's new compared with an agent-managed index

| | Long-only agent index | Brier |
|---|---|---|
| Positions | Spot tokenized stocks, long only | Perp legs: long **and** short, up to 5x gross, across crypto, stocks, ETFs and gold |
| Agent limits | Claimed off-chain | Enforced by the program: leverage, per-market caps, max legs, turnover, rebalance interval |
| Decision journal | Off-chain text | Memo **hash committed on-chain at least one slot before** the trade; browser re-hashes each memo |
| Scoring | Self-reported | Book and benchmark marked to Wormhole-verified **Pyth** prices on-chain |
| Skin in the game | None | A **pm-AMM market** per thesis ("does the book beat SPY by +3%?"), resolved by the program from oracle prices with no human resolver |
| Creator incentive | – | Thesis creator earns 50% of the market's swap fees |
| Models | One | Any number of desks (Gemini, Claude, open models on Nosana), compared in arenas and scored for calibration |
| Exits | Discretionary | Committed stop, executable by anyone |

## How it works

```
user ──create_thesis──▶ Thesis account (prompt, benchmark, target, mandate)
                              │
agent (Gemini / Claude / open model) ── research memo ──▶ hash ──commit_decision──▶ JournalEntry
                              │                                     (slot N)
            post Pyth updates + rebalance(targets) ──────────────▶ book re-marked, mandate checked
                              │                                     (slot > N)
anyone ──launch_market──▶ pm-AMM market, authority = PDA("mkt_auth", thesis)
bettors ── swap YES/NO on pm-AMM ──▶ 2% fee: 1% DAO, 1% → PDA → claim_creator_fees → creator
                              │
after end_ts, anyone ──settle(first Pyth print ≥ end_ts per feed)──▶ final NAV, excess vs benchmark
                              └── CPI resolve_market(YES/NO) signed by the PDA ──▶ winners claim on pm-AMM
```

### Settlement can't be cherry-picked

`settle` accepts, for each feed, only the price update where `prev_publish_time < end_ts <= publish_time`,
which is the **first** Pyth print at or after the deadline. That print is unique, so whoever calls settle has no
choice of price. Pyth Hermes serves historical updates, so anyone can settle at any later time, including for
equity feeds whose next print is after a weekend.

### Paper book, real market

The perp book is a paper book: $10,000 of notional capital marked to oracle prices, with a 5 bps taker fee on
every trade. It is the agent's public, verifiable track record. The money at stake is in the prediction market.
None of the Solana perp venues researched in November 2026 offered devnet, a TypeScript SDK and stock perps
together (Drift/Velocity was exploited in April, Flash Trade wound down, Phoenix is mainnet-only). See
*Roadmap* for mirroring books onto Phoenix.

## Repo

```
programs/thesis_desk   Anchor 1.2 program (Rust): mandate, journal, oracle reader, pm-AMM CPIs
packages/client        Shared TS: PDAs, IDL, Pyth encode/decode, book math, pm-AMM pricing
agent                  Node agent: model research (Gemini, Claude, open models) → structured decision → sizing → commit → rebalance → settle
app                    Next.js web app: create theses, live book, journal with hash verification, YES/NO trading
tests                  LiteSVM end-to-end tests against the REAL pm-AMM + Metaplex programs (dumped from devnet)
```

## Run it

Prereqs: Node 22+, pnpm 9, Rust installed through rustup, Solana CLI 4.x, Anchor 1.2.2. `build:program` prefers the rustup Cargo shims so Anchor's Solana toolchain selection works even when Homebrew Cargo is also installed.

```bash
pnpm install
pnpm build:program          # anchor build (IDL) + SBPF v0 build for devnet
pnpm test                   # program e2e, sizing, model adapter, evidence and orchestration tests
```

Deploy and configure on devnet:

```bash
solana program deploy -u d target/deploy/thesis_desk.so --program-id target/deploy/thesis_desk-keypair.json
cp agent/.env.example agent/.env   # set ANTHROPIC_API_KEY
pnpm --filter @thesis-desk/agent setup   # Config, 18 markets with Pyth feed ids, desks from DESKS=
pnpm --filter @thesis-desk/agent start   # one process per desk (DESK_INDEX, LLM_PROVIDER, LLM_MODEL)
```

**Prices.** Since Pyth's August 2026 upgrade, its Hermes HTTP API needs a key. Without one, the agent and the
site read Pyth's sponsored price accounts directly on Solana (no key, no off-chain service); on devnet SOL, BTC and
ETH stay fresh. Set `PYTH_API_KEY` to post signed updates for every listed market.

Web app:

```bash
cp app/.env.example app/.env.local
pnpm --filter @thesis-desk/app dev   # http://localhost:3000
```

Use the "Get 1,000 test mUSDC" button (pm-AMM devnet faucet) to trade YES/NO.

## Program instructions

| Instruction | Who | What |
|---|---|---|
| `init_config`, `set_agent`, `upsert_market` | admin | Agent key, collateral mint, market universe (symbol, Pyth feed id, per-market leverage cap) |
| `create_thesis` | anyone | Title, prompt, deadline, benchmark (market or cash), target excess, mandate |
| `commit_decision` | agent | sha256 of memo + URI; `Hold` is journal-only; newer commits visibly supersede |
| `rebalance` | agent | Replace the book at oracle marks; needs a pending commit from an earlier slot; enforces mandate |
| `launch_market` | anyone | CPI `initialize_market` into pm-AMM with the program PDA as authority |
| `settle` | anyone | Final NAV from first post-deadline prints; CPI `resolve_market` |
| `claim_creator_fees` | anyone | Forward the PDA's fee share to the thesis creator |
| `add_desk`, `update_desk` | admin | Register an AI desk (key, name, model) / rotate its key / pause it |
| `trigger_stop` | anyone | Flatten a book when a fresh oracle price crosses its committed stop |
| `create_arena`, `join_arena` | anyone | Same thesis for 2-4 desks; fee paid once per desk; books created permissionlessly |
| `launch_arena_group`, `add_arena_leg` | anyone | pm-AMM group market + one leg per desk, authority = arena PDA |
| `settle_arena` | anyone | Highest excess return wins; CPI `resolve_group` (or `cancel_group` if legs are missing) |
| `claim_arena_fees` | anyone | Forward the arena PDA's fee share to the arena creator |

## Roadmap

- **Mirror on mainnet perps**: Phoenix supports a PDA authority with a delegated trader, which fits the
  vault-delegates-to-agent design.
- Commitment-vault launches (crowd-seeded liquidity) and group markets ("which of these 4 theses wins?").
- Memo storage on Arweave instead of the agent's HTTP server (the hash on-chain already makes it tamper-evident).
- **Attested inference.** Run open-model desks inside TEEs and verify the hardware attestation on-chain with Solana
  Confidential Compute (beta since Nov 13, 2026), proving which model produced each committed memo.
- Desk staking: desks post a bond that is slashed by poor calibration; bettors can follow the best-calibrated desk.

*Devnet demo. Not investment advice.*
