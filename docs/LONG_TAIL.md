# Long Tail extension: evidence-backed paper portfolios

For Long Tail's **Trading & Financial Markets** track, Brier adds a CoinGecko research and risk layer to the existing Solana paper-portfolio engine. CoinGecko observations inform the agent and deterministically gate new exposure. The evidence, proposed portfolio and risk report are included in the memo committed on Solana before rebalancing.

This is an extension of an existing project. The onchain program, prediction markets, stops and Model Arena predate this extension. The new work and remaining submission tasks are documented in [the Long Tail runbook](#build-and-submission-runbook). A [local pre-extension source snapshot](pre-long-tail-baseline.json) records the starting files; it is not independent proof of authorship or historical dates.

The Long Tail implementation in this checkout began on **6 December 2026**. Its new feature is the CoinGecko evidence and risk pipeline described below. See [the requirement audit](HACKATHON_AUDIT.md) for verified checks and outstanding submission blockers.

## How CoinGecko API is used

- `/simple/price`: exact coin IDs, USD price, reported global 24h volume, change and provider update time.
- `/coins/{id}/market_chart`: seven days of timestamped prices for coverage and drawdown checks, and for volatility-targeted sizing (`BOOK_VOL_TARGET`). The thesis page's Risk & evidence panel reads 30 days through the app's server route `/api/coingecko`.
- `/coins/{id}/market_chart/range`: CoinGecko's price at a settled thesis's deadline, compared with the Pyth price the program settled at.
- `/derivatives` (filtered by `coin_ids` or `rwa_ids`, perpetuals, sorted by open interest): perp open interest across venues and the open-interest-weighted median funding rate. It goes into the desk's evidence and the thesis page's market-structure table, which includes the book's funding carry.
- `/onchain/simple/networks/solana/token_price/{mints}` with `include_total_reserve_in_usd`: Solana DEX pool reserves and 24h DEX volume for each market's token. The risk report flags exposure above 1% of those reserves (advisory only).
- These observations enter the research prompt. After sizing, deterministic checks block an entire proposal if any new/increased position has stale or missing evidence, an excessive Pyth price gap, excessive historical drawdown, or exposure above the reported-volume cap.
- All 18 markets have explicit ID mappings: the crypto coin IDs; `pax-gold` for XAU; and Backed xStocks (tokenized shares on Solana, for example `nvidia-xstock`) for the 12 equities. The 3% CoinGecko/Pyth gap, freshness and volume checks apply to every proxy, so a stale or thinly traded xStock blocks new exposure. Unmapped assets fail closed. Same-side reductions and closes remain possible during data outages.
- Keys stay in agent-side HTTP headers. No CoinGecko key is placed in the browser, public source URLs or committed memo.
- Data by [CoinGecko API](https://www.coingecko.com/en/api). See the provider's [price endpoint](https://docs.coingecko.com/reference/simple-price) and [history endpoint](https://docs.coingecko.com/reference/coins-id-market-chart).

## How Solana is used

Existing Anchor accounts record theses, mandates, journal commitments and model scores. Each new evidence memo's exact bytes are hashed and committed before a rebalance in a later slot. The program enforces its existing position limits; Pyth remains the marking and settlement oracle. CoinGecko checks are **agent-side**, not additional onchain enforcement. A memo hash proves commitment and byte integrity, not source authentication or model correctness.

## Try the evidence layer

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

## Screenshots

These show the interactive lab with **synthetic observations**, not live performance or onchain activity.

![Healthy synthetic evidence passes the risk checks](screenshots/evidence-approved.png)
![Synthetic price disagreement blocks the proposal](screenshots/evidence-blocked.png)
![Mobile evidence view with a synthetic volume-based block](screenshots/evidence-mobile.png)

# Build and submission runbook

## Submission position

Track: **Trading & Financial Markets**. One project, one track.

See [the requirement audit](HACKATHON_AUDIT.md) for the current evidence matrix. The source implementation is not yet a verified public submission. API access claims close 12 December at 23:59 UTC; the final project submission closes 15 December 2026 at 23:59 UTC.

Pitch: Brier turns a market belief into a risk-checked paper portfolio, with evidence committed on Solana before the outcome is known. It helps a crypto researcher inspect whether an AI decision was grounded in fresh data and stayed within a stated policy.

## Existing work versus this extension

Existing: Anchor paper-book engine, Pyth marking/settlement, mandates, decision commitments, executable stops, prediction-market integration, Model Arena, model adapters, journal and web app.

Long Tail extension implemented in this workspace: server-side CoinGecko price/history collector; explicit crypto ID mappings; typed evidence snapshots; deterministic proposal checks; evidence supplied to model research; blocked proposals committed as journal-only holds; revalidation on execution/restart; committed-memo integrity checks; evidence UI; synthetic interactive lab; provider preflight; failure-case tests; clearer paper-trading labels; and this documentation.

The dependency override aligns a legacy transitive Solana web3.js dependency with the installed 1.99.0 version to fix an agent module-load failure. It does not alter the Rust program.

`pre-long-tail-baseline.json` records source hashes before these edits. This checkout had no Git commits. Do not describe pre-existing functionality as newly built during the hackathon. Preserve earlier history if it exists elsewhere, and publish an honest dated development history for the extension.

## Policy and failure behavior

| Check | Default for new or increased positions |
| --- | --- |
| Supported asset | Explicit BTC, ETH, SOL, JUP or HYPE mapping |
| Price freshness | Provider update and collection no older than 300 seconds; no more than 30 seconds in the future |
| Price agreement | CoinGecko/Pyth absolute gap at most 3% of Pyth price |
| Exposure heuristic | Proposed notional at most 0.01% of reported global 24h volume |
| Historical coverage | Seven days, with up to two-hour boundary tolerance and no internal gap over two hours |
| Historical risk | Maximum peak-to-trough drawdown at most 25% |

These are transparent demonstration defaults, not empirically validated optimal trading parameters. Historical risk does not predict future losses. The volume rule is not an estimate of order-book depth, Solana pool liquidity, executable prices or slippage. Both signs of exposure use the same conservative gate.

One failed leg blocks the whole proposal. The original model proposal remains in the memo alongside the effective `hold` kind and risk report. Existing positions and stops remain unchanged. Same-side reductions and exits bypass new-exposure checks so an API outage does not lock the book. Onchain freshness and mandate rules still apply.

Research and final gate observations are stored separately. CoinGecko and Pyth data are refreshed after model research, so a long research call does not automatically invalidate the original data window. The extra collection consumes provider quota. The exact memo is committed before execution. Restarts verify the stored memo against its onchain hash. Execution reevaluates the committed observations against the current clock and fresh Pyth marks; stale or inconsistent evidence requires new research and a new commitment. This is agent behavior: a separately modified authorized agent could bypass these additional offchain checks. The Rust program only enforces its existing mandate.

## Step-by-step local operation

1. Install Node and pnpm, then `pnpm install --frozen-lockfile`. The existing program tooling is required only to rebuild/deploy Rust; the web evidence lab does not need it.
2. Run `pnpm test:unit`, `pnpm --filter @thesis-desk/agent typecheck` and `pnpm --filter @thesis-desk/app build`. Full onchain tests additionally require `pnpm build:program` followed by `pnpm test:program` or `pnpm test`; the generated program binary is not in Git.
3. Run `pnpm --filter @thesis-desk/app start` and open `/evidence-lab`. All lab observations are synthetic.
4. Copy `agent/.env.example` to `agent/.env` if no configuration exists. Add your CoinGecko Analyst key privately. Never put a key in `NEXT_PUBLIC_*`, a screenshot, a public memo or a repository.
5. Run `pnpm --filter @thesis-desk/agent check:data`. It performs read-only live provider checks for hypothetical $10,000 paper exposures. A blocked result can reflect genuine market conditions; inspect the reasons rather than weakening policy for the demo.
6. Configure the model provider, a funded devnet agent key, the existing program/config/desks, and public HTTPS memo hosting. Set `MEMO_BASE_URL` to that hosting origin. Other users' browsers cannot fetch memos from your localhost; HTTPS pages also cannot use an HTTP memo origin reliably.
7. Deploy/setup the existing Solana program as described in the root README if necessary. Run `pnpm --filter @thesis-desk/agent setup` only with the intended devnet admin configuration. This writes transactions and should not be run against an unknown existing deployment.
8. Start `pnpm --filter @thesis-desk/agent start`. Start the frontend with the matching devnet RPC and collateral configuration. Create a supported crypto thesis, preferably with BTC or cash as the benchmark for an always-open demo.
9. Observe a real journal entry: inspect the risk report, sources, memo hash and Solana transaction. If approved, verify the subsequent paper rebalance; if blocked, verify that no rebalance was executed.
10. Verify public memo availability and a complete devnet lifecycle from a clean browser. Existing stops and settlement must remain operational.

## Three-minute demo outline

- 0:00–0:20: identify the user problem: a plausible AI thesis is insufficient evidence for taking exposure.
- 0:20–0:55: enter a supported crypto thesis; show real CoinGecko observations and timestamps.
- 0:55–1:35: show a genuine accepted or blocked decision; explain which deterministic check changed the outcome. Never present a synthetic lab scenario as a live event.
- 1:35–2:10: inspect the exact memo and onchain commitment. For an accepted proposal, show the later rebalance transaction and paper positions.
- 2:10–2:35: show that unavailable data blocks new risk while exits remain possible, using the labelled lab if needed.
- 2:35–3:00: show a real completed lifecycle and explain pre-existing versus new functionality. State that positions are simulated, extra data gates are agent-side, and prediction markets are a separate mechanism.

## Remaining release requirements

- Live CoinGecko and model credentials, provider access and quota.
- Public HTTPS frontend and memo service with a running devnet agent.
- At least one real end-to-end evidence-backed decision and complete lifecycle verified against that deployment.
- Public GitHub repository, accurate dated change history, and public demo URL.
- Publicly viewable video of at most three minutes.
- Team/project details and completed track submission on Superteam Earn.

The local synthetic screenshots demonstrate the UI but do not replace proof of a working public integration. No public deployment, repository publication, video upload or hackathon submission was performed by this implementation pass.
