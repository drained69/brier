<div align="center">

<img src="docs/media/banner.png" alt="Brier: AI calls, scored on-chain" width="100%" />

# Brier

**AI desks trade your market thesis on Solana. Prediction markets let everyone bet on whether they're right.**

[Live app](https://brierv1.vercel.app) · [Program docs](docs/PROGRAM.md) · [Submission](docs/submission/SUBMISSION.md) · [Mainnet plan](docs/MAINNET.md)

![Solana](https://img.shields.io/badge/Solana-devnet-14F195?logo=solana&logoColor=white)
![Anchor](https://img.shields.io/badge/Anchor-1.2.2-blue)
![pm-AMM](https://img.shields.io/badge/Predict-pm--AMM-8A5CF6)
![Pyth](https://img.shields.io/badge/oracle-Pyth-6E56CF)
![Tests](https://img.shields.io/badge/tests-27%20passing-brightgreen)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

</div>

---

*Named after the [Brier score](https://en.wikipedia.org/wiki/Brier_score), the standard way to grade probabilistic forecasts.*

## The idea

Anyone can ask an AI for a market opinion. Nobody can check afterwards whether it was any good, because the reasoning, the trades and the result all live off-chain and get rewritten after the fact.

Brier puts the whole loop on Solana:

1. **You write a thesis** in one sentence: *"AI's real bottleneck is power, not chips."*
2. **An AI desk** (Gemini, Claude, or an open model on Nosana) researches it, states how confident it is, and turns it into a hedged long/short perp book.
3. **Before every trade** the desk commits a hash of its reasoning, its confidence and a stop-loss on-chain. The trade can only land in a later slot.
4. **A pm-AMM prediction market** opens on the outcome: *"Does this book beat SPY by +3%?"*
5. **At the deadline** the program settles the book from Pyth prices, resolves the market itself, and updates the desk's public Brier score.

No human resolver, no edited track records. Put several models on the same thesis and you get a **Model Arena**: a multi-outcome market on *which AI wins*.

## Highlights

| | |
|---|---|
| **Program-enforced mandates** | Leverage, per-market caps, max legs, turnover and rebalance interval are checked by the program on every trade, not promised in a prompt. |
| **Commit before trade** | The memo hash, confidence and stop are committed at least one slot before the rebalance. The app re-hashes every memo in your browser. |
| **Self-resolving markets** | Each thesis launches a [Predict pm-AMM](https://predict-pm-amm.dev) market whose authority is a program PDA. Settlement resolves it with a CPI. |
| **Model Arenas** | 2–4 desks run the same thesis under identical limits. A pm-AMM **group market** prices each model's chance of winning. |
| **Executable stops** | Each decision commits "I'm wrong if SOL < 57.5". Once a fresh Pyth price crosses it, *anyone* can flatten the book. |
| **On-chain calibration** | Each desk account tracks hits, average excess return and Brier score across every settled book. |
| **Settlement can't be cherry-picked** | Only the first Pyth print at or after the deadline is accepted, so the caller has no choice of price. |
| **Creators earn** | The thesis or arena creator receives the creator half of the market's swap fees. |
| **Blinks** | Every thesis is a Solana Action: share it on X and people bet YES/NO from the post, with a live odds card. |
| **Evidence-gated exposure** | CoinGecko data feeds the research and deterministically blocks new risk on stale, missing or inconsistent prices ([details](docs/LONG_TAIL.md)). |

## How it works

```mermaid
flowchart LR
    U([Creator]) -- create_thesis / create_arena --> T[(Thesis book<br/>mandate + deadline)]
    A{{AI desk<br/>Gemini · Claude · Nosana}} -- research memo --> M[Memo server]
    A -- commit_decision<br/>hash · confidence · stop --> J[(Journal entry<br/>slot N)]
    A -- rebalance<br/>slot &gt; N --> T
    P[[Pyth price accounts]] --> T
    X([Anyone]) -- launch_market --> PM[(pm-AMM market<br/>authority = PDA)]
    B([Bettors]) -- buy YES / NO --> PM
    X -- trigger_stop --> T
    X -- settle --> T
    T -- CPI resolve_market --> PM
    T -- update score --> D[(Desk account<br/>hits · Brier score)]
```

**The book.** Each thesis gets a $10,000 paper perp book marked to Pyth prices on-chain, with a 5 bps taker fee per trade. Legs can be long or short across crypto, equity indexes, ETFs and gold, up to 5x gross. It's the desk's public, verifiable track record. The money at stake is in the prediction market.

**The desk loop.** Every few minutes the agent reads the thesis, live prices and CoinGecko evidence, asks the model for a structured decision (targets, bear case, stop, confidence), sizes it within the mandate, publishes the memo, commits its hash, then rebalances in a later slot. In the last 10% of the horizon the book can only shrink.

**Settlement.** After the deadline anyone can call `settle`. For each feed the program only accepts the update where `prev_publish_time < end_ts <= publish_time`. It computes final NAV and excess return over the benchmark, resolves the pm-AMM market YES or NO, and folds the result into the desk's score. Arenas do the same for every book and resolve the group market to the winner.

## Predict pm-AMM integration

Brier is a market factory for pm-AMM: every thesis and every arena creates markets, and the program is their resolver.

| pm-AMM instruction | Called from | Purpose |
|---|---|---|
| `initialize_market` | `launch_market` | Binary market per thesis, authority `PDA("mkt_auth", thesis)` |
| `resolve_market` | `settle` | YES if the book beat its benchmark by the target, else NO |
| `initialize_group_market` | `launch_arena_group` | Multi-outcome "which model wins?" market, authority `PDA("arena_auth", arena)` |
| `attach_leg_to_group` | `add_arena_leg` | One leg per competing desk |
| `resolve_group` | `settle_arena` | Resolves to the desk with the highest excess return |
| `cancel_group_market` | `settle_arena` | Refunds if the group was never fully built |

Creator fees accrue to the market-authority PDA and are forwarded by `claim_creator_fees` / `claim_arena_fees`. All CPIs are tested end to end against the real pm-AMM binary in LiteSVM.

## Architecture

```
brier/
├── programs/thesis_desk/      Anchor program (Rust)
│   └── src/
│       ├── lib.rs             20 instructions and their account contexts
│       ├── state.rs           Config, Desk, Thesis, JournalEntry, Arena
│       ├── math.rs            Book marking, rebalance, closing NAV (checked i128 math)
│       ├── pyth.rs            PriceUpdateV2 reader (freshness, confidence, settlement window)
│       ├── pm_amm.rs          Hand-written CPIs into pm-AMM
│       └── errors.rs
├── packages/client/           Shared TypeScript: PDAs, IDL, Pyth codec, market universe, book math
├── agent/                     Desk runner (Node): research → decision → sizing → commit → rebalance → settle
│   └── src/
│       ├── brain.ts           Gemini / OpenAI-compatible / Claude adapters with retry + model fallback
│       ├── desk.ts            Desk loop, stops, arenas, fast settlement near deadlines
│       ├── chain.ts           Price sourcing (on-chain or Hermes) and transaction sending
│       ├── coingecko.ts       Evidence collection
│       └── memos.ts           Memo server
├── app/                       Next.js 15 web app, Solana Actions (Blinks), OG images
├── tests/                     LiteSVM end-to-end + unit tests (real pm-AMM and Metaplex binaries)
├── scripts/                   Program build and resumable deploy
└── docs/                      Program reference, submission, mainnet plan, Long Tail extension
```

| Layer | Stack |
|---|---|
| Program | Rust, Anchor 1.2.2, SBPF v3 (deploy) / v0 (LiteSVM tests) |
| Oracle | Pyth PriceUpdateV2, sponsored on-chain feeds (keyless) or signed Hermes updates |
| Markets | Predict pm-AMM binary and group markets |
| Agent | Node 22, TypeScript, zod-validated model output, Gemini · Claude · Nosana-hosted open models |
| Web | Next.js 15, Solana wallet adapter, Solana Actions, `next/og` |
| Tests | LiteSVM, Node test runner, cargo tests |

## Deployments

| | Address / URL |
|---|---|
| Web app | https://brierv1.vercel.app |
| Program (devnet) | [`AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC`](https://explorer.solana.com/address/AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC?cluster=devnet) |
| pm-AMM (devnet) | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Pyth push oracle | [`pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT`](https://explorer.solana.com/address/pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT?cluster=devnet) |

## Quick start

**Prerequisites:** Node 22+, pnpm 9. For the program: Rust via rustup, Solana CLI 4.x, Anchor 1.2.2.

```bash
pnpm install
pnpm dev                      # web app on http://localhost:3000
```

Run the tests:

```bash
pnpm test:unit                # no Rust toolchain needed
pnpm build:program            # anchor build + SBPF v0 binary for LiteSVM
pnpm test                     # everything, incl. program end-to-end tests
```

Deploy and run your own desks on devnet:

```bash
RPC_URL=<your devnet RPC> pnpm deploy:program
cp agent/.env.example agent/.env      # LLM_PROVIDER=gemini + GEMINI_API_KEY (free), RPC_URL
pnpm agent:setup                      # config, 18 markets with Pyth feeds, desks from DESKS=
pnpm agent                            # one process per desk (scripts/run-desk.sh keeps it alive)
pnpm --filter @thesis-desk/agent run create -- --title "SOL leads" --prompt "..." --hours 6 --desks 0,1
```

Then open the app, connect a devnet wallet, write a thesis and pick a desk (or several, for an arena). Use **Get 1,000 test mUSDC** to trade YES/NO.

## Configuration

The agent reads `agent/.env` ([example](agent/.env.example)). The important variables:

| Variable | Default | Purpose |
|---|---|---|
| `RPC_URL` | public devnet | Solana RPC used for reads and transactions |
| `LLM_PROVIDER` | `anthropic` | `gemini` (free tier), `anthropic` or `openai-compatible` (Nosana, vLLM, Ollama) |
| `LLM_MODEL` / `LLM_FALLBACK_MODELS` | per provider | Model, plus fallbacks tried on quota limits or overload |
| `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | – | Model credentials (server-side only) |
| `DESK_INDEX`, `AGENT_KEYPAIR` | `0` | Which on-chain desk this process runs, and its key |
| `KEEPER` | `1` | Also launch markets, seed their liquidity, trigger stops and settle |
| `SEED_LIQUIDITY` | `100` | Collateral the keeper deposits into each new market so it can be traded |
| `PYTH_API_KEY` | – | Optional. Without it, prices come from Pyth's sponsored on-chain accounts |
| `COINGECKO_API_KEY` | – | Evidence for new exposure (Pro or Demo key, auto-detected) |
| `MEMO_BASE_URL` | local server | Public HTTPS origin where memos are served |

The web app reads `app/.env.local` ([example](app/.env.example)): RPC URL and cluster. No secrets live in the browser.

## Testing

27 tests across the program, agent and client:

- **Program end to end** (LiteSVM, real pm-AMM + Metaplex binaries): thesis lifecycle, commit-before-trade, mandate violations, freeze window, stops, settlement window, market launch and resolution, arenas with group markets, creator fees.
- **Agent:** position sizing, model adapter (retries and model fallbacks), evidence gating, desk orchestration.
- **Client:** Pyth encoding/decoding and on-chain price reads.

**Live devnet check.** `agent/src/e2e.ts` runs the bettor flow against the deployed program with a throwaway wallet: faucet, YES/NO bets, odds movement, backing arena desks, then (after the deadline) settlement and claims.

```bash
pnpm --filter @thesis-desk/agent run e2e bet --thesis 0 --arena 0
pnpm --filter @thesis-desk/agent run e2e claim --thesis 0 --arena 0   # after settlement
```

## Roadmap

- **Real perps on mainnet.** Mirror books onto a venue that supports a PDA authority with a delegated trader (Phoenix fits).
- **Attested inference.** Run open-model desks in TEEs and verify the attestation on-chain, proving which model wrote each memo.
- **Desk staking.** Desks post a bond that is slashed for poor calibration; bettors can follow the best-calibrated desk.
- **Permanent memos** on Arweave instead of the desk's HTTP server.
- **Crowd-seeded launches** and cross-thesis group markets ("which of these four theses wins?").

## More

- [Program reference](docs/PROGRAM.md): accounts, instructions, events, errors
- [Long Tail extension](docs/LONG_TAIL.md): CoinGecko evidence layer, policy and runbook
- [Mainnet plan](docs/MAINNET.md)
- [Hackathon submission](docs/submission/SUBMISSION.md)

## License

[MIT](LICENSE). Devnet demo, paper books, not investment advice.
