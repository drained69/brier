import { PublicKey } from "@solana/web3.js";
import { createHash } from "./hash.js";

export * from "./pyth.js";
export * from "./markets.js";
export * from "./evidence.js";
export { toHex, createHash } from "./hash.js";

export const PROGRAM_ID = new PublicKey("AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC");
export const PM_AMM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const METAPLEX_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
export const PYTH_RECEIVER_ID = new PublicKey("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
/** Devnet mock USDC used by pm-AMM (6 dp). Faucet: POST https://pm-amm-devnet.vercel.app/api/faucet */
export const DEVNET_MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");

export const MICRO = 1_000_000;
export const INITIAL_NAV = 10_000 * MICRO;
export const BENCH_CASH = 255;

const u64le = (n: number | bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const u32le = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

export const configPda = () => PublicKey.findProgramAddressSync([Buffer.from("config")], PROGRAM_ID)[0];
export const thesisPda = (id: number | bigint) =>
  PublicKey.findProgramAddressSync([Buffer.from("thesis"), u64le(id)], PROGRAM_ID)[0];
/** Recorded closing prints for a thesis (`record_close`). */
export const closePda = (thesis: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("close"), thesis.toBuffer()], PROGRAM_ID)[0];
export const entryPda = (thesis: PublicKey, index: number) =>
  PublicKey.findProgramAddressSync([Buffer.from("entry"), thesis.toBuffer(), u32le(index)], PROGRAM_ID)[0];
export const deskPda = (index: number) => PublicKey.findProgramAddressSync([Buffer.from("desk"), Buffer.from([index])], PROGRAM_ID)[0];
export const arenaPda = (id: number | bigint) =>
  PublicKey.findProgramAddressSync([Buffer.from("arena"), u64le(id)], PROGRAM_ID)[0];
export const arenaAuthPda = (arena: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("arena_auth"), arena.toBuffer()], PROGRAM_ID)[0];
export const pmGroupPda = (id: number | bigint) =>
  PublicKey.findProgramAddressSync([Buffer.from("group"), u64le(id)], PM_AMM_ID)[0];
export const mktAuthPda = (thesis: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("mkt_auth"), thesis.toBuffer()], PROGRAM_ID)[0];

// pm-AMM PDAs (mirrors @pm-amm/sdk seeds)
export const pmMarketPda = (id: number | bigint) =>
  PublicKey.findProgramAddressSync([Buffer.from("market"), u64le(id)], PM_AMM_ID)[0];
export const pmYesMint = (m: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("yes_mint"), m.toBuffer()], PM_AMM_ID)[0];
export const pmNoMint = (m: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("no_mint"), m.toBuffer()], PM_AMM_ID)[0];
export const pmVault = (m: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), m.toBuffer()], PM_AMM_ID)[0];
export const metadataPda = (mint: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("metadata"), METAPLEX_ID.toBuffer(), mint.toBuffer()], METAPLEX_ID)[0];

/** pm-AMM accounts for a fresh binary market with id `marketId`. */
export function pmMarketAccounts(marketId: number | bigint, collateralMint: PublicKey) {
  const pmMarket = pmMarketPda(marketId);
  const yesMint = pmYesMint(pmMarket);
  const noMint = pmNoMint(pmMarket);
  return {
    pmMarket,
    collateralMint,
    yesMint,
    noMint,
    pmVault: pmVault(pmMarket),
    yesMetadata: metadataPda(yesMint),
    noMetadata: metadataPda(noMint),
  };
}

/** Accounts for `add_arena_leg`. */
export function arenaLegAccounts(arena: PublicKey, groupId: number | bigint, deskIndex: number, marketId: number | bigint, collateralMint: PublicKey) {
  return {
    config: configPda(),
    arena,
    desk: deskPda(deskIndex),
    arenaAuth: arenaAuthPda(arena),
    groupMarket: pmGroupPda(groupId),
    ...pmMarketAccounts(marketId, collateralMint),
  };
}

/** Accounts for `launch_market`, given a fresh pm-AMM market id. */
export function launchMarketAccounts(thesis: PublicKey, marketId: number | bigint, collateralMint: PublicKey) {
  const pmMarket = pmMarketPda(marketId);
  const yesMint = pmYesMint(pmMarket);
  const noMint = pmNoMint(pmMarket);
  return {
    config: configPda(),
    thesis,
    mktAuth: mktAuthPda(thesis),
    pmMarket,
    collateralMint,
    yesMint,
    noMint,
    pmVault: pmVault(pmMarket),
    yesMetadata: metadataPda(yesMint),
    noMetadata: metadataPda(noMint),
  };
}

/** Random 48-bit id, same scheme pm-AMM uses. */
export const randomMarketId = () => Math.floor(Math.random() * 2 ** 48);

export const fixedStr = (bytes: number[] | Uint8Array) => {
  const b = Buffer.from(bytes);
  const end = b.indexOf(0);
  return b.subarray(0, end === -1 ? b.length : end).toString("utf8");
};

/** Canonical memo hashing: sha256 of the exact JSON string served at the memo URI. */
export const memoHash = (json: string): number[] => Array.from(createHash(json));

export const THESIS_STATUS = ["Drafting", "Live", "Settled"] as const;
export const statusName = (s: Record<string, unknown>) => Object.keys(s)[0];

export const usd = (micro: number | bigint | { toString(): string }) => Number(micro.toString()) / MICRO;

/** Book math, mirrors programs/thesis_desk/src/math.rs */
export function markBook(
  cash: number,
  legs: { market: number; qty: number; entryPrice: number }[],
  priceOf: (market: number) => number | undefined,
) {
  let nav = cash;
  let gross = 0;
  const marked = legs.map((l) => {
    const p = priceOf(l.market) ?? l.entryPrice;
    const pnl = (l.qty * (p - l.entryPrice)) / MICRO;
    const notional = (Math.abs(l.qty) * p) / MICRO;
    nav += pnl;
    gross += notional;
    return { ...l, price: p, pnl, notional };
  });
  return { nav, gross, legs: marked };
}
/** Copy math, mirrors math.rs (`copy_fee`, `copy_value`); amounts in micro-USD. */
export const COPY_FEE_BPS = 5;
export const MIN_COPY_USD = 10;
export const MAX_COPY_USD = 1_000_000;
export const copyFee = (amount: number, gross: number, nav: number) => (nav <= 0 || amount <= 0 ? 0 : (amount * gross * COPY_FEE_BPS) / (nav * 10_000));
export const copyValue = (net: number, entryNav: number, navNow: number) => (entryNav <= 0 || navNow <= 0 ? 0 : (net * navNow) / entryNav);

export * from "./program.js";
export * from "./copy.js";
export * from "./anchor.js";
export * from "./pm.js";
export * from "./pmtrade.js";
export * from "./analytics.js";
export * from "./coingecko.js";
