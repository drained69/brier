//! Brier
//!
//! A user states a market thesis. One or more AI desks (different models)
//! turn it into leveraged long/short perp books that live entirely on-chain,
//! marked to Wormhole-verified Pyth prices.
//!
//! - Every decision's memo hash, stated confidence and stop are committed
//!   on-chain at least one slot before the trade they justify.
//! - A committed stop ("I'm wrong if…") can be executed by anyone the moment an
//!   oracle price crosses it.
//! - Each book can launch a Predict pm-AMM binary market ("does it beat SPY by
//!   +3%?"); an Arena of 2-4 desks launches a pm-AMM group market ("which model
//!   wins?"). Market authorities are PDAs of this program, so resolution is
//!   computed from oracle prices with no human resolver.
//! - Settlement updates each desk's public track record (hit rate, Brier score).

use anchor_lang::prelude::*;
use anchor_lang::solana_program::system_instruction;

pub mod errors;
pub mod math;
pub mod pm_amm;
pub mod pyth;
pub mod state;

use errors::DeskError;
use state::*;

declare_id!("AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC");

pub const INITIAL_NAV: i64 = 10_000_000_000; // $10,000 paper capital, micro-USD
pub const MAX_LEVERAGE_BPS: u16 = 50_000; // 5x gross cap for any mandate
pub const MIN_DURATION: i64 = 3_600;
pub const MAX_DURATION: i64 = 365 * 86_400;
/// Max age of a trade price. Short, so nobody can pick a favourable print.
pub const MAX_PRICE_AGE: i64 = 30;
/// After this long past end_ts with no settlement, the admin may settle with
/// missing feeds marked at entry (keeps funds from being stuck forever).
pub const SETTLE_GRACE: i64 = 7 * 86_400;
/// `record_close` is permissionless for prints up to this long after end_ts;
/// later prints need the admin (e.g. after a keeper outage).
pub const CLOSE_LATE_WINDOW: i64 = 15 * 60;
pub const MARKET_INITIAL_PRICE_BPS: u16 = 5_000;
/// Benchmark index meaning "cash" (book must return target_excess_bps absolute).
pub const BENCH_CASH: u8 = u8::MAX;
/// Lamports moved to an authority PDA to pay pm-AMM account rent.
pub const MARKET_CREATE_LAMPORTS: u64 = 60_000_000;
pub const NO_WINNER: u8 = u8::MAX;
/// Copy size bounds, paper micro-USD ($10 .. $1,000,000).
pub const MIN_COPY: u64 = 10_000_000;
pub const MAX_COPY: u64 = 1_000_000_000_000;

#[program]
pub mod thesis_desk {
    use super::*;

    // ================================================================ admin

    pub fn init_config(ctx: Context<InitConfig>, treasury: Pubkey, creation_fee_lamports: u64) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.admin = ctx.accounts.admin.key();
        c.collateral_mint = ctx.accounts.collateral_mint.key();
        c.desk_count = 0;
        c.market_count = 0;
        c.markets = [PerpMarket::default(); MAX_MARKETS];
        c.thesis_count = 0;
        c.arena_count = 0;
        c.treasury = treasury;
        c.creation_fee_lamports = creation_fee_lamports;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// Register the next AI desk (index = desk_count).
    pub fn add_desk(ctx: Context<AddDesk>, key: Pubkey, name: String, model: String) -> Result<()> {
        require!(name.len() <= NAME_LEN && model.len() <= MODEL_LEN, DeskError::StringTooLong);
        let c = &mut ctx.accounts.config;
        require!((c.desk_count as usize) < MAX_DESKS, DeskError::BadDesk);
        let d = &mut ctx.accounts.desk;
        d.index = c.desk_count;
        d.key = key;
        d.name = fixed_bytes(&name);
        d.model = fixed_bytes(&model);
        d.active = true;
        d.settled = 0;
        d.hits = 0;
        d.brier_sum = 0;
        d.excess_sum_bps = 0;
        d.bump = ctx.bumps.desk;
        c.desk_count += 1;
        Ok(())
    }

    /// Rotate a desk's key (takes effect for every book it runs; the track
    /// record stays with the desk) or pause it.
    pub fn update_desk(ctx: Context<UpdateDesk>, key: Pubkey, active: bool) -> Result<()> {
        let d = &mut ctx.accounts.desk;
        d.key = key;
        d.active = active;
        Ok(())
    }

    pub fn set_admin(ctx: Context<AdminOnly>, admin: Pubkey) -> Result<()> {
        ctx.accounts.config.admin = admin;
        Ok(())
    }

    pub fn set_fees(ctx: Context<AdminOnly>, treasury: Pubkey, creation_fee_lamports: u64) -> Result<()> {
        require!(creation_fee_lamports <= 10_000_000_000, DeskError::InvalidParams);
        let c = &mut ctx.accounts.config;
        c.treasury = treasury;
        c.creation_fee_lamports = creation_fee_lamports;
        Ok(())
    }

    /// Add (index == market_count) or edit a perp market.
    pub fn upsert_market(
        ctx: Context<AdminOnly>,
        index: u8,
        symbol: String,
        feed_id: [u8; 32],
        max_leverage_bps: u16,
        active: bool,
    ) -> Result<()> {
        let c = &mut ctx.accounts.config;
        let i = index as usize;
        require!(i < MAX_MARKETS && index <= c.market_count, DeskError::BadMarketIndex);
        require!(symbol.len() <= SYMBOL_LEN, DeskError::StringTooLong);
        require!(max_leverage_bps > 0 && max_leverage_bps <= MAX_LEVERAGE_BPS, DeskError::InvalidParams);
        // Open legs and benchmarks reference markets by index; re-pointing an
        // index at another feed would silently re-price them.
        if index < c.market_count {
            require!(c.markets[i].feed_id == feed_id, DeskError::FeedImmutable);
        }
        c.markets[i] = PerpMarket { symbol: fixed_bytes(&symbol), feed_id, max_leverage_bps, active };
        if index == c.market_count {
            c.market_count += 1;
        }
        Ok(())
    }

    // ================================================================ theses

    pub fn create_thesis(ctx: Context<CreateThesis>, title: String, prompt: String, params: ThesisParams, desk_index: u8) -> Result<()> {
        let desk = desk_index;
        let now = Clock::get()?.unix_timestamp;
        let cfg = &mut ctx.accounts.config;
        validate_text(&title, &prompt)?;
        validate_params(cfg, &params, now)?;
        require!(ctx.accounts.desk.active && ctx.accounts.desk.index == desk, DeskError::BadDesk);
        charge_fee(
            &ctx.accounts.creator.to_account_info(),
            &ctx.accounts.treasury.to_account_info(),
            &ctx.accounts.system_program.to_account_info(),
            cfg.creation_fee_lamports,
        )?;
        let id = cfg.thesis_count;
        let key = ctx.accounts.thesis.key();
        init_thesis(
            &mut ctx.accounts.thesis,
            key,
            ctx.accounts.creator.key(),
            desk,
            Pubkey::default(),
            id,
            &title,
            &prompt,
            params,
            now,
            ctx.bumps.thesis,
        );
        cfg.thesis_count += 1;
        emit!(ThesisCreated { thesis: key, creator: ctx.accounts.creator.key(), id, desk, arena: Pubkey::default() });
        Ok(())
    }

    /// Agent writes the hash of its memo, its probability that the book hits
    /// the target, and its stop, before acting. A newer commit supersedes an
    /// unexecuted older one (both stay on-chain, visible).
    pub fn commit_decision(
        ctx: Context<CommitDecision>,
        kind: DecisionKind,
        memo_hash: [u8; 32],
        uri: String,
        confidence_bps: u16,
        stop: Option<StopSpec>,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let cfg = &ctx.accounts.config;
        let t = &mut ctx.accounts.thesis;
        require_keys_eq!(ctx.accounts.desk.key, ctx.accounts.agent.key(), DeskError::NotAgent);
        require!(ctx.accounts.desk.active, DeskError::BadDesk); // a paused desk can't trade
        require!(t.status != ThesisStatus::Settled, DeskError::WrongStatus);
        require!(clock.unix_timestamp < t.params.end_ts, DeskError::ThesisEnded);
        require!(uri.len() <= URI_LEN, DeskError::StringTooLong);
        require!(confidence_bps <= 10_000, DeskError::InvalidParams);
        if let Some(s) = stop {
            require!(s.market < cfg.market_count && s.price > 0, DeskError::InvalidParams);
        }

        if let Some(prev) = t.pending_entry {
            let p = ctx.accounts.previous_entry.as_mut().ok_or(DeskError::WrongJournalEntry)?;
            require!(p.index == prev, DeskError::WrongJournalEntry);
            p.superseded = true;
        }

        let e = &mut ctx.accounts.entry;
        e.thesis = t.key();
        e.index = t.journal_count;
        e.kind = kind;
        e.memo_hash = memo_hash;
        e.uri = fixed_bytes(&uri);
        e.confidence_bps = confidence_bps;
        e.stop = stop;
        e.committed_ts = clock.unix_timestamp;
        e.committed_slot = clock.slot;
        e.executed = false;
        e.superseded = false;
        e.executed_ts = 0;
        e.nav_after = 0;
        e.bump = ctx.bumps.entry;

        // Hold decisions are journal-only: nothing to execute.
        t.pending_entry = if kind == DecisionKind::Hold { None } else { Some(t.journal_count) };
        t.journal_count += 1;

        emit!(DecisionCommitted { thesis: t.key(), index: e.index, memo_hash, confidence_bps });
        Ok(())
    }

    /// Replace the book with `targets`, inside the mandate, at oracle marks,
    /// and arm the committed stop. remaining_accounts: Pyth PriceUpdateV2 for
    /// every market in the current book, the targets, the stop and (first
    /// deploy) the benchmark, in any order.
    pub fn rebalance<'info>(ctx: Context<'info, Rebalance<'info>>, targets: Vec<LegTarget>) -> Result<()> {
        let clock = Clock::get()?;
        let now = clock.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &mut ctx.accounts.thesis;
        let e = &mut ctx.accounts.entry;
        require_keys_eq!(ctx.accounts.desk.key, ctx.accounts.agent.key(), DeskError::NotAgent);
        require!(ctx.accounts.desk.active, DeskError::BadDesk); // a paused desk can't trade

        require!(t.status != ThesisStatus::Settled, DeskError::WrongStatus);
        require!(now < t.params.end_ts, DeskError::ThesisEnded);
        let pending = t.pending_entry.ok_or(DeskError::NoPendingDecision)?;
        require!(e.index == pending, DeskError::WrongJournalEntry);
        require!(clock.slot > e.committed_slot, DeskError::CommitTooRecent);
        let first = t.status == ThesisStatus::Drafting;
        let frozen = now >= t.freeze_ts;
        require!(!(first && frozen), DeskError::FreezeWindow);
        if !first {
            require!(now >= t.last_rebalance_ts + t.params.min_rebalance_interval, DeskError::RebalanceTooSoon);
        }

        // ---- validate targets ----
        require!(targets.len() <= t.params.max_legs as usize, DeskError::TooManyLegs);
        for (i, tg) in targets.iter().enumerate() {
            require!(tg.market < cfg.market_count, DeskError::BadMarketIndex);
            require!(cfg.markets[tg.market as usize].active, DeskError::MarketInactive);
            require!(tg.qty != 0, DeskError::ZeroLeg);
            require!(!targets[..i].iter().any(|o| o.market == tg.market), DeskError::DuplicateLeg);
        }
        // Final window: every target leg must shrink an existing leg, same side.
        if frozen {
            for tg in &targets {
                let old = t.legs[..t.leg_count as usize]
                    .iter()
                    .find(|l| l.market == tg.market)
                    .ok_or(DeskError::FreezeWindow)?;
                require!(
                    old.qty.signum() == tg.qty.signum() && tg.qty.unsigned_abs() <= old.qty.unsigned_abs(),
                    DeskError::FreezeWindow
                );
            }
        }

        // ---- prices ----
        let prices = pyth::load_prices(ctx.remaining_accounts)?;
        let fresh = |m: u8| fresh_price(&prices, cfg, m, now);
        let old: Vec<Leg> = t.legs[..t.leg_count as usize].to_vec();
        let old_prices = old.iter().map(|l| fresh(l.market)).collect::<Result<Vec<_>>>()?;
        let tgt = targets.iter().map(|tg| Ok((tg.market, tg.qty, fresh(tg.market)?))).collect::<Result<Vec<_>>>()?;

        let r = math::rebalance(t.cash, &old, &old_prices, &tgt);

        // ---- mandate ----
        if r.nav_before <= 0 {
            require!(targets.is_empty(), DeskError::BookLiquidated);
        }
        let nav_after = r.cash_after.max(0);
        require!(
            r.gross_after * math::BPS <= nav_after * t.params.max_leverage_bps as i128,
            DeskError::LeverageExceeded
        );
        for (m, q, p) in &tgt {
            let cap = cfg.markets[*m as usize].max_leverage_bps as i128;
            require!(math::notional(*q, *p) * math::BPS <= nav_after * cap, DeskError::LegLeverageExceeded);
        }
        // A liquidated book may always be flattened.
        if !first && r.nav_before > 0 {
            require!(
                r.traded_notional * math::BPS <= r.nav_before * t.params.max_turnover_bps as i128,
                DeskError::TurnoverExceeded
            );
        }

        // ---- stop: must not already be crossed (an armed stop means something) ----
        let stop = if targets.is_empty() { None } else { e.stop };
        if let Some(s) = stop {
            let p = fresh(s.market)?;
            require!(!stop_crossed(&s, p), DeskError::StopAlreadyHit);
        }

        // ---- write book ----
        if first {
            t.status = ThesisStatus::Live;
            t.start_ts = now;
            t.confidence_bps = e.confidence_bps;
            t.benchmark_start_price =
                if t.params.benchmark_market == BENCH_CASH { 0 } else { fresh(t.params.benchmark_market)? };
        }
        t.cash = i64::try_from(nav_after).map_err(|_| DeskError::MathOverflow)?;
        t.fees_paid = t.fees_paid.saturating_add(math::sat_i64(r.fee));
        write_legs(t, &r.legs_after);
        t.stop = stop;
        t.last_rebalance_ts = now;
        t.rebalance_count += 1;
        t.pending_entry = None;

        e.executed = true;
        e.executed_ts = now;
        e.nav_after = t.cash;

        emit!(Rebalanced {
            thesis: t.key(),
            entry: e.index,
            nav: t.cash,
            gross: math::sat_i64(r.gross_after),
            fee: math::sat_i64(r.fee),
        });
        Ok(())
    }

    /// Permissionless. When a fresh oracle price crosses the book's committed
    /// stop, flatten the whole book at oracle marks. The agent can't ignore
    /// its own invalidation condition. remaining_accounts: prices for every
    /// leg and the stop market.
    pub fn trigger_stop<'info>(ctx: Context<'info, TriggerStop<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &mut ctx.accounts.thesis;
        require!(t.status == ThesisStatus::Live, DeskError::WrongStatus);
        require!(now < t.params.end_ts, DeskError::ThesisEnded);
        let s = t.stop.ok_or(DeskError::NoStop)?;

        let prices = pyth::load_prices(ctx.remaining_accounts)?;
        let fresh = |m: u8| fresh_price(&prices, cfg, m, now);
        let trigger_price = fresh(s.market)?;
        require!(stop_crossed(&s, trigger_price), DeskError::StopNotHit);

        let old: Vec<Leg> = t.legs[..t.leg_count as usize].to_vec();
        let old_prices = old.iter().map(|l| fresh(l.market)).collect::<Result<Vec<_>>>()?;
        let r = math::rebalance(t.cash, &old, &old_prices, &[]);
        t.cash = math::sat_i64(r.cash_after.max(0));
        t.fees_paid = t.fees_paid.saturating_add(math::sat_i64(r.fee));
        write_legs(t, &[]);
        t.stop = None;
        t.stops_triggered += 1;
        t.last_rebalance_ts = now;

        emit!(StopTriggered { thesis: t.key(), market: s.market, price: trigger_price, nav: t.cash });
        Ok(())
    }

    // ========================================================== copy trading

    /// Copy a live desk book with `size` paper USD. The copy is marked to the
    /// same fresh oracle prices as the book, pays the same taker fee to open a
    /// slice of every leg, and from then on follows the book exactly: its value
    /// is `net * NAV now / NAV at entry`. remaining_accounts: a fresh price for
    /// every leg of the book.
    pub fn copy_book<'info>(ctx: Context<'info, CopyBookCtx<'info>>, size: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &ctx.accounts.thesis;
        require!((MIN_COPY..=MAX_COPY).contains(&size), DeskError::BadCopySize);
        require!(t.status == ThesisStatus::Live, DeskError::WrongStatus);
        require!(now < t.params.end_ts, DeskError::ThesisEnded);

        let prices = pyth::load_prices(ctx.remaining_accounts)?;
        let legs: Vec<Leg> = t.legs[..t.leg_count as usize].to_vec();
        let lp = legs.iter().map(|l| fresh_price(&prices, cfg, l.market, now)).collect::<Result<Vec<_>>>()?;
        let nav = math::nav(t.cash, &legs, &lp);
        require!(nav > 0, DeskError::BookLiquidated);
        let fee = math::copy_fee(size as i128, math::gross(&legs, &lp), nav);
        let net = size as i128 - fee;

        let tkey = t.key();
        let owner = ctx.accounts.owner.key();
        let book = &mut ctx.accounts.copybook;
        if book.thesis == Pubkey::default() {
            book.thesis = tkey;
            book.bump = ctx.bumps.copybook;
        }
        let index = book.count;
        book.count = book.count.checked_add(1).ok_or(DeskError::MathOverflow)?;
        book.open = book.open.saturating_add(1);
        book.open_size = book.open_size.saturating_add(size);

        let pos = &mut ctx.accounts.position;
        pos.owner = owner;
        pos.thesis = tkey;
        pos.index = index;
        pos.size = size;
        pos.net = math::sat_i64(net);
        pos.entry_nav = math::sat_i64(nav);
        pos.entry_ts = now;
        pos.entry_rebalance = t.rebalance_count;
        pos.closed = false;
        pos.exit_value = 0;
        pos.exit_ts = 0;
        pos.bump = ctx.bumps.position;

        let c = &mut ctx.accounts.copier;
        if c.owner == Pubkey::default() {
            c.owner = owner;
            c.bump = ctx.bumps.copier;
        }
        let slot = c.copies as usize % COPIER_RECENT;
        c.recent[slot] = pos.key();
        c.copies = c.copies.saturating_add(1);

        emit!(Copied { thesis: tkey, position: pos.key(), owner, size, net: pos.net, entry_nav: pos.entry_nav });
        Ok(())
    }

    /// Close a copy. While the book is live only the copier may close, at fresh
    /// oracle marks (remaining_accounts: a price for every leg) minus the exit
    /// fee. Once the book has settled anyone may close it, at the settled NAV
    /// (which already paid the closing fee), so copier records can be finalized
    /// by a keeper. Between end_ts and settlement it can't close: the result is
    /// the settlement print, not whatever a closer picks.
    pub fn close_copy<'info>(ctx: Context<'info, CloseCopy<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &ctx.accounts.thesis;
        let pos = &mut ctx.accounts.position;
        require!(!pos.closed, DeskError::CopyClosed);

        let value = if t.status == ThesisStatus::Settled {
            math::copy_value(pos.net as i128, pos.entry_nav as i128, t.final_nav as i128)
        } else {
            require_keys_eq!(ctx.accounts.signer.key(), pos.owner, DeskError::NotCopyOwner);
            require!(now < t.params.end_ts, DeskError::AwaitingSettlement);
            let prices = pyth::load_prices(ctx.remaining_accounts)?;
            let legs: Vec<Leg> = t.legs[..t.leg_count as usize].to_vec();
            let lp = legs.iter().map(|l| fresh_price(&prices, cfg, l.market, now)).collect::<Result<Vec<_>>>()?;
            let nav = math::nav(t.cash, &legs, &lp);
            let v = math::copy_value(pos.net as i128, pos.entry_nav as i128, nav);
            (v - math::copy_fee(v, math::gross(&legs, &lp), nav)).max(0)
        };

        pos.closed = true;
        pos.exit_value = math::sat_i64(value);
        pos.exit_ts = now;
        let pnl = pos.exit_value.saturating_sub(pos.size as i64);

        let book = &mut ctx.accounts.copybook;
        book.open = book.open.saturating_sub(1);
        book.open_size = book.open_size.saturating_sub(pos.size);
        book.closed_pnl = book.closed_pnl.saturating_add(pnl);

        let c = &mut ctx.accounts.copier;
        c.closed = c.closed.saturating_add(1);
        if pnl > 0 {
            c.wins = c.wins.saturating_add(1);
        }
        c.pnl_sum = c.pnl_sum.saturating_add(pnl);

        emit!(CopyClosed { thesis: t.key(), position: pos.key(), owner: pos.owner, exit_value: pos.exit_value, pnl });
        Ok(())
    }

    /// Open the pm-AMM binary market for this book. The market authority is a
    /// PDA of this program, so nobody (including the creator) can resolve it
    /// by hand. Liquidity is added separately, directly on pm-AMM, by anyone.
    pub fn launch_market(ctx: Context<LaunchMarket>, market_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let t = &mut ctx.accounts.thesis;
        let cfg = &ctx.accounts.config;
        require!(t.status == ThesisStatus::Live, DeskError::WrongStatus);
        require!(t.pm_market == Pubkey::default(), DeskError::MarketAlreadyLaunched);
        require!(t.params.end_ts >= now + 600, DeskError::ThesisEnded);
        require_keys_eq!(ctx.accounts.pm_market.key(), pm_amm::market_pda(market_id), DeskError::WrongPmAccount);
        require_keys_eq!(ctx.accounts.collateral_mint.key(), cfg.collateral_mint, DeskError::WrongPmAccount);

        top_up(
            &ctx.accounts.payer.to_account_info(),
            &ctx.accounts.mkt_auth.to_account_info(),
            &ctx.accounts.system_program.to_account_info(),
        )?;
        let name = market_name(t, cfg);
        let tkey = t.key();
        let (end_ts, bump) = (t.params.end_ts, t.mkt_auth_bump);
        let seeds: &[&[u8]] = &[b"mkt_auth", tkey.as_ref(), &[bump]];
        let a = &ctx.accounts;
        pm_amm::initialize_market(
            pm_amm::InitMarketAccounts {
                authority: &a.mkt_auth.to_account_info(),
                market: &a.pm_market.to_account_info(),
                collateral_mint: &a.collateral_mint.to_account_info(),
                yes_mint: &a.yes_mint.to_account_info(),
                no_mint: &a.no_mint.to_account_info(),
                vault: &a.pm_vault.to_account_info(),
                yes_metadata: &a.yes_metadata.to_account_info(),
                no_metadata: &a.no_metadata.to_account_info(),
                token_metadata_program: &a.token_metadata_program.to_account_info(),
                system_program: &a.system_program.to_account_info(),
                token_program: &a.token_program.to_account_info(),
                rent: &a.rent.to_account_info(),
                pm_amm_program: &a.pm_amm_program.to_account_info(),
            },
            market_id,
            end_ts,
            &name,
            MARKET_INITIAL_PRICE_BPS,
            &[seeds],
        )?;

        let pm_market = ctx.accounts.pm_market.key();
        let t = &mut ctx.accounts.thesis;
        t.pm_market = pm_market;
        t.pm_market_id = market_id;
        emit!(MarketLaunched { thesis: tkey, pm_market: t.pm_market, market_id });
        Ok(())
    }

    /// Record closing prints for a thesis after its deadline, one or more
    /// markets at a time (oracle accounts in remaining_accounts). For each
    /// market whose feed matches, keep the earliest print with
    /// publish_time >= end_ts. A print with prev_publish_time < end_ts is the
    /// unique first print and is final. Prints later than CLOSE_LATE_WINDOW
    /// need the admin. `settle` uses these when the live accounts have moved on.
    pub fn record_close<'info>(ctx: Context<'info, RecordClose<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &ctx.accounts.thesis;
        let end_ts = t.params.end_ts;
        require!(now >= end_ts, DeskError::ThesisNotEnded);
        require!(t.status != ThesisStatus::Settled, DeskError::WrongStatus);
        let is_admin = ctx.accounts.admin.as_ref().map(|a| a.key() == cfg.admin).unwrap_or(false);
        let c = &mut ctx.accounts.close;
        c.thesis = t.key();
        c.bump = ctx.bumps.close;
        let prices = pyth::load_prices(ctx.remaining_accounts)?;
        for p in prices.iter() {
            if p.publish_time < end_ts {
                continue;
            }
            require!(is_admin || p.publish_time <= end_ts + CLOSE_LATE_WINDOW, DeskError::CloseTooLate);
            let exact = p.prev_publish_time < end_ts;
            for i in 0..cfg.market_count as usize {
                if cfg.markets[i].feed_id != p.feed_id || c.exact[i] {
                    continue;
                }
                if c.publish_time[i] == 0 || p.publish_time < c.publish_time[i] || exact {
                    c.price[i] = p.price;
                    c.publish_time[i] = p.publish_time;
                    c.exact[i] = exact;
                }
            }
        }
        Ok(())
    }

    /// Permissionless. After end_ts, mark the book and benchmark at the FIRST
    /// oracle update published at/after end_ts for each feed (enforced with
    /// prev_publish_time < end_ts <= publish_time, so the settler can't pick a
    /// favourable price; Hermes serves it historically), record the result,
    /// update the desk's track record, and resolve the pm-AMM market via the
    /// authority PDA.
    pub fn settle<'info>(ctx: Context<'info, Settle<'info>>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let t = &mut ctx.accounts.thesis;
        require!(t.status != ThesisStatus::Settled, DeskError::WrongStatus);
        require!(now >= t.params.end_ts, DeskError::ThesisNotEnded);
        // Fallback: a feed that never prints again must not lock bettors' funds.
        let fallback = match &ctx.accounts.admin {
            Some(a) => {
                require!(a.key() == cfg.admin && now >= t.params.end_ts + SETTLE_GRACE, DeskError::FallbackNotAllowed);
                true
            }
            None => false,
        };

        let deployed = t.status == ThesisStatus::Live;
        let yes = if !deployed {
            // Desk never deployed: nothing to beat, ranks last in an arena.
            t.final_nav = t.initial_nav;
            t.excess_bps = i64::MIN;
            false
        } else {
            let prices = pyth::load_prices(ctx.remaining_accounts)?;
            let end_ts = t.params.end_ts;
            let close = ctx.accounts.close.as_ref();
            if let Some(c) = close {
                require_keys_eq!(c.thesis, t.key(), DeskError::NoClosePrint);
            }
            let at_end = |m: u8| -> Result<Option<i64>> {
                match pyth::find(&prices, &cfg.markets[m as usize].feed_id) {
                    Ok(p) => {
                        require!(p.publish_time >= end_ts && p.prev_publish_time < end_ts, DeskError::PriceOutsideWindow);
                        Ok(Some(p.price))
                    }
                    Err(_) => match close {
                        // Recorded closing print (earliest seen at/after end_ts).
                        Some(c) if c.publish_time[m as usize] >= end_ts => Ok(Some(c.price[m as usize])),
                        _ if fallback => Ok(None),
                        _ => Err(error!(DeskError::NoClosePrint)),
                    },
                }
            };
            let legs: Vec<Leg> = t.legs[..t.leg_count as usize].to_vec();
            let lp = legs.iter().map(|l| Ok(at_end(l.market)?.unwrap_or(l.entry_price))).collect::<Result<Vec<_>>>()?;
            let (final_nav, fee) = math::closing_nav(t.cash, &legs, &lp);
            let book_ret = math::return_bps(t.initial_nav as i128, final_nav);
            let bench_ret = if t.params.benchmark_market == BENCH_CASH {
                0
            } else {
                let b = at_end(t.params.benchmark_market)?.unwrap_or(t.benchmark_start_price);
                t.final_benchmark_price = b;
                math::return_bps(t.benchmark_start_price as i128, b as i128)
            };
            let excess = book_ret - bench_ret;
            // Saturate: settlement must never revert on arithmetic.
            t.final_nav = math::sat_i64(final_nav);
            t.fees_paid = t.fees_paid.saturating_add(math::sat_i64(fee));
            t.excess_bps = math::sat_i64(excess);
            excess >= t.params.target_excess_bps as i128
        };

        t.outcome = if yes { 1 } else { 2 };
        t.status = ThesisStatus::Settled;
        t.pending_entry = None;

        // ---- desk track record (only books that actually went live) ----
        if deployed {
            let d = &mut ctx.accounts.desk;
            d.settled = d.settled.saturating_add(1);
            if yes {
                d.hits = d.hits.saturating_add(1);
            }
            let err = t.confidence_bps as i64 - if yes { 10_000 } else { 0 };
            d.brier_sum = d.brier_sum.saturating_add((err * err / 10_000) as u64);
            d.excess_sum_bps = d.excess_sum_bps.saturating_add(t.excess_bps);
        }

        if t.pm_market != Pubkey::default() {
            let pm_market = ctx.accounts.pm_market.as_ref().ok_or(DeskError::WrongPmAccount)?;
            let mkt_auth = ctx.accounts.mkt_auth.as_ref().ok_or(DeskError::WrongPmAccount)?;
            let pm_prog = ctx.accounts.pm_amm_program.as_ref().ok_or(DeskError::WrongPmAccount)?;
            require_keys_eq!(pm_market.key(), t.pm_market, DeskError::WrongPmAccount);
            let tkey = t.key();
            let seeds: &[&[u8]] = &[b"mkt_auth", tkey.as_ref(), &[t.mkt_auth_bump]];
            pm_amm::resolve_market(
                &mkt_auth.to_account_info(),
                &pm_market.to_account_info(),
                &pm_prog.to_account_info(),
                yes,
                &[seeds],
            )?;
        }

        emit!(Settled { thesis: t.key(), final_nav: t.final_nav, excess_bps: t.excess_bps, yes });
        Ok(())
    }

    /// pm-AMM pays 50% of swap fees to the market authority's USDC ATA. That
    /// ATA belongs to our PDA, so forward the balance to the thesis creator.
    pub fn claim_creator_fees(ctx: Context<ClaimCreatorFees>) -> Result<()> {
        let t = &ctx.accounts.thesis;
        let mint = ctx.accounts.config.collateral_mint;
        require_keys_eq!(
            ctx.accounts.fee_ata.key(),
            pm_amm::associated_token_address(&ctx.accounts.mkt_auth.key(), &mint),
            DeskError::WrongPmAccount
        );
        require_keys_eq!(
            ctx.accounts.creator_ata.key(),
            pm_amm::associated_token_address(&t.creator, &mint),
            DeskError::WrongPmAccount
        );
        let amount = pm_amm::token_amount(&ctx.accounts.fee_ata.to_account_info())?;
        if amount == 0 {
            return Ok(());
        }
        let tkey = t.key();
        let seeds: &[&[u8]] = &[b"mkt_auth", tkey.as_ref(), &[t.mkt_auth_bump]];
        pm_amm::token_transfer(
            &ctx.accounts.token_program.to_account_info(),
            &ctx.accounts.fee_ata.to_account_info(),
            &ctx.accounts.creator_ata.to_account_info(),
            &ctx.accounts.mkt_auth.to_account_info(),
            amount,
            &[seeds],
        )
    }

    // ================================================================ arenas

    /// Forward the arena PDA's share of leg-market swap fees to the arena creator.
    pub fn claim_arena_fees(ctx: Context<ClaimArenaFees>) -> Result<()> {
        let a = &ctx.accounts.arena;
        let mint = ctx.accounts.config.collateral_mint;
        require_keys_eq!(
            ctx.accounts.fee_ata.key(),
            pm_amm::associated_token_address(&ctx.accounts.arena_auth.key(), &mint),
            DeskError::WrongPmAccount
        );
        require_keys_eq!(
            ctx.accounts.creator_ata.key(),
            pm_amm::associated_token_address(&a.creator, &mint),
            DeskError::WrongPmAccount
        );
        let amount = pm_amm::token_amount(&ctx.accounts.fee_ata.to_account_info())?;
        if amount == 0 {
            return Ok(());
        }
        let akey = a.key();
        let seeds: &[&[u8]] = &[b"arena_auth", akey.as_ref(), &[a.auth_bump]];
        pm_amm::token_transfer(
            &ctx.accounts.token_program.to_account_info(),
            &ctx.accounts.fee_ata.to_account_info(),
            &ctx.accounts.creator_ata.to_account_info(),
            &ctx.accounts.arena_auth.to_account_info(),
            amount,
            &[seeds],
        )
    }

    /// Model Arena: the same thesis run by 2-4 desks as separate books.
    /// The creator pays the creation fee once per desk.
    pub fn create_arena(
        ctx: Context<CreateArena>,
        title: String,
        prompt: String,
        params: ThesisParams,
        desks: Vec<u8>,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &mut ctx.accounts.config;
        validate_text(&title, &prompt)?;
        validate_params(cfg, &params, now)?;
        require!((2..=MAX_ARENA_DESKS).contains(&desks.len()), DeskError::BadArena);
        // remaining_accounts: the Desk PDA for each entry of `desks`, in order.
        require!(ctx.remaining_accounts.len() == desks.len(), DeskError::BadArena);
        for (i, d) in desks.iter().enumerate() {
            require!(!desks[..i].contains(d), DeskError::BadArena);
            let ai = &ctx.remaining_accounts[i];
            require_keys_eq!(ai.key(), desk_pda(*d), DeskError::BadDesk);
            let desk: Account<Desk> = Account::try_from(ai)?;
            require!(desk.active, DeskError::BadDesk);
        }
        charge_fee(
            &ctx.accounts.creator.to_account_info(),
            &ctx.accounts.treasury.to_account_info(),
            &ctx.accounts.system_program.to_account_info(),
            cfg.creation_fee_lamports.saturating_mul(desks.len() as u64),
        )?;

        let arena_key = ctx.accounts.arena.key();
        let a = &mut ctx.accounts.arena;
        a.id = cfg.arena_count;
        a.creator = ctx.accounts.creator.key();
        a.title = fixed_bytes(&title);
        a.prompt = fixed_bytes(&prompt);
        a.created_ts = now;
        a.params = params;
        a.desk_count = desks.len() as u8;
        a.desks = [u8::MAX; MAX_ARENA_DESKS];
        a.desks[..desks.len()].copy_from_slice(&desks);
        a.theses = [Pubkey::default(); MAX_ARENA_DESKS];
        a.joined = 0;
        a.group_market = Pubkey::default();
        a.group_id = 0;
        a.leg_markets = [Pubkey::default(); MAX_ARENA_DESKS];
        a.legs_attached = 0;
        a.settled = false;
        a.winner = NO_WINNER;
        a.bump = ctx.bumps.arena;
        a.auth_bump = Pubkey::find_program_address(&[b"arena_auth", arena_key.as_ref()], ctx.program_id).1;
        cfg.arena_count += 1;
        emit!(ArenaCreated { arena: arena_key, id: a.id, desks: a.desk_count });
        Ok(())
    }

    /// Permissionless: create the book for arena slot `slot` (fee already paid).
    pub fn join_arena(ctx: Context<JoinArena>, slot: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &mut ctx.accounts.config;
        let a = &mut ctx.accounts.arena;
        let s = slot as usize;
        require!(slot < a.desk_count, DeskError::BadArena);
        require!(a.theses[s] == Pubkey::default(), DeskError::SlotTaken);
        require!(a.params.end_ts >= now + 600, DeskError::ThesisEnded);
        let id = cfg.thesis_count;
        let key = ctx.accounts.thesis.key();
        let (title, prompt) = (trim_str(&a.title).to_string(), trim_str(&a.prompt).to_string());
        init_thesis(
            &mut ctx.accounts.thesis,
            key,
            a.creator,
            a.desks[s],
            a.key(),
            id,
            &title,
            &prompt,
            a.params,
            now,
            ctx.bumps.thesis,
        );
        a.theses[s] = key;
        a.joined += 1;
        cfg.thesis_count += 1;
        emit!(ThesisCreated { thesis: key, creator: a.creator, id, desk: a.desks[s], arena: a.key() });
        Ok(())
    }

    /// Create the pm-AMM group market "which desk wins?" (authority = arena PDA).
    pub fn launch_arena_group(ctx: Context<LaunchArenaGroup>, group_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = &mut ctx.accounts.arena;
        require!(a.joined == a.desk_count, DeskError::ArenaIncomplete);
        require!(a.group_market == Pubkey::default(), DeskError::GroupAlreadyLaunched);
        require!(a.params.end_ts >= now + 600, DeskError::ThesisEnded);
        require_keys_eq!(ctx.accounts.group_market.key(), pm_amm::group_pda(group_id), DeskError::WrongPmAccount);
        top_up(
            &ctx.accounts.payer.to_account_info(),
            &ctx.accounts.arena_auth.to_account_info(),
            &ctx.accounts.system_program.to_account_info(),
        )?;
        let akey = a.key();
        let seeds: &[&[u8]] = &[b"arena_auth", akey.as_ref(), &[a.auth_bump]];
        let mut name = format!("Arena #{}: which AI desk wins?", a.id);
        name.truncate(64);
        pm_amm::initialize_group_market(
            &ctx.accounts.arena_auth.to_account_info(),
            &ctx.accounts.group_market.to_account_info(),
            &ctx.accounts.system_program.to_account_info(),
            &ctx.accounts.pm_amm_program.to_account_info(),
            group_id,
            a.params.end_ts,
            &name,
            a.desk_count,
            &[seeds],
        )?;
        a.group_market = ctx.accounts.group_market.key();
        a.group_id = group_id;
        Ok(())
    }

    /// Create the leg market "desk X wins?" for `slot` and attach it to the group.
    pub fn add_arena_leg(ctx: Context<AddArenaLeg>, slot: u8, market_id: u64) -> Result<()> {
        let cfg = &ctx.accounts.config;
        let a = &mut ctx.accounts.arena;
        let s = slot as usize;
        require!(a.group_market != Pubkey::default(), DeskError::GroupNotLaunched);
        require_keys_eq!(ctx.accounts.group_market.key(), a.group_market, DeskError::WrongPmAccount);
        require!(slot < a.desk_count, DeskError::BadArena);
        require!(a.leg_markets[s] == Pubkey::default(), DeskError::SlotTaken);
        require_keys_eq!(ctx.accounts.pm_market.key(), pm_amm::market_pda(market_id), DeskError::WrongPmAccount);
        require_keys_eq!(ctx.accounts.collateral_mint.key(), cfg.collateral_mint, DeskError::WrongPmAccount);

        let akey = a.key();
        let (auth_bump, end_ts, desk_count) = (a.auth_bump, a.params.end_ts, a.desk_count);
        let desk_name = trim_str(&ctx.accounts.desk.name).to_string();
        let mut name = format!("Arena #{}: {} wins?", a.id, desk_name);
        name.truncate(64);
        let acc = &ctx.accounts;
        top_up(&acc.payer.to_account_info(), &acc.arena_auth.to_account_info(), &acc.system_program.to_account_info())?;
        let seeds: &[&[u8]] = &[b"arena_auth", akey.as_ref(), &[auth_bump]];
        let auth = acc.arena_auth.to_account_info();
        pm_amm::initialize_market(
            pm_amm::InitMarketAccounts {
                authority: &auth,
                market: &acc.pm_market.to_account_info(),
                collateral_mint: &acc.collateral_mint.to_account_info(),
                yes_mint: &acc.yes_mint.to_account_info(),
                no_mint: &acc.no_mint.to_account_info(),
                vault: &acc.pm_vault.to_account_info(),
                yes_metadata: &acc.yes_metadata.to_account_info(),
                no_metadata: &acc.no_metadata.to_account_info(),
                token_metadata_program: &acc.token_metadata_program.to_account_info(),
                system_program: &acc.system_program.to_account_info(),
                token_program: &acc.token_program.to_account_info(),
                rent: &acc.rent.to_account_info(),
                pm_amm_program: &acc.pm_amm_program.to_account_info(),
            },
            market_id,
            end_ts,
            &name,
            (10_000 / desk_count as u16).max(100),
            &[seeds],
        )?;
        pm_amm::attach_leg(
            &auth,
            &acc.group_market.to_account_info(),
            &acc.pm_market.to_account_info(),
            &acc.pm_amm_program.to_account_info(),
            slot,
            &[seeds],
        )?;
        let leg = acc.pm_market.key();
        let a = &mut ctx.accounts.arena;
        a.leg_markets[s] = leg;
        a.legs_attached += 1;
        Ok(())
    }

    /// Permissionless. Once every arena book is settled, the desk with the
    /// highest excess return wins (ties: lowest slot) and the group market is
    /// resolved. If not every leg was attached, the group is cancelled
    /// (all legs NO) so no funds are stuck. remaining_accounts: the arena's
    /// thesis accounts in slot order.
    pub fn settle_arena<'info>(ctx: Context<'info, SettleArena<'info>>) -> Result<()> {
        let a = &mut ctx.accounts.arena;
        require!(!a.settled, DeskError::ArenaSettled);
        require!(a.joined == a.desk_count, DeskError::ArenaIncomplete);
        require!(ctx.remaining_accounts.len() == a.desk_count as usize, DeskError::ArenaIncomplete);
        let mut winner = 0u8;
        let mut best = i64::MIN;
        for (i, ai) in ctx.remaining_accounts.iter().enumerate() {
            require_keys_eq!(ai.key(), a.theses[i], DeskError::ArenaIncomplete);
            let t: Account<Thesis> = Account::try_from(ai)?;
            require!(t.status == ThesisStatus::Settled, DeskError::ArenaNotSettled);
            if i == 0 || t.excess_bps > best {
                best = t.excess_bps;
                winner = i as u8;
            }
        }
        a.settled = true;
        a.winner = winner;

        if a.group_market != Pubkey::default() {
            let group = ctx.accounts.group_market.as_ref().ok_or(DeskError::WrongPmAccount)?;
            let auth = ctx.accounts.arena_auth.as_ref().ok_or(DeskError::WrongPmAccount)?;
            let prog = ctx.accounts.pm_amm_program.as_ref().ok_or(DeskError::WrongPmAccount)?;
            require_keys_eq!(group.key(), a.group_market, DeskError::WrongPmAccount);
            let akey = a.key();
            let seeds: &[&[u8]] = &[b"arena_auth", akey.as_ref(), &[a.auth_bump]];
            if a.legs_attached == a.desk_count {
                pm_amm::resolve_group(&auth.to_account_info(), &group.to_account_info(), &prog.to_account_info(), winner, &[seeds])?;
            } else {
                pm_amm::cancel_group(&auth.to_account_info(), &group.to_account_info(), &prog.to_account_info(), &[seeds])?;
            }
        }
        emit!(ArenaSettled { arena: a.key(), winner, excess_bps: best });
        Ok(())
    }
}

// ==================================================================== helpers

fn validate_text(title: &str, prompt: &str) -> Result<()> {
    require!(!title.is_empty() && title.len() <= TITLE_LEN, DeskError::StringTooLong);
    require!(!prompt.is_empty() && prompt.len() <= PROMPT_LEN, DeskError::StringTooLong);
    Ok(())
}

fn validate_params(cfg: &Config, p: &ThesisParams, now: i64) -> Result<()> {
    require!(p.end_ts >= now + MIN_DURATION && p.end_ts <= now + MAX_DURATION, DeskError::InvalidParams);
    if p.benchmark_market != BENCH_CASH {
        require!(p.benchmark_market < cfg.market_count, DeskError::BadMarketIndex);
        require!(cfg.markets[p.benchmark_market as usize].active, DeskError::MarketInactive);
    }
    require!(p.max_leverage_bps >= 1_000 && p.max_leverage_bps <= MAX_LEVERAGE_BPS, DeskError::InvalidParams);
    require!(p.max_legs >= 1 && (p.max_legs as usize) <= MAX_LEGS, DeskError::InvalidParams);
    require!(p.max_turnover_bps >= 500, DeskError::InvalidParams);
    require!((0..=30 * 86_400).contains(&p.min_rebalance_interval), DeskError::InvalidParams);
    require!((-10_000..=100_000).contains(&p.target_excess_bps), DeskError::InvalidParams);
    Ok(())
}

pub fn desk_pda(index: u8) -> Pubkey {
    Pubkey::find_program_address(&[b"desk", &[index]], &crate::ID).0
}

fn charge_fee<'info>(payer: &AccountInfo<'info>, treasury: &AccountInfo<'info>, system: &AccountInfo<'info>, lamports: u64) -> Result<()> {
    if lamports > 0 {
        anchor_lang::solana_program::program::invoke(
            &system_instruction::transfer(payer.key, treasury.key, lamports),
            &[payer.clone(), treasury.clone(), system.clone()],
        )?;
    }
    Ok(())
}

/// Fund a lamport-only authority PDA so it can pay pm-AMM account rent.
fn top_up<'info>(payer: &AccountInfo<'info>, pda: &AccountInfo<'info>, system: &AccountInfo<'info>) -> Result<()> {
    let have = pda.lamports();
    if have < MARKET_CREATE_LAMPORTS {
        anchor_lang::solana_program::program::invoke(
            &system_instruction::transfer(payer.key, pda.key, MARKET_CREATE_LAMPORTS - have),
            &[payer.clone(), pda.clone(), system.clone()],
        )?;
    }
    Ok(())
}

fn fresh_price(prices: &[pyth::OraclePrice], cfg: &Config, m: u8, now: i64) -> Result<i64> {
    let p = pyth::find(prices, &cfg.markets[m as usize].feed_id)?;
    require!(p.publish_time <= now + 5 && now - p.publish_time <= MAX_PRICE_AGE, DeskError::StalePrice);
    Ok(p.price)
}

fn stop_crossed(s: &StopSpec, price: i64) -> bool {
    if s.above {
        price >= s.price
    } else {
        price <= s.price
    }
}

fn write_legs(t: &mut Thesis, legs: &[Leg]) {
    t.legs = [Leg::default(); MAX_LEGS];
    t.legs[..legs.len()].copy_from_slice(legs);
    t.leg_count = legs.len() as u8;
}

#[allow(clippy::too_many_arguments)]
fn init_thesis(
    t: &mut Thesis,
    key: Pubkey,
    creator: Pubkey,
    desk: u8,
    arena: Pubkey,
    id: u64,
    title: &str,
    prompt: &str,
    params: ThesisParams,
    now: i64,
    bump: u8,
) {
    t.creator = creator;
    t.desk = desk;
    t.arena = arena;
    t.id = id;
    t.title = fixed_bytes(title);
    t.prompt = fixed_bytes(prompt);
    t.created_ts = now;
    t.start_ts = 0;
    t.freeze_ts = params.end_ts - ((params.end_ts - now) / 10).clamp(600, 86_400);
    t.params = params;
    t.benchmark_start_price = 0;
    t.initial_nav = INITIAL_NAV;
    t.cash = INITIAL_NAV;
    t.fees_paid = 0;
    t.leg_count = 0;
    t.legs = [Leg::default(); MAX_LEGS];
    t.last_rebalance_ts = 0;
    t.rebalance_count = 0;
    t.stop = None;
    t.stops_triggered = 0;
    t.journal_count = 0;
    t.pending_entry = None;
    t.confidence_bps = 0;
    t.pm_market = Pubkey::default();
    t.pm_market_id = 0;
    t.status = ThesisStatus::Drafting;
    t.final_nav = 0;
    t.final_benchmark_price = 0;
    t.excess_bps = 0;
    t.outcome = 0;
    t.bump = bump;
    t.mkt_auth_bump = Pubkey::find_program_address(&[b"mkt_auth", key.as_ref()], &crate::ID).1;
}

fn market_name(t: &Thesis, cfg: &Config) -> String {
    let bench = if t.params.benchmark_market == BENCH_CASH {
        "cash".to_string()
    } else {
        trim_str(&cfg.markets[t.params.benchmark_market as usize].symbol).to_string()
    };
    let pct = t.params.target_excess_bps as f64 / 100.0;
    // e.g. "Brier #12 beats SOL by +5.0%?"
    let mut s = format!("Brier #{} beats {} by {:+.1}%?", t.id, bench, pct);
    s.truncate(64);
    s
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct LegTarget {
    pub market: u8,
    pub qty: i64,
}

// =================================================================== accounts

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Box<Account<'info, Config>>,
    /// CHECK: stored as the pm-AMM collateral mint.
    pub collateral_mint: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin @ DeskError::NotAdmin)]
    pub config: Box<Account<'info, Config>>,
}

#[derive(Accounts)]
pub struct AddDesk<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin @ DeskError::NotAdmin)]
    pub config: Box<Account<'info, Config>>,
    #[account(init, payer = admin, space = 8 + Desk::INIT_SPACE, seeds = [b"desk".as_ref(), &[config.desk_count]], bump)]
    pub desk: Box<Account<'info, Desk>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateDesk<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ DeskError::NotAdmin)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [b"desk".as_ref(), &[desk.index]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
}

#[derive(Accounts)]
#[instruction(title: String, prompt: String, params: ThesisParams, desk_index: u8)]
pub struct CreateThesis<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    /// CHECK: address-constrained to the configured treasury.
    #[account(mut, address = config.treasury @ DeskError::InvalidParams)]
    pub treasury: UncheckedAccount<'info>,
    #[account(seeds = [b"desk".as_ref(), &[desk_index]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
    #[account(
        init,
        payer = creator,
        space = 8 + Thesis::INIT_SPACE,
        seeds = [b"thesis", config.thesis_count.to_le_bytes().as_ref()],
        bump
    )]
    pub thesis: Box<Account<'info, Thesis>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CommitDecision<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(seeds = [b"desk".as_ref(), &[thesis.desk]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
    #[account(
        init,
        payer = agent,
        space = 8 + JournalEntry::INIT_SPACE,
        seeds = [b"entry", thesis.key().as_ref(), thesis.journal_count.to_le_bytes().as_ref()],
        bump
    )]
    pub entry: Box<Account<'info, JournalEntry>>,
    #[account(mut, has_one = thesis @ DeskError::WrongJournalEntry)]
    pub previous_entry: Option<Box<Account<'info, JournalEntry>>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Rebalance<'info> {
    pub agent: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(seeds = [b"desk".as_ref(), &[thesis.desk]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
    #[account(mut, has_one = thesis @ DeskError::WrongJournalEntry)]
    pub entry: Box<Account<'info, JournalEntry>>,
}

#[derive(Accounts)]
pub struct TriggerStop<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub thesis: Box<Account<'info, Thesis>>,
}

#[derive(Accounts)]
pub struct CopyBookCtx<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + CopyBook::INIT_SPACE,
        seeds = [b"copybook", thesis.key().as_ref()],
        bump
    )]
    pub copybook: Box<Account<'info, CopyBook>>,
    #[account(
        init,
        payer = owner,
        space = 8 + CopyPosition::INIT_SPACE,
        seeds = [b"copy", thesis.key().as_ref(), copybook.count.to_le_bytes().as_ref()],
        bump
    )]
    pub position: Box<Account<'info, CopyPosition>>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + Copier::INIT_SPACE,
        seeds = [b"copier", owner.key().as_ref()],
        bump
    )]
    pub copier: Box<Account<'info, Copier>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CloseCopy<'info> {
    pub signer: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(address = position.thesis @ DeskError::InvalidParams)]
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(mut, seeds = [b"copybook", thesis.key().as_ref()], bump = copybook.bump)]
    pub copybook: Box<Account<'info, CopyBook>>,
    #[account(mut, seeds = [b"copy", thesis.key().as_ref(), position.index.to_le_bytes().as_ref()], bump = position.bump)]
    pub position: Box<Account<'info, CopyPosition>>,
    #[account(mut, seeds = [b"copier", position.owner.as_ref()], bump = copier.bump)]
    pub copier: Box<Account<'info, Copier>>,
}

#[derive(Accounts)]
pub struct LaunchMarket<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub thesis: Box<Account<'info, Thesis>>,
    /// CHECK: lamport-only PDA, the pm-AMM market authority.
    #[account(mut, seeds = [b"mkt_auth", thesis.key().as_ref()], bump = thesis.mkt_auth_bump)]
    pub mkt_auth: UncheckedAccount<'info>,
    /// CHECK: verified against pm-AMM PDA derivation; initialized by pm-AMM.
    #[account(mut)]
    pub pm_market: UncheckedAccount<'info>,
    /// CHECK: checked against config.
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub pm_vault: UncheckedAccount<'info>,
    /// CHECK: Metaplex validates.
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: Metaplex validates.
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::METAPLEX_ID)]
    pub token_metadata_program: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::TOKEN_PROGRAM_ID)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::RENT_SYSVAR_ID)]
    pub rent: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::PM_AMM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(mut, seeds = [b"desk".as_ref(), &[thesis.desk]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
    /// CHECK: market authority PDA.
    #[account(seeds = [b"mkt_auth", thesis.key().as_ref()], bump = thesis.mkt_auth_bump)]
    pub mkt_auth: Option<UncheckedAccount<'info>>,
    /// CHECK: checked against thesis.pm_market.
    #[account(mut)]
    pub pm_market: Option<UncheckedAccount<'info>>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::PM_AMM_ID)]
    pub pm_amm_program: Option<UncheckedAccount<'info>>,
    /// Only for fallback settlement after SETTLE_GRACE.
    pub admin: Option<Signer<'info>>,
    /// Closing prints recorded with `record_close`.
    #[account(seeds = [b"close", thesis.key().as_ref()], bump = close.bump)]
    pub close: Option<Box<Account<'info, ClosePrices>>>,
}

#[derive(Accounts)]
pub struct RecordClose<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub thesis: Box<Account<'info, Thesis>>,
    #[account(init_if_needed, payer = payer, space = 8 + ClosePrices::INIT_SPACE, seeds = [b"close", thesis.key().as_ref()], bump)]
    pub close: Box<Account<'info, ClosePrices>>,
    /// Required only for prints later than CLOSE_LATE_WINDOW.
    pub admin: Option<Signer<'info>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimCreatorFees<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub thesis: Box<Account<'info, Thesis>>,
    /// CHECK: market authority PDA.
    #[account(seeds = [b"mkt_auth", thesis.key().as_ref()], bump = thesis.mkt_auth_bump)]
    pub mkt_auth: UncheckedAccount<'info>,
    /// CHECK: verified as mkt_auth's ATA.
    #[account(mut)]
    pub fee_ata: UncheckedAccount<'info>,
    /// CHECK: verified as creator's ATA.
    #[account(mut)]
    pub creator_ata: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::TOKEN_PROGRAM_ID)]
    pub token_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct CreateArena<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    /// CHECK: address-constrained to the configured treasury.
    #[account(mut, address = config.treasury @ DeskError::InvalidParams)]
    pub treasury: UncheckedAccount<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Arena::INIT_SPACE,
        seeds = [b"arena", config.arena_count.to_le_bytes().as_ref()],
        bump
    )]
    pub arena: Box<Account<'info, Arena>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinArena<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [b"arena", arena.id.to_le_bytes().as_ref()], bump = arena.bump)]
    pub arena: Box<Account<'info, Arena>>,
    #[account(
        init,
        payer = payer,
        space = 8 + Thesis::INIT_SPACE,
        seeds = [b"thesis", config.thesis_count.to_le_bytes().as_ref()],
        bump
    )]
    pub thesis: Box<Account<'info, Thesis>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct LaunchArenaGroup<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [b"arena", arena.id.to_le_bytes().as_ref()], bump = arena.bump)]
    pub arena: Box<Account<'info, Arena>>,
    /// CHECK: lamport-only PDA, the group + leg market authority.
    #[account(mut, seeds = [b"arena_auth", arena.key().as_ref()], bump = arena.auth_bump)]
    pub arena_auth: UncheckedAccount<'info>,
    /// CHECK: verified against pm-AMM PDA derivation; initialized by pm-AMM.
    #[account(mut)]
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::PM_AMM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(slot: u8)]
pub struct AddArenaLeg<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [b"arena", arena.id.to_le_bytes().as_ref()], bump = arena.bump)]
    pub arena: Box<Account<'info, Arena>>,
    #[account(seeds = [b"desk".as_ref(), &[arena.desks[(slot as usize).min(MAX_ARENA_DESKS - 1)]]], bump = desk.bump)]
    pub desk: Box<Account<'info, Desk>>,
    /// CHECK: lamport-only PDA, the group + leg market authority.
    #[account(mut, seeds = [b"arena_auth", arena.key().as_ref()], bump = arena.auth_bump)]
    pub arena_auth: UncheckedAccount<'info>,
    /// CHECK: checked against arena.group_market.
    #[account(mut)]
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: verified against pm-AMM PDA derivation; initialized by pm-AMM.
    #[account(mut)]
    pub pm_market: UncheckedAccount<'info>,
    /// CHECK: checked against config.
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: pm-AMM validates.
    #[account(mut)]
    pub pm_vault: UncheckedAccount<'info>,
    /// CHECK: Metaplex validates.
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: Metaplex validates.
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::METAPLEX_ID)]
    pub token_metadata_program: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::TOKEN_PROGRAM_ID)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::RENT_SYSVAR_ID)]
    pub rent: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::PM_AMM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimArenaFees<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(seeds = [b"arena", arena.id.to_le_bytes().as_ref()], bump = arena.bump)]
    pub arena: Box<Account<'info, Arena>>,
    /// CHECK: group authority PDA.
    #[account(seeds = [b"arena_auth", arena.key().as_ref()], bump = arena.auth_bump)]
    pub arena_auth: UncheckedAccount<'info>,
    /// CHECK: verified as arena_auth's ATA.
    #[account(mut)]
    pub fee_ata: UncheckedAccount<'info>,
    /// CHECK: verified as the arena creator's ATA.
    #[account(mut)]
    pub creator_ata: UncheckedAccount<'info>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::TOKEN_PROGRAM_ID)]
    pub token_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct SettleArena<'info> {
    #[account(mut, seeds = [b"arena", arena.id.to_le_bytes().as_ref()], bump = arena.bump)]
    pub arena: Box<Account<'info, Arena>>,
    /// CHECK: group authority PDA.
    #[account(seeds = [b"arena_auth", arena.key().as_ref()], bump = arena.auth_bump)]
    pub arena_auth: Option<UncheckedAccount<'info>>,
    /// CHECK: checked against arena.group_market.
    #[account(mut)]
    pub group_market: Option<UncheckedAccount<'info>>,
    /// CHECK: address-constrained.
    #[account(address = pm_amm::PM_AMM_ID)]
    pub pm_amm_program: Option<UncheckedAccount<'info>>,
}

// ===================================================================== events

#[event]
pub struct ThesisCreated {
    pub thesis: Pubkey,
    pub creator: Pubkey,
    pub id: u64,
    pub desk: u8,
    pub arena: Pubkey,
}

#[event]
pub struct DecisionCommitted {
    pub thesis: Pubkey,
    pub index: u32,
    pub memo_hash: [u8; 32],
    pub confidence_bps: u16,
}

#[event]
pub struct Rebalanced {
    pub thesis: Pubkey,
    pub entry: u32,
    pub nav: i64,
    pub gross: i64,
    pub fee: i64,
}

#[event]
pub struct StopTriggered {
    pub thesis: Pubkey,
    pub market: u8,
    pub price: i64,
    pub nav: i64,
}

#[event]
pub struct MarketLaunched {
    pub thesis: Pubkey,
    pub pm_market: Pubkey,
    pub market_id: u64,
}

#[event]
pub struct Settled {
    pub thesis: Pubkey,
    pub final_nav: i64,
    pub excess_bps: i64,
    pub yes: bool,
}

#[event]
pub struct ArenaCreated {
    pub arena: Pubkey,
    pub id: u64,
    pub desks: u8,
}

#[event]
pub struct ArenaSettled {
    pub arena: Pubkey,
    pub winner: u8,
    pub excess_bps: i64,
}

#[event]
pub struct Copied {
    pub thesis: Pubkey,
    pub position: Pubkey,
    pub owner: Pubkey,
    pub size: u64,
    pub net: i64,
    pub entry_nav: i64,
}

#[event]
pub struct CopyClosed {
    pub thesis: Pubkey,
    pub position: Pubkey,
    pub owner: Pubkey,
    pub exit_value: i64,
    pub pnl: i64,
}
