//! Hand-built CPIs into the Predict pm-AMM program
//! (GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y, same id on devnet + mainnet).
//! Our per-thesis `mkt_auth` PDA is the market authority, so only this program,
//! reading oracle prices on-chain, can resolve the market.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::{
    instruction::{AccountMeta, Instruction},
    program::invoke_signed,
};

pub const PM_AMM_ID: Pubkey = pubkey!("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
pub const METAPLEX_ID: Pubkey = pubkey!("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
pub const TOKEN_PROGRAM_ID: Pubkey = pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ATA_PROGRAM_ID: Pubkey = pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const RENT_SYSVAR_ID: Pubkey = pubkey!("SysvarRent111111111111111111111111111111111");

const IX_INITIALIZE_MARKET: [u8; 8] = [35, 35, 189, 193, 155, 48, 170, 203];
const IX_RESOLVE_MARKET: [u8; 8] = [155, 23, 80, 173, 46, 74, 23, 239];

pub fn market_pda(market_id: u64) -> Pubkey {
    Pubkey::find_program_address(&[b"market", &market_id.to_le_bytes()], &PM_AMM_ID).0
}

pub fn associated_token_address(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
        &ATA_PROGRAM_ID,
    )
    .0
}

pub struct InitMarketAccounts<'a, 'info> {
    pub authority: &'a AccountInfo<'info>,
    pub market: &'a AccountInfo<'info>,
    pub collateral_mint: &'a AccountInfo<'info>,
    pub yes_mint: &'a AccountInfo<'info>,
    pub no_mint: &'a AccountInfo<'info>,
    pub vault: &'a AccountInfo<'info>,
    pub yes_metadata: &'a AccountInfo<'info>,
    pub no_metadata: &'a AccountInfo<'info>,
    pub token_metadata_program: &'a AccountInfo<'info>,
    pub system_program: &'a AccountInfo<'info>,
    pub token_program: &'a AccountInfo<'info>,
    pub rent: &'a AccountInfo<'info>,
    pub pm_amm_program: &'a AccountInfo<'info>,
}

pub fn initialize_market(
    a: InitMarketAccounts,
    market_id: u64,
    end_ts: i64,
    name: &str,
    initial_price_bps: u16,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = Vec::with_capacity(8 + 8 + 8 + 4 + name.len() + 2);
    data.extend_from_slice(&IX_INITIALIZE_MARKET);
    data.extend_from_slice(&market_id.to_le_bytes());
    data.extend_from_slice(&end_ts.to_le_bytes());
    data.extend_from_slice(&(name.len() as u32).to_le_bytes());
    data.extend_from_slice(name.as_bytes());
    data.extend_from_slice(&initial_price_bps.to_le_bytes());

    let ix = Instruction {
        program_id: PM_AMM_ID,
        accounts: vec![
            AccountMeta::new(a.authority.key(), true),
            AccountMeta::new(a.market.key(), false),
            AccountMeta::new_readonly(a.collateral_mint.key(), false),
            AccountMeta::new(a.yes_mint.key(), false),
            AccountMeta::new(a.no_mint.key(), false),
            AccountMeta::new(a.vault.key(), false),
            AccountMeta::new(a.yes_metadata.key(), false),
            AccountMeta::new(a.no_metadata.key(), false),
            AccountMeta::new_readonly(METAPLEX_ID, false),
            AccountMeta::new_readonly(a.system_program.key(), false),
            AccountMeta::new_readonly(TOKEN_PROGRAM_ID, false),
            AccountMeta::new_readonly(RENT_SYSVAR_ID, false),
        ],
        data,
    };
    invoke_signed(
        &ix,
        &[
            a.authority.clone(),
            a.market.clone(),
            a.collateral_mint.clone(),
            a.yes_mint.clone(),
            a.no_mint.clone(),
            a.vault.clone(),
            a.yes_metadata.clone(),
            a.no_metadata.clone(),
            a.token_metadata_program.clone(),
            a.system_program.clone(),
            a.token_program.clone(),
            a.rent.clone(),
            a.pm_amm_program.clone(),
        ],
        signer_seeds,
    )?;
    Ok(())
}

/// `yes = true` resolves YES, otherwise NO.
pub fn resolve_market<'info>(
    authority: &AccountInfo<'info>,
    market: &AccountInfo<'info>,
    pm_amm_program: &AccountInfo<'info>,
    yes: bool,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = IX_RESOLVE_MARKET.to_vec();
    data.push(if yes { 0 } else { 1 }); // Side::Yes = 0, Side::No = 1
    let ix = Instruction {
        program_id: PM_AMM_ID,
        accounts: vec![
            AccountMeta::new_readonly(authority.key(), true),
            AccountMeta::new(market.key(), false),
        ],
        data,
    };
    invoke_signed(
        &ix,
        &[authority.clone(), market.clone(), pm_amm_program.clone()],
        signer_seeds,
    )?;
    Ok(())
}

/// SPL Token `Transfer` (instruction 3) signed by a PDA owner.
pub fn token_transfer<'info>(
    token_program: &AccountInfo<'info>,
    from: &AccountInfo<'info>,
    to: &AccountInfo<'info>,
    owner: &AccountInfo<'info>,
    amount: u64,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = vec![3u8];
    data.extend_from_slice(&amount.to_le_bytes());
    let ix = Instruction {
        program_id: TOKEN_PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(from.key(), false),
            AccountMeta::new(to.key(), false),
            AccountMeta::new_readonly(owner.key(), true),
        ],
        data,
    };
    invoke_signed(
        &ix,
        &[from.clone(), to.clone(), owner.clone(), token_program.clone()],
        signer_seeds,
    )?;
    Ok(())
}

/// Read the `amount` field of an SPL token account (offset 64).
pub fn token_amount(ai: &AccountInfo) -> Result<u64> {
    let d = ai.try_borrow_data()?;
    let s = d.get(64..72).ok_or(ProgramError::InvalidAccountData)?;
    Ok(u64::from_le_bytes(s.try_into().unwrap()))
}

// ---------------------------------------------------------------- group markets

const IX_INITIALIZE_GROUP: [u8; 8] = [117, 158, 140, 184, 36, 187, 244, 215];
const IX_ATTACH_LEG: [u8; 8] = [28, 153, 111, 127, 89, 110, 164, 253];
const IX_RESOLVE_GROUP: [u8; 8] = [61, 207, 24, 75, 145, 186, 16, 118];
const IX_CANCEL_GROUP: [u8; 8] = [165, 237, 140, 189, 29, 120, 203, 131];

pub fn group_pda(group_id: u64) -> Pubkey {
    Pubkey::find_program_address(&[b"group", &group_id.to_le_bytes()], &PM_AMM_ID).0
}

pub fn initialize_group_market<'info>(
    authority: &AccountInfo<'info>,
    group: &AccountInfo<'info>,
    system_program: &AccountInfo<'info>,
    pm_amm_program: &AccountInfo<'info>,
    group_id: u64,
    end_ts: i64,
    name: &str,
    leg_count: u8,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = IX_INITIALIZE_GROUP.to_vec();
    data.extend_from_slice(&group_id.to_le_bytes());
    data.extend_from_slice(&end_ts.to_le_bytes());
    data.extend_from_slice(&(name.len() as u32).to_le_bytes());
    data.extend_from_slice(name.as_bytes());
    data.push(leg_count);
    let ix = Instruction {
        program_id: PM_AMM_ID,
        accounts: vec![
            AccountMeta::new(authority.key(), true),
            AccountMeta::new(group.key(), false),
            AccountMeta::new_readonly(system_program.key(), false),
        ],
        data,
    };
    invoke_signed(
        &ix,
        &[authority.clone(), group.clone(), system_program.clone(), pm_amm_program.clone()],
        signer_seeds,
    )?;
    Ok(())
}

/// `attach_leg_to_group`, `resolve_group` and `cancel_group_market` share the
/// (authority signer, group writable [, market writable]) shape.
fn group_ix<'info>(
    disc: [u8; 8],
    args: &[u8],
    authority: &AccountInfo<'info>,
    group: &AccountInfo<'info>,
    market: Option<&AccountInfo<'info>>,
    pm_amm_program: &AccountInfo<'info>,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = disc.to_vec();
    data.extend_from_slice(args);
    let mut accounts = vec![
        AccountMeta::new_readonly(authority.key(), true),
        AccountMeta::new(group.key(), false),
    ];
    let mut infos = vec![authority.clone(), group.clone()];
    if let Some(m) = market {
        accounts.push(AccountMeta::new(m.key(), false));
        infos.push(m.clone());
    }
    infos.push(pm_amm_program.clone());
    invoke_signed(&Instruction { program_id: PM_AMM_ID, accounts, data }, &infos, signer_seeds)?;
    Ok(())
}

pub fn attach_leg<'info>(
    authority: &AccountInfo<'info>,
    group: &AccountInfo<'info>,
    market: &AccountInfo<'info>,
    pm_amm_program: &AccountInfo<'info>,
    leg_index: u8,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    group_ix(IX_ATTACH_LEG, &[leg_index], authority, group, Some(market), pm_amm_program, signer_seeds)
}

pub fn resolve_group<'info>(
    authority: &AccountInfo<'info>,
    group: &AccountInfo<'info>,
    pm_amm_program: &AccountInfo<'info>,
    winning_leg: u8,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    group_ix(IX_RESOLVE_GROUP, &[winning_leg], authority, group, None, pm_amm_program, signer_seeds)
}

pub fn cancel_group<'info>(
    authority: &AccountInfo<'info>,
    group: &AccountInfo<'info>,
    pm_amm_program: &AccountInfo<'info>,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    group_ix(IX_CANCEL_GROUP, &[], authority, group, None, pm_amm_program, signer_seeds)
}
