/**
 * Throttled, resumable program-buffer upload for rate-limited RPCs.
 *
 *   RPC_URL=https://api.devnet.solana.com npx tsx scripts/upload-buffer.ts
 *   solana program deploy -u <rpc> --buffer .deploy/buffer-<cluster>.json --program-id target/deploy/thesis_desk-keypair.json
 *
 * The CLI fires hundreds of write transactions at once, which public RPCs
 * reject. This sends them at a steady rate, re-reads the buffer, and only
 * re-sends chunks whose on-chain bytes don't match yet.
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  ComputeBudgetProgram,
} from "@solana/web3.js";

const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const HEADER = 37; // UpgradeableLoaderState::Buffer { authority: Option<Pubkey> }
const CHUNK = 950;
const RATE_PER_SEC = Number(process.env.RATE ?? 3);

const rpc = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const cluster = process.env.CLUSTER ?? "devnet";
const conn = new Connection(rpc, "confirmed");
const load = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p.replace(/^~/, homedir()), "utf8"))));
const payer = load(process.env.KEYPAIR ?? "~/.config/solana/id.json");
const program = readFileSync(process.env.SO ?? "target/deploy/thesis_desk.so");
const bufferPath = `.deploy/buffer-${cluster}.json`;

mkdirSync(".deploy", { recursive: true });
let buffer: Keypair;
if (existsSync(bufferPath)) buffer = load(bufferPath);
else {
  buffer = Keypair.generate();
  writeFileSync(bufferPath, JSON.stringify(Array.from(buffer.secretKey)));
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One blockhash per ~20s instead of one RPC call per transaction.
let bh = { hash: "", at: 0 };
async function blockhash() {
  if (Date.now() - bh.at > 20_000) bh = { hash: (await retry(() => conn.getLatestBlockhash())).blockhash, at: Date.now() };
  return bh.hash;
}
async function retry<T>(f: () => Promise<T>, n = 10): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (i >= n) throw e;
      await sleep(2000 * (i + 1));
    }
  }
}

async function sendRetry(ixs: TransactionInstruction[], signers: Keypair[], label: string) {
  for (let i = 0; i < 8; i++) {
    try {
      const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 20_000 }), ...ixs);
      tx.feePayer = payer.publicKey;
      tx.recentBlockhash = await blockhash();
      tx.sign(...signers);
      return await conn.sendRawTransaction(tx.serialize(), { skipPreflight: true, maxRetries: 3 });
    } catch (e) {
      await sleep(1000 * (i + 1));
      if (i === 7) throw new Error(`${label}: ${(e as Error).message}`);
    }
  }
}

const size = HEADER + program.length;
let info = await retry(() => conn.getAccountInfo(buffer.publicKey));
if (info && info.data.length !== size) {
  throw new Error(`existing buffer ${buffer.publicKey} has size ${info.data.length}, need ${size}. Close it: solana program close ${buffer.publicKey}`);
}
if (!info) {
  const lamports = await conn.getMinimumBalanceForRentExemption(size);
  console.log(`creating buffer ${buffer.publicKey} (${size} bytes, ${(lamports / 1e9).toFixed(3)} SOL)`);
  await sendRetry(
    [
      SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: buffer.publicKey, lamports, space: size, programId: LOADER }),
      new TransactionInstruction({
        programId: LOADER,
        keys: [
          { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
          { pubkey: payer.publicKey, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([0, 0, 0, 0]), // InitializeBuffer
      }),
    ],
    [payer, buffer],
    "create",
  );
  for (let i = 0; i < 30 && !(info = await retry(() => conn.getAccountInfo(buffer.publicKey))); i++) await sleep(1000);
  if (!info) throw new Error("buffer creation did not land");
}

const writeIx = (offset: number, bytes: Buffer) => {
  const data = Buffer.alloc(4 + 4 + 8 + bytes.length);
  data.writeUInt32LE(1, 0); // Write
  data.writeUInt32LE(offset, 4);
  data.writeBigUInt64LE(BigInt(bytes.length), 8);
  bytes.copy(data, 16);
  return new TransactionInstruction({
    programId: LOADER,
    keys: [
      { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
      { pubkey: payer.publicKey, isSigner: true, isWritable: false },
    ],
    data,
  });
};

const chunks = Math.ceil(program.length / CHUNK);
for (let pass = 1; pass <= 10; pass++) {
  const onchain = (await retry(() => conn.getAccountInfo(buffer.publicKey)))!.data;
  const todo: number[] = [];
  for (let c = 0; c < chunks; c++) {
    const a = program.subarray(c * CHUNK, (c + 1) * CHUNK);
    const b = onchain.subarray(HEADER + c * CHUNK, HEADER + c * CHUNK + a.length);
    if (!a.equals(b)) todo.push(c);
  }
  console.log(`pass ${pass}: ${chunks - todo.length}/${chunks} chunks verified, sending ${todo.length}`);
  if (todo.length === 0) {
    console.log(`buffer complete: ${buffer.publicKey}\nnext: solana program deploy -u ${rpc} --buffer ${bufferPath} --program-id target/deploy/thesis_desk-keypair.json`);
    process.exit(0);
  }
  for (const c of todo) {
    void sendRetry([writeIx(c * CHUNK, program.subarray(c * CHUNK, (c + 1) * CHUNK))], [payer], `chunk ${c}`).catch((e) => console.log(e.message));
    await sleep(1000 / RATE_PER_SEC);
  }
  await sleep(15_000); // let the last writes confirm before verifying
}
throw new Error("buffer still incomplete after 10 passes");
