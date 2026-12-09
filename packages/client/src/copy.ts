/**
 * Copy trading. A copy follows a desk's book in proportion: its value is
 * `net * book NAV now / book NAV at entry` (programs/thesis_desk `copy_book` /
 * `close_copy`). These helpers build the instructions with fresh Pyth prices
 * from the sponsored on-chain accounts and read copies back by PDA (no
 * getProgramAccounts needed).
 */
import { ComputeBudgetProgram, PublicKey, type Connection, type TransactionInstruction } from "@solana/web3.js";
import { BN, type Program } from "./anchor.js";
import type { ThesisDesk } from "./idl/thesis_desk_types.js";
import { normFeedId, onchainPrices } from "./pyth.js";
import { toHex } from "./hash.js";

const PROGRAM_ID = new PublicKey("AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC");
const u32le = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const pda = (...seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
const configPda = () => pda(Buffer.from("config"));
/** Per-book copier index, one copy position, one copier's record. */
export const copyBookPda = (thesis: PublicKey) => pda(Buffer.from("copybook"), thesis.toBuffer());
export const copyPositionPda = (thesis: PublicKey, index: number) => pda(Buffer.from("copy"), thesis.toBuffer(), u32le(index));
export const copierPda = (owner: PublicKey) => pda(Buffer.from("copier"), owner.toBuffer());

/** The program rejects prices older than 30s; leave room for the transaction to land. */
export const COPY_PRICE_MAX_AGE = 25;

type DeskProgram = Program<ThesisDesk>;
export type CopyPositionAcc = Awaited<ReturnType<DeskProgram["account"]["copyPosition"]["fetch"]>>;
export type CopyBookAcc = Awaited<ReturnType<DeskProgram["account"]["copyBook"]["fetch"]>>;
export type CopierAcc = Awaited<ReturnType<DeskProgram["account"]["copier"]["fetch"]>>;

/**
 * Fresh sponsored Pyth price accounts for every leg of a thesis, or a plain-words error.
 * Devnet's sponsored accounts update every ~5-35 s, so by default this waits up to
 * `waitMs` for a fresh print instead of failing on the first stale read.
 */
export async function legPriceAccounts(program: DeskProgram, connection: Connection, thesis: PublicKey, waitMs = 15_000): Promise<PublicKey[]> {
  const [t, cfg] = await Promise.all([program.account.thesis.fetch(thesis), program.account.config.fetch(configPda())]);
  const legs = t.legs.slice(0, t.legCount);
  if (!legs.length) return [];
  const feeds = legs.map((l) => normFeedId(toHex(cfg.markets[l.market].feedId)));
  const sym = (i: number) => Buffer.from(cfg.markets[legs[i].market].symbol).toString().replace(/\0+$/, "");
  const deadline = Date.now() + waitMs;
  for (;;) {
    const prices = await onchainPrices(connection, feeds);
    const now = Math.floor(Date.now() / 1000);
    const missing = feeds.findIndex((f) => !prices.get(f));
    if (missing >= 0) throw new Error(`No on-chain Pyth price for ${sym(missing)}, so the book can't be marked right now.`);
    const stale = feeds.findIndex((f) => now - prices.get(f)!.publishTime > COPY_PRICE_MAX_AGE);
    if (stale < 0) return feeds.map((f) => prices.get(f)!.account);
    if (Date.now() >= deadline) {
      const age = now - prices.get(feeds[stale])!.publishTime;
      throw new Error(`The on-chain Pyth price for ${sym(stale)} is ${age}s old (max ${COPY_PRICE_MAX_AGE}s). Try again in a few seconds.`);
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
}

/** Instructions to copy `thesis` with `sizeUsd` paper USD. */
export async function copyBookIxs(program: DeskProgram, connection: Connection, thesis: PublicKey, owner: PublicKey, sizeUsd: number): Promise<TransactionInstruction[]> {
  const [book, accs] = await Promise.all([program.account.copyBook.fetchNullable(copyBookPda(thesis)), legPriceAccounts(program, connection, thesis)]);
  const index = book?.count ?? 0;
  const ix = await program.methods
    .copyBook(new BN(Math.round(sizeUsd * 1e6)))
    .accountsPartial({ owner, config: configPda(), thesis, copybook: copyBookPda(thesis), position: copyPositionPda(thesis, index), copier: copierPda(owner) })
    .remainingAccounts(accs.map((pubkey) => ({ pubkey, isSigner: false, isWritable: false })))
    .instruction();
  return [ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 }), ix];
}

/** Instructions to close copy `index` of `thesis`. Live book: owner only, at fresh marks. Settled: anyone. */
export async function closeCopyIxs(program: DeskProgram, connection: Connection, thesis: PublicKey, index: number, signer: PublicKey): Promise<TransactionInstruction[]> {
  const [t, pos] = await Promise.all([program.account.thesis.fetch(thesis), program.account.copyPosition.fetch(copyPositionPda(thesis, index))]);
  const settled = Object.keys(t.status)[0] === "settled";
  const accs = settled ? [] : await legPriceAccounts(program, connection, thesis);
  const ix = await program.methods
    .closeCopy()
    .accountsPartial({ signer, config: configPda(), thesis, copybook: copyBookPda(thesis), position: copyPositionPda(thesis, index), copier: copierPda(pos.owner) })
    .remainingAccounts(accs.map((pubkey) => ({ pubkey, isSigner: false, isWritable: false })))
    .instruction();
  return [ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 }), ix];
}

/** Every copy of a thesis (newest first), read by PDA. Pass `known` to reuse an already-fetched copy book. */
export async function fetchCopies(program: DeskProgram, thesis: PublicKey, limit = 200, known?: CopyBookAcc | null) {
  const book = known === undefined ? await program.account.copyBook.fetchNullable(copyBookPda(thesis)) : known;
  if (!book || book.count === 0) return { book, copies: [] as { pk: PublicKey; c: CopyPositionAcc }[] };
  const from = Math.max(0, book.count - limit);
  const keys = Array.from({ length: book.count - from }, (_, i) => copyPositionPda(thesis, book.count - 1 - i));
  const copies: { pk: PublicKey; c: CopyPositionAcc }[] = [];
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    (await program.account.copyPosition.fetchMultiple(chunk)).forEach((c, j) => c && copies.push({ pk: chunk[j], c }));
  }
  return { book, copies };
}
