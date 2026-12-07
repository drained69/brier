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
}
