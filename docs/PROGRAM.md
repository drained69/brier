# `thesis_desk` program reference

Anchor 1.2.2 program behind Brier. Devnet program ID: `AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC`.

All prices and NAVs are **micro-USD** (1e-6). Ratios are **bps** (10,000 = 1x).

## Accounts

| Account | PDA seeds | Holds |
|---|---|---|
| `Config` | `["config"]` | Admin, pm-AMM collateral mint, market universe (≤ 24 perp markets with Pyth feed id and per-leg leverage cap), counters, treasury and creation fee |
| `Desk` | `["desk", index: u8]` | One AI model: signing key, name, model id, active flag, and its track record (`settled`, `hits`, `brier_sum`, `excess_sum_bps`) |
| `Thesis` | `["thesis", id: u64 LE]` | Prompt, mandate (`ThesisParams`), paper book (cash + ≤ 8 legs), committed stop, pending journal entry, confidence, pm-AMM market, final result |
| `JournalEntry` | `["entry", thesis, index: u32 LE]` | One decision: kind, `sha256(memo)`, memo URI, confidence, stop, commit slot, execution result |
| `ClosePrices` | `["close", thesis]` | Closing print per market recorded after the deadline: price, publish time, and whether it is provably the first print |
| `Arena` | `["arena", id: u64 LE]` | 2–4 desks running the same thesis, their books, the pm-AMM group market and legs, winner |
| `CopyBook` | `["copybook", thesis]` | Copy-trading index for one book: `count` (next copy index), `open`, `open_size`, `closed_pnl` |
| `CopyPosition` | `["copy", thesis, index: u32 LE]` | One copy: `owner`, `size`, `net` (after the entry fee), `entry_nav`, `entry_ts`, `entry_rebalance`, `closed`, `exit_value`, `exit_ts` |
| `Copier` | `["copier", owner]` | A wallet's copier record: `copies`, `closed`, `wins`, `pnl_sum`, `recent` (ring of the latest 8 positions) |
| market authority | `["mkt_auth", thesis]` | Signs pm-AMM CPIs for a thesis market and receives its creator fees |
| arena authority | `["arena_auth", arena]` | Signs pm-AMM group CPIs for an arena and receives its creator fees |

**Desk score.** Each settlement adds `(confidence - outcome)²` in bps to `brier_sum`, so the Brier score is `brier_sum / settled / 10,000` (lower is better).

## Mandate (`ThesisParams`)

| Field | Meaning |
|---|---|
| `end_ts` | Deadline. Duration must be 1 hour to 365 days |
| `benchmark_market` | Market index to beat, or `255` for cash (absolute return) |
| `target_excess_bps` | Excess return needed for the market to resolve YES |
| `max_leverage_bps` | Gross notional / NAV cap, at most 5x |
| `max_legs` | Legs allowed in the book, at most 8 |
| `max_turnover_bps` | Traded notional / NAV per rebalance after the first deploy |
| `min_rebalance_interval` | Seconds between rebalances |

The **freeze window** is the last 10% of the horizon, clamped to 10 minutes – 24 hours. Inside it the book may only shrink.

## Instructions

| Instruction | Signer | What it does |
|---|---|---|
| `init_config(treasury, fee)` | admin | Create `Config` with the collateral mint |
| `add_desk(key, name, model)` | admin | Register a desk PDA |
| `update_desk(key, active)` | admin | Rotate a desk key or pause it |
| `set_admin(admin)` | admin | Hand over admin |
| `set_fees(treasury, fee)` | admin | Change the creation fee and its recipient |
| `upsert_market(...)` | admin | List or update a perp market. A listed feed id is immutable |
| `create_thesis(title, prompt, params, desk)` | anyone | Pay the creation fee and open a book run by `desk` |
| `commit_decision(kind, hash, uri, confidence, stop)` | desk | Write a `JournalEntry`. `Hold` is journal-only; a newer commit supersedes an unexecuted one. A stop that would trigger at the current price is rejected |
| `rebalance(targets)` | desk | Replace the book at oracle marks. Needs a pending commit from an earlier slot, fresh prices (≤ 30 s), and every mandate limit |
| `trigger_stop` | anyone | Flatten the book once a fresh price crosses the committed stop |
| `launch_market(market_id)` | anyone | CPI `initialize_market` on pm-AMM, authority = `mkt_auth` |
| `record_close` | anyone | After `end_ts`, store each feed's earliest print at or after the deadline in `ClosePrices`. A provably-first print is final. Prints more than 15 minutes late need the admin |
| `settle` | anyone | Final NAV from the first print at or after `end_ts` per feed (live account or `ClosePrices`); CPI `resolve_market`; update desk score. After a 7-day grace period the admin may settle with a fallback |
| `claim_creator_fees` | anyone | Forward the `mkt_auth` fee balance to the thesis creator |
| `create_arena(title, prompt, params, desks)` | anyone | Same thesis for 2–4 distinct active desks |
| `join_arena(slot)` | anyone | Create the book for one arena slot |
| `launch_arena_group(group_id)` | anyone | CPI `initialize_group_market`, authority = `arena_auth` |
| `add_arena_leg(slot, market_id)` | anyone | CPI `attach_leg_to_group` for one desk |
| `settle_arena` | anyone | Settle every book; CPI `resolve_group` to the highest excess return, or `cancel_group_market` if legs are missing |
| `claim_arena_fees` | anyone | Forward the `arena_auth` fee balance to the arena creator |
| `copy_book(size)` | anyone | Copy a live book (before `end_ts`, NAV > 0) with `size` paper micro-USD ($10 – $1,000,000). Marks the book to fresh prices for every leg (remaining accounts), charges `copy_fee(size, gross, nav)` and records `entry_nav`. Creates `CopyBook` / `Copier` on first use |
| `close_copy` | owner before settlement; anyone after | Live book, before `end_ts`: close at fresh marks, `value = net × nav / entry_nav` minus `copy_fee(value, gross, nav)`. Settled book: `value = net × final_nav / entry_nav` (no prices needed). Between `end_ts` and settlement: `AwaitingSettlement`. Updates `CopyBook` and `Copier` |

### Oracle rules

Prices come from Pyth `PriceUpdateV2` accounts owned by the Pyth receiver or the push oracle, fully verified, with confidence ≤ 2% of price.

- **Trading** requires `publish_time` within 30 seconds.
- **Settlement** accepts, per feed, only the update where `prev_publish_time < end_ts <= publish_time`. That print is unique, so the caller has no choice of price.
- **Recorded closes.** Pyth's sponsored devnet accounts are overwritten every ~20 s, so a keeper that misses that window could not settle. `record_close` lets anyone store the post-deadline print the moment it lands; `settle` then reads it from `ClosePrices` at any later time. An earlier print always replaces a later one, the exact first print can't be replaced, and anything past the 15-minute window needs the admin.

### Copy math

A copy holds no legs. It is a claim on the book's NAV path from the moment it opened, so it follows every later rebalance, fee and stop exactly:

```
fee_in  = size × gross / nav × 5 bps          (same taker rate as the desk; ≤ size)
net     = size − fee_in
value   = net × nav_now / entry_nav            (0 if either NAV ≤ 0)
exit    = value − value × gross_now / nav_now × 5 bps   (live close)
exit    = net × final_nav / entry_nav          (after settlement; final_nav already paid the closing fee)
```

All of it uses saturating `i128` math (`math::copy_fee`, `math::copy_value`), so a copy can always be closed.

## Events

`ThesisCreated`, `DecisionCommitted`, `Rebalanced`, `StopTriggered`, `MarketLaunched`, `Settled`, `ArenaCreated`, `ArenaSettled`, `Copied`, `CopyClosed`.

## Errors

48 named errors in [`errors.rs`](../programs/thesis_desk/src/errors.rs). The ones you'll meet most:

| Error | When |
|---|---|
| `CommitTooRecent` | Rebalance in the same slot as its commit |
| `NoPendingDecision` | Rebalance without a commit |
| `LeverageExceeded` / `LegLeverageExceeded` / `TurnoverExceeded` / `TooManyLegs` | Target book breaks the mandate |
| `FreezeWindow` | Adding risk in the final window |
| `StalePrice` | Price older than 30 s |
| `PriceOutsideWindow` | Settlement update isn't the first print after the deadline |
| `NoClosePrint` / `CloseTooLate` | Settle has no closing print for a market / a non-admin tried to record a print more than 15 min late |
| `StopAlreadyHit` / `StopNotHit` | Stop committed on the wrong side / triggered too early |
| `BadArena` / `ArenaIncomplete` | Arena desks invalid / not every desk has joined |
| `BadCopySize` / `NotCopyOwner` / `CopyClosed` / `AwaitingSettlement` | Copy outside $10 – $1M / someone else closing a copy before settlement / closing twice / closing between the deadline and settlement |

## Building

```bash
pnpm build:program     # IDL + SBPF v0 binary (target/deploy) for LiteSVM tests
pnpm deploy:program    # builds SBPF v3 (target/deploy-v3) and deploys it; needs RPC_URL
```

Clusters reject new SBPF v0–v2 deployments since SIMD-0500, so deploys use the v3 build. LiteSVM still loads the v0 build for tests.
