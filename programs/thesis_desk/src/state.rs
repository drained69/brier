use anchor_lang::prelude::*;

pub const MAX_MARKETS: usize = 24;
pub const MAX_LEGS: usize = 8;
pub const MAX_DESKS: usize = 6;
pub const MAX_ARENA_DESKS: usize = 4;
pub const TITLE_LEN: usize = 64;
pub const PROMPT_LEN: usize = 280;
pub const SYMBOL_LEN: usize = 16;
pub const NAME_LEN: usize = 16;
pub const MODEL_LEN: usize = 32;
pub const URI_LEN: usize = 128;
pub const COPIER_RECENT: usize = 8;

/// Global configuration: the AI desks, the perp market universe, and the
/// prediction-market collateral.
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Collateral for pm-AMM markets (devnet mUSDC / mainnet USDC).
    pub collateral_mint: Pubkey,
    /// Number of registered AI desks (Desk PDAs ["desk", index]).
    pub desk_count: u8,
    pub market_count: u8,
    pub markets: [PerpMarket; MAX_MARKETS],
    pub thesis_count: u64,
    pub arena_count: u64,
    /// Receives the creation fee (pays for agent research + journal rent).
    pub treasury: Pubkey,
    pub creation_fee_lamports: u64,
    pub bump: u8,
}

/// One AI desk (one model). It signs with its own key, can only commit memos
/// and trade paper books inside each mandate, and never holds funds. The
/// program keeps its public track record here. PDA: ["desk", index].
#[account]
#[derive(InitSpace)]
pub struct Desk {
    pub index: u8,
    pub key: Pubkey,
    pub name: [u8; NAME_LEN],
    /// Model identifier, e.g. "claude-opus-5-5" or "nosana/qwen3.5".
    pub model: [u8; MODEL_LEN],
    pub active: bool,
    // ---- on-chain track record (updated by `settle`) ----
    pub settled: u32,
    /// Theses whose book hit its target (market resolved YES).
    pub hits: u32,
    /// Sum of squared forecast errors in bps (each term in 0..=10_000).
    /// Brier score = brier_sum / settled / 10_000. Lower is better.
    pub brier_sum: u64,
    /// Sum of excess returns vs benchmark, bps.
    pub excess_sum_bps: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct PerpMarket {
    pub symbol: [u8; SYMBOL_LEN],
    /// Pyth price feed id (32 bytes).
    pub feed_id: [u8; 32],
    /// Max notional / NAV for a single leg on this market, in bps (10_000 = 1x).
    pub max_leverage_bps: u16,
    pub active: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace, Debug, PartialEq, Eq)]
pub struct Leg {
    pub market: u8,
    /// Signed position size in micro base units (1e-6). Negative = short.
    pub qty: i64,
    /// Entry (mark) price in micro-USD (1e-6).
    pub entry_price: i64,
}

/// The agent's committed "I'm wrong if…" condition. Once live, anyone can
/// flatten the book the moment a fresh oracle price crosses it.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, Debug, PartialEq, Eq)]
pub struct StopSpec {
    pub market: u8,
    /// Trigger price, micro-USD.
    pub price: i64,
    /// true: trigger when price >= `price`; false: when price <= `price`.
    pub above: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ThesisStatus {
    /// Created by a user, waiting for the agent to deploy the first book.
    Drafting,
    /// Book is live and marked to oracle prices.
    Live,
    /// Final NAV recorded and the prediction market (if any) resolved.
    Settled,
}

/// Mandate + question parameters shared by solo theses and arenas.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, Debug)]
pub struct ThesisParams {
    pub end_ts: i64,
    /// Market index, or BENCH_CASH for absolute return.
    pub benchmark_market: u8,
    /// Book must beat the benchmark by at least this many bps for YES.
    pub target_excess_bps: i32,
    /// Max gross notional / NAV, bps.
    pub max_leverage_bps: u16,
    pub max_legs: u8,
    /// Max traded notional / NAV per rebalance after the first deploy, bps.
    pub max_turnover_bps: u16,
    pub min_rebalance_interval: i64,
}

#[account]
#[derive(InitSpace)]
pub struct Thesis {
    pub creator: Pubkey,
    /// Index of the desk (AI model) running this book.
    pub desk: u8,
    /// Arena this book competes in (default = solo thesis).
    pub arena: Pubkey,
    pub id: u64,
    pub title: [u8; TITLE_LEN],
    pub prompt: [u8; PROMPT_LEN],
    pub created_ts: i64,
    pub start_ts: i64,
    /// From here to end_ts the book may only shrink (no new risk near the deadline).
    pub freeze_ts: i64,
    pub params: ThesisParams,
    pub benchmark_start_price: i64,

    // ---- book (paper perps, micro-USD) ----
    pub initial_nav: i64,
    pub cash: i64,
    pub fees_paid: i64,
    pub leg_count: u8,
    pub legs: [Leg; MAX_LEGS],
    pub last_rebalance_ts: i64,
    pub rebalance_count: u32,
    pub stop: Option<StopSpec>,
    pub stops_triggered: u16,

    // ---- decision journal ----
    pub journal_count: u32,
    pub pending_entry: Option<u32>,
    /// Desk's stated probability (bps) at deploy that the book hits its target.
    pub confidence_bps: u16,

    // ---- prediction market ----
    pub pm_market: Pubkey,
    pub pm_market_id: u64,

    // ---- settlement ----
    pub status: ThesisStatus,
    pub final_nav: i64,
    pub final_benchmark_price: i64,
    pub excess_bps: i64,
    /// 0 = unresolved, 1 = YES (beat benchmark by target), 2 = NO.
    pub outcome: u8,

    pub bump: u8,
    pub mkt_auth_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum DecisionKind {
    Deploy,
    Rebalance,
    Hold,
    Close,
}

/// One agent decision. The memo hash, stated confidence and stop are written
/// on-chain at least one slot before the trade they justify can execute.
#[account]
#[derive(InitSpace)]
pub struct JournalEntry {
    pub thesis: Pubkey,
    pub index: u32,
    pub kind: DecisionKind,
    /// sha256 of the full memo JSON served at `uri`.
    pub memo_hash: [u8; 32],
    pub uri: [u8; URI_LEN],
    pub confidence_bps: u16,
    pub stop: Option<StopSpec>,
    pub committed_ts: i64,
    pub committed_slot: u64,
    pub executed: bool,
    pub superseded: bool,
    pub executed_ts: i64,
    pub nav_after: i64,
    pub bump: u8,
}

/// Model Arena: the same thesis, run by 2-4 AI desks as separate on-chain
/// books, with a pm-AMM multi-outcome market on which desk wins.
#[account]
#[derive(InitSpace)]
pub struct Arena {
    pub id: u64,
    pub creator: Pubkey,
    pub title: [u8; TITLE_LEN],
    pub prompt: [u8; PROMPT_LEN],
    pub created_ts: i64,
    pub params: ThesisParams,
    pub desk_count: u8,
    pub desks: [u8; MAX_ARENA_DESKS],
    pub theses: [Pubkey; MAX_ARENA_DESKS],
    pub joined: u8,
    // ---- pm-AMM group market ----
    pub group_market: Pubkey,
    pub group_id: u64,
    pub leg_markets: [Pubkey; MAX_ARENA_DESKS],
    pub legs_attached: u8,
    // ---- result ----
    pub settled: bool,
    /// Winning slot (0..desk_count), u8::MAX if unresolved.
    pub winner: u8,
    pub bump: u8,
    pub auth_bump: u8,
}

pub fn fixed_bytes<const N: usize>(s: &str) -> [u8; N] {
    let mut out = [0u8; N];
    let b = s.as_bytes();
    let n = b.len().min(N);
    out[..n].copy_from_slice(&b[..n]);
    out
}

pub fn trim_str(b: &[u8]) -> &str {
    let end = b.iter().position(|&c| c == 0).unwrap_or(b.len());
    core::str::from_utf8(&b[..end]).unwrap_or("")
}

/// Closing prints for one thesis, recorded per market after its deadline by
/// `record_close`. Each slot keeps the earliest print at or after `end_ts`, so
/// settlement no longer depends on catching an oracle account in one window.
/// PDA: ["close", thesis].
#[account]
#[derive(InitSpace)]
pub struct ClosePrices {
    pub thesis: Pubkey,
    /// Price per market index, micro-USD (0 = not recorded).
    pub price: [i64; MAX_MARKETS],
    /// publish_time of the recorded print (0 = not recorded).
    pub publish_time: [i64; MAX_MARKETS],
    /// true when the print is provably the first one at/after end_ts
    /// (prev_publish_time < end_ts); exact prints are final.
    pub exact: [bool; MAX_MARKETS],
    pub bump: u8,
}

/// Copy trading: per-book index of everyone copying it. PDA: ["copybook", thesis].
#[account]
#[derive(InitSpace)]
pub struct CopyBook {
    pub thesis: Pubkey,
    /// Copies ever opened; the next copy is ["copy", thesis, count as u32 LE].
    pub count: u32,
    /// Copies still open.
    pub open: u32,
    /// Paper USD (micro) currently following this book, at entry size.
    pub open_size: u64,
    /// Sum of realized copier PnL, micro-USD.
    pub closed_pnl: i64,
    pub bump: u8,
}

/// One copy of a desk's book. It holds no trades of its own: its value is
/// `net * book NAV now / book NAV at entry`, so every later desk rebalance,
/// fee, stop and settlement flows through exactly. Paper USD, like the book.
/// PDA: ["copy", thesis, index u32 LE].
#[account]
#[derive(InitSpace)]
pub struct CopyPosition {
    pub owner: Pubkey,
    pub thesis: Pubkey,
    pub index: u32,
    /// Paper USD the copier put in, micro-USD.
    pub size: u64,
    /// `size` after the taker fee to open a slice of every leg.
    pub net: i64,
    /// Book NAV marked to fresh oracle prices when the copy opened.
    pub entry_nav: i64,
    pub entry_ts: i64,
    /// Book's rebalance_count at entry (desk trades the copy has followed = now - this).
    pub entry_rebalance: u32,
    pub closed: bool,
    /// Paper USD paid out when closed (after the exit fee; 0 while open).
    pub exit_value: i64,
    pub exit_ts: i64,
    pub bump: u8,
}

/// A copier's public track record. PDA: ["copier", owner].
#[account]
#[derive(InitSpace)]
pub struct Copier {
    pub owner: Pubkey,
    pub copies: u32,
    pub closed: u32,
    /// Closed copies that made money.
    pub wins: u32,
    /// Sum of realized PnL over closed copies, micro-USD.
    pub pnl_sum: i64,
    /// The latest copies (ring buffer, newest at (copies - 1) % COPIER_RECENT).
    pub recent: [Pubkey; COPIER_RECENT],
    pub bump: u8,
}
