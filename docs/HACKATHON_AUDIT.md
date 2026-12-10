# Long Tail requirement audit — 6 December 2026

**Verdict: locally implemented, not ready for final submission.** The source supports the Trading & Financial Markets entry, but public delivery and live-provider evidence remain open. This is a requirement and reproducibility review, not a full smart-contract security audit or an organizer's eligibility decision.

## Authoritative sources

- [Trading & Financial Markets rules](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data)
- [Hackathon overview](https://superteam.fun/earn/hackathon/long-tail)
- [Builder Kit](https://faint-thicket-5vqq.here.now/index.html)
- [API access registration and submission deadline](https://tally.so/r/4arjxO)
- [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide)
- [Regional exclusions](https://support.coingecko.com/articles/1193865412-excluded-countries-list)

The selected track permits paper trading and devnet. Mainnet execution, profits, every suggested idea and all five tracks are not prerequisites. The matrix below separates source implementation from live proof and public deliverables.

## Requirement matrix

| Requirement | Current status | Evidence or open action |
| --- | --- | --- |
| CoinGecko central to product | Implemented; live proof open | `packages/client/src/coingecko.ts`, `packages/client/src/analytics.ts`, `agent/src/desk.ts`, `agent/src/sizing.ts`, `packages/client/src/evidence.ts`, `app/app/api/coingecko/route.ts`, `app/components/RiskPanel.tsx`. Observations inform research, gate exposure and set the volatility target; the thesis page shows live CoinGecko risk analytics. The agent still needs a configured API key for live gating. |
| Meaningful Solana integration | Implemented; local tests pass | Anchor accounts, committed memo hashes, mandate checks, Pyth marking, settlement and prediction-market CPIs. Public devnet lifecycle still unverified. |
| Working build | Local pass; public flow open | Production build and isolated unit tests work without private configuration. These do not establish that a hosted agent works. |
| Public app/demo URL | Not evidenced | A localhost lab exists. Supply and verify the public frontend and memo-service URLs. |
| Public GitHub repository | Not evidenced | This checkout has no commits or Git remote. A publication destination and public access remain unverified. |
| Public video, at most three minutes | Not evidenced | `LONG_TAIL.md` has an outline, not a video URL or recording. |
| README setup | Fixed locally | `test:unit` works without the ignored program binary; onchain tests have a separate documented build step. |
| Safe environment example | Present | Agent and app examples are placeholders. Private environment variants and generated keypair filenames are ignored. |
| CoinGecko explanation | Present | Dedicated README section and endpoint descriptions. |
| Solana explanation | Present | Dedicated README section distinguishes onchain mandates from agent-side data gates. |
| Two to four screenshots/GIFs | Present, limited evidence | Three screenshots are linked in README, explicitly synthetic lab examples. Add live-flow evidence for the working integration. |
| New work documented | Present; provenance limited | README dates the extension to 6 December. `pre-long-tail-baseline.json` records an earlier local snapshot, not independently verifiable authorship. Publish honest development history. |
| Attribution | Implemented | The evidence panel links the provider using the guide's endorsed text. Synthetic fixtures do not claim to be provider observations. |
| No leaked keys/fabricated results | Limited local check passed | Candidate source files were scanned for common credential patterns; none found. No Git history exists here to audit. Lab data is explicitly labelled synthetic. Recheck the exact publication bundle. |
| One project/one track | Selected; attestation open | This runbook selects Trading. Confirm the same project has not been submitted to another Long Tail track. |
| Regional eligibility/terms | User confirmation required | Residence and agreement to organizer terms cannot be established from source code. Use the official regional list. |
| Completed submission | Not evidenced | Submit through the selected Earn listing and keep a receipt. API registration is a separate step. |

The API access claim closes **12 December, 23:59 UTC**. The finished-project submission closes **15 December 2026, 23:59 UTC**. Results are scheduled for **22 December**. Confirm the listing/form again immediately before submitting.

## Local findings corrected during this audit

### A1 — Judge quickstart depended on an ignored binary

`tests/thesis_desk.test.ts` loads `target/deploy/thesis_desk.so`, while `target/` is excluded from Git. The earlier quickstart ran the full suite before producing this binary. Added `test:unit` and `test:program`, documented their prerequisites, and added an actionable missing-binary error. A sanitized temporary copy with no `target/`, private `.env` files or installed dependencies passed an offline locked install, all 15 unit tests, agent typechecking and the production frontend build.

### A2 — Cargo selection broke the documented program build

The initial `pnpm build:program` failed because the shell selected Homebrew Cargo, which cannot interpret Anchor's `cargo +toolchain` invocation. `scripts/build-program.sh` now prefers installed rustup shims. The program then rebuilt successfully from source in the workspace. Anchor emitted macro configuration warnings; they did not fail the build. This validates the installed local toolchain, not a full first-time toolchain installation on a new machine.

### A3 — Long research could invalidate every proposal before commitment

Research can exceed the five-minute evidence window. The agent previously reused pre-research provider data and prices when sizing and evaluating the proposal. It now refreshes CoinGecko observations and Pyth marks after research, sizes using the refreshed NAV, preserves separate research evidence, and still revalidates the committed snapshot before execution. A regression simulates 601 seconds of research and verifies fresh committed evidence. This adds a second provider collection per research cycle; account for that quota usage.

### A4 — Price-gap arithmetic was hard to inspect

Risk checks now preserve the exact CoinGecko and Pyth prices used to compute disagreement. The evidence UI displays both inputs, and committed execution inputs retain Pyth publish times. No claim is made that the memo hash authenticates those observations independently.

### A5 — Attribution and publication exclusions needed tightening

The real-data panel now uses the attribution guide's endorsed wording and provider hyperlink. `.env.*` and `*-keypair.json` patterns prevent common accidental publication paths, while `.env.example` stays publishable. These patterns are a precaution, not proof that arbitrary user files contain no secrets.

## Judging assessment

| Judging area | Assessment |
| --- | --- |
| Usefulness | Clear user problem: inspect AI portfolio evidence, risk policy and committed decisions. Still needs real user feedback and a concise live demonstration. |
| CoinGecko usage | Substantial architecture: inputs affect research and deterministic acceptance. Current coverage uses price/history for five crypto IDs; it does not implement Solana pool depth, token security, long-tail discovery or RWA data. Those are possible enhancements, not required features. |
| Execution | Strong local checks; public end-to-end behavior is the largest unresolved gap. Mocked provider responses and synthetic screens cannot substitute for a live run. |
| Solana usage | Substantial existing program integration. Clearly distinguish pre-existing program work from the new evidence layer. |
| Design/demo | Mobile and desktop lab scenarios work. The submission needs a short real-product story and publicly accessible video. |

## Release gate

Final local verification for this audit: source program build passed; all 24 regression tests passed against that rebuilt program; agent typechecking passed; production builds passed in the workspace and sanitized copy; and all seven desktop/mobile lab scenarios passed with no browser page errors or page-wide horizontal overflow. The live-data preflight stopped with the expected missing-key message, so live CoinGecko access remains unverified.

Do not label this entry fully compliant until all of the following are evidenced:

1. Configure CoinGecko and model credentials privately; run `pnpm --filter @thesis-desk/agent check:data` and inspect actual responses and policy outcomes.
2. Run the configured agent on devnet with public HTTPS memo hosting. Verify a real accepted decision through commitment, later rebalance and settlement; also demonstrate a blocked proposal without a rebalance.
3. Verify the public frontend in a clean browser and the exact public repository from a fresh checkout. Check memo CORS, provider quota and matching RPC/program configuration.
4. Publish the video, confirm team details, regional eligibility, original-work disclosure and one-track entry.
5. Submit on Earn before the deadline and record confirmation.

Steps 1–3 include product-quality validation beyond individual form fields. They are necessary evidence for confidently claiming the submitted product works; they are not additional rules invented by the organizer. No promise of a prize follows from satisfying the requirements.
