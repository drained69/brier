//! Pure book accounting. Everything is micro-USD (1e-6) and micro base units.

use crate::state::Leg;

pub const MICRO: i128 = 1_000_000;
pub const BPS: i128 = 10_000;
/// Simulated taker fee charged on traded notional, so paper books are honest.
pub const TAKER_FEE_BPS: i128 = 5;

pub fn notional(qty: i64, price: i64) -> i128 {
    (qty as i128).abs() * price as i128 / MICRO
}

pub fn upnl(leg: &Leg, price: i64) -> i128 {
    leg.qty as i128 * (price as i128 - leg.entry_price as i128) / MICRO
}

/// NAV = realized cash + unrealized PnL of every leg at `prices[i]`.
pub fn nav(cash: i64, legs: &[Leg], prices: &[i64]) -> i128 {
    let mut v = cash as i128;
    for (l, p) in legs.iter().zip(prices) {
        v += upnl(l, *p);
    }
    v
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RebalanceResult {
    pub nav_before: i128,
    pub traded_notional: i128,
    pub fee: i128,
    pub cash_after: i128,
    pub gross_after: i128,
    pub legs_after: Vec<Leg>,
}

/// Re-base the whole book at current marks: realize all PnL into cash, charge
/// the fee on |target - current| notional only, and open targets at mark.
/// `old` / `old_prices` are the current legs; `targets` are (market, qty, price).
pub fn rebalance(
    cash: i64,
    old: &[Leg],
    old_prices: &[i64],
    targets: &[(u8, i64, i64)],
) -> RebalanceResult {
    let nav_before = nav(cash, old, old_prices);
    let mut traded: i128 = 0;

    // Legs being closed or resized.
    for (l, p) in old.iter().zip(old_prices) {
        let new_qty = targets
            .iter()
            .find(|t| t.0 == l.market)
            .map(|t| t.1)
            .unwrap_or(0);
        traded += notional(new_qty.saturating_sub(l.qty), *p);
    }
    // Brand-new legs.
    for (m, q, p) in targets {
        if !old.iter().any(|l| l.market == *m) {
            traded += notional(*q, *p);
        }
    }

    let fee = traded * TAKER_FEE_BPS / BPS;
    let cash_after = nav_before - fee;
    let mut gross = 0i128;
    let legs_after: Vec<Leg> = targets
        .iter()
        .map(|(m, q, p)| {
            gross += notional(*q, *p);
            Leg {
                market: *m,
                qty: *q,
                entry_price: *p,
            }
        })
        .collect();

    RebalanceResult {
        nav_before,
        traded_notional: traded,
        fee,
        cash_after,
        gross_after: gross,
        legs_after,
    }
}

/// Final NAV after paying the fee to close every leg.
pub fn closing_nav(cash: i64, legs: &[Leg], prices: &[i64]) -> (i128, i128) {
    let v = nav(cash, legs, prices);
    let mut traded = 0i128;
    for (l, p) in legs.iter().zip(prices) {
        traded += notional(l.qty, *p);
    }
    let fee = traded * TAKER_FEE_BPS / BPS;
    ((v - fee).max(0), fee)
}

/// Gross notional of a book at `prices`.
pub fn gross(legs: &[Leg], prices: &[i64]) -> i128 {
    legs.iter().zip(prices).map(|(l, p)| notional(l.qty, *p)).sum()
}

/// Taker fee for copying (or un-copying) `amount` of a book whose gross
/// notional is `gross` at NAV `nav`: the copy trades `amount * gross / nav`
/// of notional, the same rate the desk pays on its own trades.
pub fn copy_fee(amount: i128, gross: i128, nav: i128) -> i128 {
    if nav <= 0 || amount <= 0 || gross <= 0 {
        return 0;
    }
    // Saturating so an absurd book can never make a copy un-closable; a fee
    // never exceeds the amount it is charged on.
    (amount.saturating_mul(gross).saturating_mul(TAKER_FEE_BPS) / nav.saturating_mul(BPS)).min(amount)
}

/// Value of a copy that put `net` into a book at NAV `entry_nav`, when the
/// book is now worth `nav_now`. Proportional: every later desk trade, fee,
/// stop and PnL flows through exactly, with no trades of the copier's own.
pub fn copy_value(net: i128, entry_nav: i128, nav_now: i128) -> i128 {
    if entry_nav <= 0 || nav_now <= 0 || net <= 0 {
        return 0;
    }
    net.saturating_mul(nav_now) / entry_nav
}

pub fn sat_i64(v: i128) -> i64 {
    v.clamp(i64::MIN as i128, i64::MAX as i128) as i64
}

/// Return in bps of `end` vs `start`.
pub fn return_bps(start: i128, end: i128) -> i128 {
    if start <= 0 {
        return 0;
    }
    (end - start) * BPS / start
}

#[cfg(test)]
mod tests {
    use super::*;

    const USD: i64 = 1_000_000;

    #[test]
    fn long_gains_short_loses() {
        let legs = [
            Leg { market: 0, qty: 10 * USD, entry_price: 100 * USD }, // long 10 @ 100
            Leg { market: 1, qty: -5 * USD, entry_price: 200 * USD }, // short 5 @ 200
        ];
        // +10% on both
        let v = nav(10_000 * USD, &legs, &[110 * USD, 220 * USD]);
        assert_eq!(v, (10_000 + 100 - 100) as i128 * USD as i128);
    }

    #[test]
    fn rebalance_charges_only_delta() {
        let old = [Leg { market: 0, qty: 10 * USD, entry_price: 100 * USD }];
        // keep 10 of market 0 (price now 120), add 1 of market 1 @ 1000
        let r = rebalance(
            10_000 * USD,
            &old,
            &[120 * USD],
            &[(0, 10 * USD, 120 * USD), (1, USD, 1_000 * USD)],
        );
        assert_eq!(r.nav_before, 10_200 * USD as i128);
        assert_eq!(r.traded_notional, 1_000 * USD as i128);
        assert_eq!(r.fee, 500_000); // 5 bps of $1000 = $0.50
        assert_eq!(r.cash_after, 10_200 * USD as i128 - 500_000);
        assert_eq!(r.gross_after, 2_200 * USD as i128);
        assert_eq!(r.legs_after[0].entry_price, 120 * USD);
    }

    #[test]
    fn flip_long_to_short_trades_double() {
        let old = [Leg { market: 0, qty: 10 * USD, entry_price: 100 * USD }];
        let r = rebalance(1_000 * USD, &old, &[100 * USD], &[(0, -10 * USD, 100 * USD)]);
        assert_eq!(r.traded_notional, 2_000 * USD as i128);
    }

    #[test]
    fn closing_nav_floors_at_zero() {
        let legs = [Leg { market: 0, qty: 100 * USD, entry_price: 100 * USD }];
        let (v, _) = closing_nav(1_000 * USD, &legs, &[50 * USD]);
        assert_eq!(v, 0);
    }

    #[test]
    fn returns() {
        assert_eq!(return_bps(100, 105), 500);
        assert_eq!(return_bps(100, 90), -1000);
    }

    #[test]
    fn copy_tracks_book_proportionally_with_fees_both_ways() {
        // Book: NAV $10,000 with $20,000 gross (2x). Copy $1,000.
        let fee_in = copy_fee(1_000 * USD as i128, 20_000 * USD as i128, 10_000 * USD as i128);
        assert_eq!(fee_in, 1_000_000); // 2x gross * 5 bps on $1,000 = $1.00
        let net = 1_000 * USD as i128 - fee_in;
        // Book gains 5% -> copy gains 5% of net.
        let v = copy_value(net, 10_000 * USD as i128, 10_500 * USD as i128);
        assert_eq!(v, net * 105 / 100);
        // Flat book: no fee to leave.
        assert_eq!(copy_fee(v, 0, 10_500 * USD as i128), 0);
        // Wiped-out book or bad entry: worth nothing, never negative, never divides by zero.
        assert_eq!(copy_value(net, 10_000 * USD as i128, 0), 0);
        assert_eq!(copy_value(net, 0, 10_000 * USD as i128), 0);
        assert_eq!(copy_fee(net, 5, 0), 0);
        // Extreme values saturate instead of overflowing (overflow-checks would abort the close).
        assert_eq!(copy_fee(i64::MAX as i128, i128::MAX / 2, 1), i64::MAX as i128);
        assert!(copy_value(i64::MAX as i128, 1, i128::MAX / 2) > 0);
    }

    #[test]
    fn copy_value_matches_marked_nav_after_a_move() {
        let legs = [Leg { market: 0, qty: 100 * USD, entry_price: 100 * USD }]; // long $10k @ 100, 1x
        let entry = nav(10_000 * USD, &legs, &[100 * USD]);
        let later = nav(10_000 * USD, &legs, &[110 * USD]);
        assert_eq!(copy_value(500 * USD as i128, entry, later), 550 * USD as i128);
        assert_eq!(gross(&legs, &[110 * USD]), 11_000 * USD as i128);
    }
}
