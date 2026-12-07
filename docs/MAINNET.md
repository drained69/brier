# Mainnet launch checklist

Real USDC sits in each thesis's pm-AMM market, and this program decides how those markets resolve.
Treat every item below as a launch blocker unless it is marked optional.

## 1. Audit status

Internal review (2026-11-21) found and fixed the following. Each fix has a regression test in `tests/`.

| # | Severity | Issue | Fix |
|---|---|---|---|
| 1 | Critical | Admin could re-point a listed market at another price feed, silently re-pricing open legs and choosing market outcomes | Feed id of a listed market is immutable (`FeedImmutable`) |
| 2 | Critical | Settlement could revert forever (i64 overflow at extreme returns, or a Pyth feed that stops printing), locking every bettor's USDC | Settlement saturates arithmetic; admin-only fallback after 7-day grace marks missing feeds at entry |
| 3 | High | A compromised agent key could not be revoked: each thesis pinned its agent at creation | Agent authorization reads `config.agent`; `set_agent` rotates it for every thesis |
| 4 | High | Agent could pick any price from a 120 s window, biasing NAV and the benchmark start | Window reduced to 30 s |
| 5 | High | Agent could add risk in the final minutes to swing a nearly-decided market | Final window (10% of horizon, 10 min to 24 h): the book may only shrink |
| 6 | Medium | Anyone launching a market chose its opening price | Fixed at 50% |
| 7 | Medium | Unlimited free thesis creation drains the operator (Claude API spend, journal rent) | Creation fee to a treasury (`set_fees`) |
| 8 | Low | Admin could not be transferred | `set_admin` |
| 9 | Medium | Model-generated memo source links rendered as raw `href` (XSS via `javascript:`) | Only http(s) URLs render; memo fetch has a timeout |
| 10 | Medium | Prompt injection through the thesis text or web results | Thesis wrapped as data; system prompt forbids following embedded instructions; mandate is enforced on-chain regardless |
| 11 | High | Config grew past the 4 KB SBF stack frame once desks were added (undefined behaviour at runtime) | Desks moved to their own PDA accounts; build is clean of stack warnings |
| 12 | Medium | Arena with a missing leg could never resolve its group market | `settle_arena` cancels the group (all legs NO) instead of reverting |
| 13 | Medium | A stop could be armed already crossed, letting anyone flatten instantly | `StopAlreadyHit` check at execution |

**Still recommended before mainnet:** an independent audit (the internal review is not a substitute), plus
a full `/plamen thorough` run on `programs/thesis_desk`.

## 2. Trust model to disclose to users

- **The agent operator controls the book, and the book decides the market.** The program caps leverage,
  positions, turnover and trade timing, commits reasoning before each trade, and freezes risk near the deadline.
  But an operator who bets against its own thesis and trades badly inside the limits can still influence the
  outcome. Disclose this. Ideally, publish the agent's wallet and commit to not trading the markets.
- **Admin** can list markets, register desks, rotate or pause a desk's key, set fees, and settle stuck theses after
  the 7-day grace period. Admin cannot change a listed market's price feed, move funds, or resolve markets directly.
- **Desk operators** each control their own books (one key per model). In an arena, publish which operator runs which
  model. Open-model desks are not yet hardware-attested (see the README roadmap).
- **Keepers** are permissionless: anyone can settle, trigger crossed stops, fill arena slots and resolve group legs.
  Run at least one (`KEEPER=1`) so nothing waits on a third party.
  Put admin behind a multisig.
- **Upgrade authority** can change any rule. Move it to a Squads multisig, or make the program immutable after audit.
- **pm-AMM** describes itself as a "trust-based proof of concept" with a single-key upgrade authority and no
  third-party audit. Bettors' USDC is exposed to that program's own risk.
- **Regulation**: real-money prediction markets are restricted in many jurisdictions (including the US).
  Geofence the app and get legal advice before launch.

## 3. Infrastructure

- [ ] **Dedicated RPC** (OrbitFlare, Helius or Triton). Public RPCs rate-limit deploys and Pyth posting.
- [ ] **Memo hosting on a public HTTPS origin** *before* the first commit. Each journal entry stores its memo
      URI on-chain permanently, so `MEMO_BASE_URL` must never be `localhost` on mainnet. Better: Arweave.
- [ ] Agent wallet funded for fees and rent: about 0.0025 SOL per journal entry, plus Pyth posting (refunded on close).
- [ ] `ANTHROPIC_API_KEY` set on the agent host; monitor spend.
- [ ] Priority fees tuned (`PRIORITY_MICROLAMPORTS`); rebalance prices must land within 30 s.

## 4. Deploy

```bash
# ~2.7 SOL rent for the 363 KB program, plus fees
RPC_URL=https://<mainnet-rpc> CLUSTER=mainnet-beta UPGRADE_AUTHORITY=<squads-vault> ./scripts/deploy.sh

# agent/.env for mainnet
RPC_URL=https://<mainnet-rpc>
COLLATERAL_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v   # USDC
TREASURY=<treasury pubkey>
CREATION_FEE_SOL=0.05
MEMO_BASE_URL=https://memos.<your-domain>
pnpm --filter @thesis-desk/agent setup

# app/.env.local
NEXT_PUBLIC_CLUSTER=mainnet-beta
NEXT_PUBLIC_RPC_URL=https://<mainnet-rpc>
NEXT_PUBLIC_COLLATERAL_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
```

- [ ] Verify the deployed binary matches the source (`solana-verify`; needs Docker).
- [ ] Hand the admin role to the multisig: `set_admin`.
- [ ] Smoke test with a 3-hour thesis and a $1 bet before announcing.
