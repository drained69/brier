import { test } from "node:test";
import assert from "node:assert/strict";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { createRequire } from "node:module";
import { encodePriceUpdate, onchainPrices, sponsoredPriceAccount } from "../packages/client/src/index.ts";

const SOL = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const BTC = "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";

test("sponsored account address matches Pyth's own SDK", () => {
  const { PythSolanaReceiver } = createRequire(import.meta.url)("../agent/node_modules/@pythnetwork/pyth-solana-receiver") as typeof import("@pythnetwork/pyth-solana-receiver");
  const r = new PythSolanaReceiver({ connection: new Connection("http://127.0.0.1:1"), wallet: { publicKey: Keypair.generate().publicKey } as never });
  for (const f of [SOL, BTC]) assert.ok(sponsoredPriceAccount(f).equals(r.getPriceFeedAccountAddress(0, "0x" + f)));
});

test("onchainPrices decodes price, publish and previous publish times; skips missing feeds", async () => {
  const data = encodePriceUpdate({ feedId: SOL, price: 6_045_000_000n, conf: 1_000_000n, exponent: -8, publishTime: 1_900_000_010, prevPublishTime: 1_900_000_005 });
  const conn = {
    async getMultipleAccountsInfo(keys: PublicKey[]) {
      return keys.map((k) => (k.equals(sponsoredPriceAccount(SOL)) ? { data } : null));
    },
  };
  const m = await onchainPrices(conn, [SOL, "0x" + SOL, BTC]);
  assert.equal(m.size, 1, "deduplicated, missing BTC omitted");
  const p = m.get(SOL)!;
  assert.equal(p.usd, 60.45);
  assert.equal(p.publishTime, 1_900_000_010);
  assert.equal(p.prevPublishTime, 1_900_000_005);
  assert.ok(p.account.equals(sponsoredPriceAccount(SOL)));
});
