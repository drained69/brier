use anchor_lang::prelude::*;

#[error_code]
pub enum DeskError {
    #[msg("Only the admin can do this")]
    NotAdmin,
    #[msg("Only the thesis agent can do this")]
    NotAgent,
    #[msg("Market index out of range")]
    BadMarketIndex,
    #[msg("Market is not active")]
    MarketInactive,
    #[msg("Invalid thesis parameters")]
    InvalidParams,
    #[msg("String too long")]
    StringTooLong,
    #[msg("Thesis is not in the right status for this action")]
    WrongStatus,
    #[msg("Thesis has ended")]
    ThesisEnded,
    #[msg("Thesis has not ended yet")]
    ThesisNotEnded,
    #[msg("No pending decision: commit a memo before trading")]
    NoPendingDecision,
    #[msg("Memo must be committed at least one slot before execution")]
    CommitTooRecent,
    #[msg("Journal entry does not match the pending decision")]
    WrongJournalEntry,
    #[msg("Rebalance too soon after the last one")]
    RebalanceTooSoon,
    #[msg("Too many legs for this mandate")]
    TooManyLegs,
    #[msg("Duplicate market in target book")]
    DuplicateLeg,
    #[msg("Zero-size leg")]
    ZeroLeg,
    #[msg("Gross leverage exceeds mandate")]
    LeverageExceeded,
    #[msg("Single-leg leverage exceeds market cap")]
    LegLeverageExceeded,
    #[msg("Turnover exceeds mandate")]
    TurnoverExceeded,
    #[msg("Missing oracle price for a required market")]
    MissingPrice,
    #[msg("Oracle account is not a valid fully-verified Pyth price update")]
    BadOracleAccount,
    #[msg("Oracle price is stale")]
    StalePrice,
    #[msg("Settlement needs the first oracle update at or after end_ts")]
    PriceOutsideWindow,
    #[msg("Oracle price confidence too wide or price non-positive")]
    BadPrice,
    #[msg("Book is liquidated: only an empty target book is allowed")]
    BookLiquidated,
    #[msg("Prediction market already launched")]
    MarketAlreadyLaunched,
    #[msg("Prediction market account mismatch")]
    WrongPmAccount,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Feed id of a listed market is immutable")]
    FeedImmutable,
    #[msg("Final window: the book may only be reduced")]
    FreezeWindow,
    #[msg("Fallback settlement is admin-only and only after the grace period")]
    FallbackNotAllowed,
    #[msg("Desk index out of range or inactive")]
    BadDesk,
    #[msg("Stop would trigger immediately at the current price")]
    StopAlreadyHit,
    #[msg("Stop price has not been crossed")]
    StopNotHit,
    #[msg("Book has no committed stop")]
    NoStop,
    #[msg("Arena needs 2-4 distinct active desks")]
    BadArena,
    #[msg("Arena slot already filled")]
    SlotTaken,
    #[msg("Every desk must join the arena first")]
    ArenaIncomplete,
    #[msg("Every arena book must be settled first")]
    ArenaNotSettled,
    #[msg("Arena already settled")]
    ArenaSettled,
    #[msg("Group market already launched")]
    GroupAlreadyLaunched,
    #[msg("Group market not launched")]
    GroupNotLaunched,
    #[msg("Closing print is too late for permissionless recording; admin only")]
    CloseTooLate,
    #[msg("No usable closing print recorded for a required market")]
    NoClosePrint,
    #[msg("Copy size must be between $10 and $1,000,000 (paper)")]
    BadCopySize,
    #[msg("Only the copier can close a copy before the book settles")]
    NotCopyOwner,
    #[msg("Copy already closed")]
    CopyClosed,
    #[msg("Book has ended; the copy closes at the settlement price once it settles")]
    AwaitingSettlement,
}
