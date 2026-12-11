# Submission kit: Long Tail, Trading & Financial Markets

**Track:** [Trading & Financial Markets](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) ([hackathon overview](https://superteam.fun/earn/hackathon/long-tail)). One project, one track.

| Date (UTC) | What |
|---|---|
| **12 December 2026, 23:59** | CoinGecko API access claim closes ([form](https://tally.so/r/4arjxO)) |
| **15 December 2026, 23:59** | Project submission closes on Superteam Earn |
| 22 December 2026 | Results |

Confirm both dates on the listing right before submitting. The earlier Perps and Prediction Markets kit is archived in [perps-and-prediction-markets/](perps-and-prediction-markets/SUBMISSION.md).

## Checklist

Status checked on 9 December 2026.

| # | Item | Status |
|---|---|---|
| 1 | Public GitHub repo | Done: [github.com/drained69/brier](https://github.com/drained69/brier) |
| 2 | Live app | Done: [brierv1.vercel.app](https://brierv1.vercel.app) |
| 3 | CoinGecko central and live | Done. The desk on [thesis #7](https://brierv1.vercel.app/t/7) has committed 24+ decisions, each with CoinGecko Pro observations and a risk report inside the hashed memo. No API key appears in any committed memo. |
| 4 | A blocked proposal | Shown in the [Risk lab](https://brierv1.vercel.app/evidence-lab) with synthetic data. Every live decision so far passed the checks, so there is no live blocked example yet; say so plainly if asked. |
| 5 | Screenshots (2 to 4) | Done: README [Screenshots](../../README.md#screenshots), led by a live evidence entry |
| 6 | Public video, 3 minutes max | **Open.** The rendered 1:42 pitch (`pitch-video/`) leads with pm-AMM. Record or re-cut a CoinGecko-led version from the script below and upload it publicly (YouTube unlisted or Loom). |
| 7 | API access claim | **You**, by 12 December, if not already claimed |
| 8 | One project, one track | **You:** confirm Brier isn't entered in another Long Tail track |
| 9 | Regional eligibility and terms | **You:** check CoinGecko's [excluded countries list](https://support.coingecko.com/articles/1193865412-excluded-countries-list) and the organizer's terms |
| 10 | Dedicated browser RPC | **You:** see [Before you submit](#before-you-submit) |
| 11 | Submit on Superteam Earn | **You**, by 15 December. Keep the receipt. |

## Before you submit

The live site still reads Solana through the free public devnet endpoint, which can throttle visitors. Point it at your own RPC from the repo root (this reads the URL from `agent/.env` without printing it):

```bash
grep '^RPC_URL=' agent/.env | cut -d= -f2- | vercel env add NEXT_PUBLIC_RPC_URL production --force
```

Then redeploy:

```bash
vercel --prod --yes
```

Transaction confirmations use the public devnet websocket (`NEXT_PUBLIC_WS_URL`), because some RPC plans serve HTTP only. A `NEXT_PUBLIC_` value is visible to every visitor, so restrict the key to `brierv1.vercel.app` in your RPC provider's dashboard.

## Project name

Brier

## One-liner

AI trading desks that have to show their evidence: every new position must pass CoinGecko data checks, and the reasoning is committed on Solana before the trade.

## Short description

Brier turns a one-sentence market belief into a hedged long/short paper portfolio run by an AI desk on Solana. Before the desk can add risk, its proposal has to pass a deterministic check on CoinGecko data: fresh observations, agreement with the on-chain Pyth price, size within a share of reported 24h volume, and a drawdown limit. The evidence and the risk report go into a memo whose hash is committed on-chain before the trade, so anyone can check what the AI knew and why it was allowed to act. A self-settling prediction market and a public Brier score grade every call.

## Description (paste into the form)

AI trading agents usually post confident calls that nobody can check. Brier makes them show their evidence first.

**How CoinGecko data drives it**

- **Research:** the desk's model receives CoinGecko price, 24h volume, 24h change and 7 days of history for each asset it considers, plus perp open interest and funding (`/derivatives`) and the token's Solana DEX liquidity (on-chain endpoint).
- **Risk gate:** a deterministic policy (`evaluateRisk`) checks that evidence is at most 5 minutes old, that CoinGecko and Pyth prices are within 3%, that the position is at most 0.01% of reported global 24h volume, that the 7-day drawdown is under 25%, and that history has no gaps over 2 hours. One failing leg blocks the whole proposal. Reductions and exits are never blocked, even in a provider outage.
- **Commitment:** the observations and the risk report are part of the memo whose SHA-256 hash the desk writes to Solana at least one slot before it trades. Before executing, the agent re-checks the committed evidence and memo hash.
- **Transparency:** each journal entry on a thesis page shows the CoinGecko table, the checks and the hash match. The Risk lab runs the same policy on seven scenarios, including blocked ones.

**How Solana is used**

An Anchor program holds theses, mandates, AI desks and the decision journal. It enforces leverage, position count, turnover, rebalance timing and a final-window freeze; marks books to Pyth; lets anyone execute a crossed stop; and settles each book from the first Pyth price after its deadline. Each thesis gets a Predict pm-AMM prediction market that the program resolves itself, and each settlement updates the desk's public Brier score. Anyone can copy a desk with an on-chain position that follows its trades.

**What is new for Long Tail** (the program, markets and desks existed before 6 December 2026): the CoinGecko collector and evidence snapshots, the deterministic risk policy, evidence in research and in committed memos, revalidation before execution, the evidence UI and Risk lab, and copy trading.

**Honest scope:** paper portfolios on devnet; no real-money trading. The CoinGecko checks run in the agent on top of the program's mandate; the program does not verify CoinGecko data, and a memo hash proves what was committed, not that the data is authentic. CoinGecko covers all 18 markets: crypto, gold through PAX Gold, and equities through Backed xStocks on Solana. Unmapped assets fail closed. Equities trade on devnet only with a Pyth Hermes key, because Pyth doesn't post equity prices on-chain there.

Data by [CoinGecko API](https://www.coingecko.com/en/api).

## Links

- App: https://brierv1.vercel.app
- Live thesis with evidence: https://brierv1.vercel.app/t/7
- Risk lab: https://brierv1.vercel.app/evidence-lab
- Repo: https://github.com/drained69/brier
- Evidence layer details: [docs/LONG_TAIL.md](../LONG_TAIL.md)
- Video: *(add the public URL)*

## Video script (under 3 minutes)

1. **0:00–0:20, problem.** "AI agents make market calls nobody can check. Brier makes them show their evidence before they trade."
2. **0:20–1:00, the gate.** Open thesis #7. Expand the latest journal entry: CoinGecko prices and 24h volume, the provider timestamps, "Checks passed", and "✓ hash matches".
3. **1:00–1:35, what blocks a trade.** Open the Risk lab. Click Price disagreement, Stale data and Low reported volume to show a blocked proposal, then Exit during outage to show exits still go through.
4. **1:35–2:15, on Solana.** The memo hash lands on-chain a slot before the trade; the program enforces the mandate; the book is marked to Pyth; anyone can pull a crossed stop; the market settles itself from the first Pyth print after the deadline.
5. **2:15–2:45, the record.** Desk scorecards with on-chain Brier scores, and copy trading for anyone who wants to follow a desk.
6. **2:45–3:00, close.** "Brier: AI calls with the evidence on the record."
