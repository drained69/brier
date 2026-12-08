/**
 * Code shown on screen, by file + line ranges. scripts/prepare.ts copies these
 * lines verbatim from the repo into src/generated/snippets.json, so the video
 * cannot drift from the code. The only edits allowed are "…" trims:
 *  - trimAfter: cut a line right after a substring and append " …"
 *  - elide: replace the text between two substrings with "…"
 * Gaps between ranges render as a hairline; the line numbers show the jump.
 * `marks` are tokens that callouts point at; prepare fails if any is missing.
 */
export type Range = [number, number] | { find: string; before?: number; after?: number };
export type SnippetSpec = {
  file: string;
  /** Line ranges, or content anchors (for files that other work is still editing). */
  ranges: Range[];
  /** Keyed by a substring that identifies the line. */
  trimAfter?: Record<string, string>;
  elide?: Record<string, [string, string]>;
  marks?: string[];
};

const LIB = "programs/thesis_desk/src/lib.rs";
const STATE = "programs/thesis_desk/src/state.rs";
const PM = "programs/thesis_desk/src/pm_amm.rs";

export const SNIPPETS = {
  thesisParams: {
    file: STATE, ranges: [[100, 101], [103, 112]],
    marks: ["max_leverage_bps", "max_legs", "max_turnover_bps", "min_rebalance_interval", "end_ts", "target_excess_bps"],
  },
  mandateChecks: {
    file: LIB,
    ranges: [
      { find: "DeskError::RebalanceTooSoon" }, { find: "DeskError::TooManyLegs" },
      { find: "r.gross_after * math::BPS <= nav_after", before: 1, after: 2 },
      { find: "DeskError::LegLeverageExceeded" },
      { find: "r.traded_notional * math::BPS", before: 1, after: 2 },
    ],
    marks: ["RebalanceTooSoon", "TooManyLegs", "LeverageExceeded", "LegLeverageExceeded", "TurnoverExceeded"],
  },
  leverageTest: {
    file: "tests/thesis_desk.test.ts", ranges: [{ find: "]), /LeverageExceeded/);" }],
    elide: { "]), /LeverageExceeded/);": ["rebalance(", ")], [claude]"] },
    marks: ["/LeverageExceeded/"],
  },
  commitSig: {
    file: LIB, ranges: [{ find: "pub fn commit_decision(", after: 7 }, { find: "e.confidence_bps = confidence_bps;", after: 3 }],
    marks: ["memo_hash", "confidence_bps", "stop", "committed_slot = clock.slot"],
  },
  commitCheck: {
    file: LIB, ranges: [{ find: "DeskError::CommitTooRecent", before: 2 }],
    marks: ["clock.slot > e.committed_slot", "CommitTooRecent", "NoPendingDecision"],
  },
  journalVerify: {
    file: "app/components/Journal.tsx", ranges: [{ find: "const verified = toHex(createHash(text))" }],
    marks: ["toHex(createHash(text)) === toHex(e.memoHash)"],
  },
  triggerStopAccounts: {
    file: LIB, ranges: [{ find: "pub struct TriggerStop<", before: 1, after: 5 }],
    marks: ["pub struct TriggerStop"],
  },
  triggerStop: {
    file: LIB,
    ranges: [{ find: "pub fn trigger_stop<" }, { find: "let s = t.stop.ok_or(DeskError::NoStop)" }, { find: "let trigger_price = fresh(s.market)", after: 1 }, { find: "math::rebalance(t.cash, &old, &old_prices, &[])" }, { find: "write_legs(t, &[]);", after: 1 }],
    marks: ["stop_crossed(&s, trigger_price)", "StopNotHit", "&[]", "write_legs(t, &[])"],
  },
  settleWindow: {
    file: LIB, ranges: [{ find: "let at_end = |m: u8|", after: 5 }],
    trimAfter: { "PriceOutsideWindow": "p.prev_publish_time < end_ts," },
    marks: ["p.publish_time >= end_ts", "p.prev_publish_time < end_ts"],
  },
  recordClose: {
    file: LIB,
    ranges: [{ find: "pub fn record_close<" }, { find: "require!(is_admin || p.publish_time <= end_ts + CLOSE_LATE_WINDOW", before: 4, after: 1 }, { find: "if c.publish_time[i] == 0 || p.publish_time < c.publish_time[i] || exact", after: 1 }],
    marks: ["CLOSE_LATE_WINDOW", "CloseTooLate", "p.prev_publish_time < end_ts", "p.publish_time < c.publish_time[i]"],
  },
  settleScore: {
    file: LIB, ranges: [{ find: "d.settled = d.settled.saturating_add(1);", before: 1, after: 6 }],
    marks: ["d.hits", "d.brier_sum", "err * err / 10_000"],
  },
  settleCpi: {
    file: LIB, ranges: [{ find: "pm_amm::resolve_market(", before: 1, after: 6 }],
    marks: ['b"mkt_auth"', "pm_amm::resolve_market", "yes,"],
  },
  pdaSeeds: {
    file: LIB, ranges: [{ find: "t.mkt_auth_bump = Pubkey::find_program_address" }, { find: "a.auth_bump = Pubkey::find_program_address" }],
    trimAfter: { "t.mkt_auth_bump = Pubkey": 'b"mkt_auth", key.as_ref()]', "a.auth_bump = Pubkey": 'b"arena_auth", arena_key.as_ref()]' },
    marks: ['b"mkt_auth"', 'b"arena_auth"'],
  },
  discriminators: {
    file: PM, ranges: [[18, 19], [168, 171]],
    marks: ["IX_INITIALIZE_MARKET", "IX_RESOLVE_MARKET", "IX_INITIALIZE_GROUP", "IX_ATTACH_LEG", "IX_RESOLVE_GROUP", "IX_CANCEL_GROUP"],
  },
  resolveCpi: {
    file: PM, ranges: [[113, 121]],
    marks: ["IX_RESOLVE_MARKET", "Side::Yes = 0", "PM_AMM_ID"],
  },
  claimFees: {
    file: LIB, ranges: [{ find: "pm-AMM pays 50% of swap fees", after: 2 }, { find: "let amount = pm_amm::token_amount(&ctx.accounts.fee_ata" }, { find: "pm_amm::token_transfer(", before: 1, after: 6 }],
    marks: ["claim_creator_fees", "pm_amm::token_transfer", "50% of swap fees"],
  },
  arenaSettle: {
    file: LIB, ranges: [{ find: "if a.legs_attached == a.desk_count {", after: 4 }],
    elide: { "pm_amm::resolve_group(": ["resolve_group(", "winner"], "pm_amm::cancel_group(": ["cancel_group(", "&[seeds]"] },
    marks: ["pm_amm::resolve_group", "pm_amm::cancel_group", "winner"],
  },
  brainFallback: {
    file: "agent/src/brain.ts",
    ranges: [{ find: "for (const model of [this.model" }, { find: "r.status === 404", after: 4 }, { find: "const decision = DecisionSchema.parse" }],
    trimAfter: { "r.status === 404": "break;" },
    marks: ["this.fallbacks", "/quota/i", "DecisionSchema.parse"],
  },
  deskCommit: {
    file: "agent/src/desk.ts",
    ranges: [{ find: 'if (risk.outcome === "blocked") {', after: 3 }, { find: ".commitDecision(", before: 1 }, { find: 'getSlot("confirmed")' }],
    trimAfter: { 'getSlot("confirmed")': "entry.committedSlot.toNumber())" },
    elide: { 'getSlot("confirmed")': ["(await ", "getSlot("] },
    marks: ['risk.outcome === "blocked"', ".commitDecision(", "committedSlot"],
  },
  evidenceGate: {
    file: "packages/client/src/evidence.ts",
    ranges: [{ find: "const e = input.evidence.find", after: 1 }, { find: "check.divergencePct = Math.abs", after: 1 }],
    trimAfter: { 'e.status !== "available"': 'fail(e?.reason ?? "CoinGecko evidence unavailable");' },
    elide: { "policy.maxDivergencePct) fail(": ["fail(", ");"] },
    marks: ["CoinGecko evidence unavailable", "maxDivergencePct"],
  },
  litesvmLoad: {
    file: "tests/thesis_desk.test.ts", ranges: [{ find: 'svm.addProgramFromFile(PM_AMM_ID', after: 1 }],
    marks: ["tests/fixtures/pm_amm.so", "tests/fixtures/mpl_token_metadata.so"],
  },
} satisfies Record<string, SnippetSpec>;

export type SnippetId = keyof typeof SNIPPETS;

/**
 * Identifiers that appear on screen outside code panels (diagram labels, pills,
 * cards). prepare.ts greps the repo for each one and fails on a mismatch.
 */
export const IDENTIFIERS: { id: string; where: string }[] = [
  ...["init_config", "create_thesis", "commit_decision", "rebalance", "trigger_stop", "launch_market", "settle",
    "claim_creator_fees", "claim_arena_fees", "create_arena", "join_arena", "launch_arena_group", "add_arena_leg",
    "settle_arena", "record_close"].map((id) => ({ id: `pub fn ${id}`, where: LIB })),
  ...["CommitTooRecent", "LeverageExceeded", "StopNotHit", "StopAlreadyHit", "PriceOutsideWindow", "FreezeWindow",
    "FeedImmutable", "TurnoverExceeded", "TooManyLegs", "CloseTooLate", "NoClosePrint"].map((id) => ({ id, where: "programs/thesis_desk/src/errors.rs" })),
  ...["settled", "hits", "brier_sum", "excess_sum_bps"].map((id) => ({ id: `pub ${id}:`, where: STATE })),
  { id: 'b"mkt_auth"', where: LIB },
  { id: 'b"arena_auth"', where: LIB },
  { id: "MAX_PRICE_AGE: i64 = 30", where: LIB },
  { id: "MAX_LEVERAGE_BPS: u16 = 50_000", where: LIB },
  { id: "INITIAL_NAV: i64 = 10_000_000_000", where: LIB },
  { id: "SETTLE_GRACE: i64 = 7 * 86_400", where: LIB },
  { id: "(params.end_ts - now) / 10).clamp(600, 86_400)", where: LIB },
  { id: "PRICE_UPDATE_V2_DISC", where: "programs/thesis_desk/src/pyth.rs" },
  { id: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y", where: PM },
  { id: "AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC", where: LIB },
  { id: "✓ hash matches", where: "app/components/Journal.tsx" },
  { id: "anyone can flatten this book", where: "app/app/t/[id]/page.tsx" },
  { id: "Back YES · 10", where: "app/app/api/actions/bet/[id]/route.ts" },
  { id: "Fade NO · 10", where: "app/app/api/actions/bet/[id]/route.ts" },
  { id: "CoinGecko/Pyth price disagreement exceeds policy", where: "packages/client/src/evidence.ts" },
  { id: "class OpenAICompatBrain", where: "agent/src/brain.ts" },
  { id: "class ClaudeBrain", where: "agent/src/brain.ts" },
  { id: "GEMINI_BASE_URL", where: "agent/src/brain.ts" },
  { id: "private async underwrite", where: "agent/src/desk.ts" },
  { id: "private async maybeTriggerStop", where: "agent/src/desk.ts" },
  { id: "export class CoinGeckoEvidence", where: "agent/src/coingecko.ts" },
  { id: "\"litesvm\": \"0.8.0\"", where: "package.json" },
  { id: "\"@anchor-lang/core\": \"1.2.2\"", where: "package.json" },
];
