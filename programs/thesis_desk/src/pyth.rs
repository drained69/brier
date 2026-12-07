//! Minimal, dependency-free reader for Pyth `PriceUpdateV2` accounts posted by
//! the Pyth Solana Receiver. We only accept FULLY verified updates owned by the
//! receiver program, so prices are Wormhole-verified and can't be forged.

use anchor_lang::prelude::*;

use crate::errors::DeskError;

pub const PYTH_RECEIVER_ID: Pubkey = pubkey!("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
/// Pyth push oracle: long-lived sponsored feed accounts with the same layout.
pub const PYTH_PUSH_ORACLE_ID: Pubkey = pubkey!("pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT");

/// sha256("account:PriceUpdateV2")[..8]
pub const PRICE_UPDATE_V2_DISC: [u8; 8] = [34, 241, 35, 99, 157, 126, 244, 205];

/// Max confidence / price we accept (2%).
pub const MAX_CONF_BPS: u128 = 200;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct OraclePrice {
    pub feed_id: [u8; 32],
    /// Price in micro-USD (1e-6).
    pub price: i64,
    pub publish_time: i64,
    /// Publish time of the previous update for this feed. Lets settlement
    /// demand the FIRST update at/after a deadline, so nobody can cherry-pick.
    pub prev_publish_time: i64,
}

fn rd<const N: usize>(d: &[u8], o: &mut usize) -> Result<[u8; N]> {
    let s = d.get(*o..*o + N).ok_or(DeskError::BadOracleAccount)?;
    *o += N;
    let mut a = [0u8; N];
    a.copy_from_slice(s);
    Ok(a)
}

/// Parse raw account data (after owner check).
pub fn parse_price_update(data: &[u8]) -> Result<OraclePrice> {
    let mut o = 0usize;
    let disc: [u8; 8] = rd(data, &mut o)?;
    require!(disc == PRICE_UPDATE_V2_DISC, DeskError::BadOracleAccount);
    let _write_authority: [u8; 32] = rd(data, &mut o)?;
    // VerificationLevel: 0 = Partial { num_signatures: u8 }, 1 = Full
    let level: [u8; 1] = rd(data, &mut o)?;
    require!(level[0] == 1, DeskError::BadOracleAccount);
    let feed_id: [u8; 32] = rd(data, &mut o)?;
    let price = i64::from_le_bytes(rd(data, &mut o)?);
    let conf = u64::from_le_bytes(rd(data, &mut o)?);
    let exponent = i32::from_le_bytes(rd(data, &mut o)?);
    let publish_time = i64::from_le_bytes(rd(data, &mut o)?);
    let prev_publish_time = i64::from_le_bytes(rd(data, &mut o)?);

    require!(price > 0, DeskError::BadPrice);
    require!(
        (conf as u128) * 10_000 <= (price as u128) * MAX_CONF_BPS,
        DeskError::BadPrice
    );
    let micro = to_micro(price, exponent)?;
    require!(micro > 0, DeskError::BadPrice);
    Ok(OraclePrice {
        feed_id,
        price: micro,
        publish_time,
        prev_publish_time,
    })
}

/// Convert `price * 10^exponent` USD into micro-USD.
pub fn to_micro(price: i64, exponent: i32) -> Result<i64> {
    let shift = 6 + exponent;
    let p = price as i128;
    let v = if shift >= 0 {
        require!(shift <= 18, DeskError::MathOverflow);
        p.checked_mul(10i128.pow(shift as u32))
            .ok_or(DeskError::MathOverflow)?
    } else {
        require!(-shift <= 30, DeskError::MathOverflow);
        p / 10i128.pow((-shift) as u32)
    };
    i64::try_from(v).map_err(|_| error!(DeskError::MathOverflow))
}

pub fn load_prices(accounts: &[AccountInfo]) -> Result<Vec<OraclePrice>> {
    let mut out = Vec::with_capacity(accounts.len());
    for ai in accounts {
        require!(
            *ai.owner == PYTH_RECEIVER_ID || *ai.owner == PYTH_PUSH_ORACLE_ID,
            DeskError::BadOracleAccount
        );
        let data = ai.try_borrow_data()?;
        out.push(parse_price_update(&data)?);
    }
    Ok(out)
}

pub fn find(prices: &[OraclePrice], feed_id: &[u8; 32]) -> Result<OraclePrice> {
    prices
        .iter()
        .find(|p| &p.feed_id == feed_id)
        .copied()
        .ok_or_else(|| error!(DeskError::MissingPrice))
}
