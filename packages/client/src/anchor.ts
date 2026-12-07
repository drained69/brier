// @anchor-lang/core ships CJS as "main" with no "exports" map, so Node's ESM
// loader can't see some named exports (e.g. BN). Re-export via the default
// (module.exports) object so this works in Node ESM, tsx and bundlers alike.
import * as anchorNs from "@anchor-lang/core";
const DEFAULT = "default";
const anchor = ((anchorNs as unknown as Record<string, typeof anchorNs | undefined>)[DEFAULT] ?? anchorNs) as typeof anchorNs;
export const { BN, AnchorProvider, Program, Wallet, BorshCoder, EventParser } = anchor;
export type BN = InstanceType<typeof anchorNs.BN>;
export type AnchorProvider = anchorNs.AnchorProvider;
export type Program<T extends anchorNs.Idl = anchorNs.Idl> = anchorNs.Program<T>;
export type Wallet = anchorNs.Wallet;
export type Idl = anchorNs.Idl;
