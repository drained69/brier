import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { PM_PROTOCOL_DAO, explainTxError, pmBuyIxs, pmYesPrice, type PmLike } from "../packages/client/src/index.ts";

const PM_LOG = "Program log: AnchorError thrown in programs/pm_amm/src/instructions/swap.rs:171. Error Code: SlippageExceeded. Error Number: 6007. Error Message: Slippage tolerance exceeded.";

test("explainTxError: pm-AMM slippage, wallet rejection, fees, balances", () => {
  assert.match(explainTxError({ InstructionError: [3, { Custom: 6007 }] }, [PM_LOG, "Program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y failed: custom program error: 0x1777"]), /price moved/);
  assert.equal(explainTxError(new Error("WalletSignTransactionError: User rejected the request.")), "Cancelled in your wallet.");
  assert.match(explainTxError("Transfer: insufficient lamports 100, need 2039280"), /Not enough SOL/);
  assert.match(explainTxError({ InstructionError: [4, { Custom: 1 }] }, ["Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA failed: custom program error: 0x1"]), /Not enough tokens/);
  // a non-pm-AMM Anchor error keeps its own message even if its code collides with a pm-AMM code
  assert.equal(explainTxError({}, ["Program log: AnchorError occurred. Error Code: ThesisNotEnded. Error Number: 6007. Error Message: Thesis has not ended."]), "Thesis has not ended.");
});

test("pmBuyIxs: idempotent ATAs (user, DAO, creator) and the swap carries min-output", async () => {
  const signer = Keypair.generate().publicKey, market = Keypair.generate().publicKey, collateral = Keypair.generate().publicKey, auth = Keypair.generate().publicKey;
  let seen: { minOutput: number; direction: string } | undefined;
  const pm: PmLike = {
    yesMint: () => Keypair.generate().publicKey,
    noMint: () => Keypair.generate().publicKey,
    ix: { swap: async (p) => ((seen = p), new TransactionInstruction({ programId: PublicKey.default, keys: [], data: Buffer.alloc(0) })) },
    program: { coder: { accounts: { decode: () => ({}) } } },
  };
  const ixs = await pmBuyIxs(pm, { market, signer, side: "no", amountIn: 10e6, collateral, creatorAuthority: auth }, 15_691_985 * 0.98);
  assert.equal(ixs.length, 7); // CU + 3 user ATAs + DAO ATA + creator ATA + swap
  assert.equal(seen?.direction, "usdcToNo");
  assert.equal(seen?.minOutput, Math.floor(15_691_985 * 0.98));
  assert.ok(ixs.some((ix) => ix.keys.some((k) => k.pubkey.equals(PM_PROTOCOL_DAO))));
  assert.ok(ixs.every((ix, i) => i === 0 || i === ixs.length - 1 || ix.data[0] === 1), "ATA creates are idempotent");
});

test("pmYesPrice reads u128 BN fields without the base-10 path", () => {
  const BNlike = (h: string) => ({ toString: (b?: number) => (b === 16 ? h : "1NaN") });
  const m = { reserveYes: BNlike("100"), reserveNo: BNlike("100"), lZero: BNlike("10"), lastAccrualTs: BNlike("0"), endTs: BNlike("64"), resolved: false, winningSide: 0 };
  assert.ok(Math.abs(pmYesPrice(m) - 0.5) < 1e-9);
});

test("explainTxError: unfunded fee payer and empty errors get plain messages", () => {
  assert.match(explainTxError(new Error("Simulation failed: InvalidAccountForFee")), /Not enough SOL/);
  assert.match(explainTxError({ err: "AccountNotFound" }), /Not enough SOL/);
  assert.equal(explainTxError(new Error("")), "Something went wrong talking to Solana. Try again in a moment.");
  assert.equal(explainTxError({}), "Something went wrong talking to Solana. Try again in a moment.");
});
