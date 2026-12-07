/** Pyth PriceUpdateV2 encode/decode (matches programs/thesis_desk/src/pyth.rs). */
import { PublicKey } from "@solana/web3.js";

/** Pyth push oracle: keeps sponsored PriceUpdateV2 accounts fresh on-chain (no API key needed). */
export const PYTH_PUSH_ORACLE_ID = new PublicKey("pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT");

/** Address of the sponsored on-chain price account for a feed (shard 0). */
export function sponsoredPriceAccount(feedId: string, shard = 0): PublicKey {
  const s = Buffer.alloc(2);
  s.writeUInt16LE(shard);
  return PublicKey.findProgramAddressSync([s, Buffer.from(feedId.replace(/^0x/, ""), "hex")], PYTH_PUSH_ORACLE_ID)[0];
}

export const PRICE_UPDATE_V2_DISC = [34, 241, 35, 99, 157, 126, 244, 205];
export const PRICE_UPDATE_V2_SIZE = 134;

export const HERMES_URL = "https://hermes.pyth.network";

export interface PriceMessage {
  feedId: string; // hex, no 0x
  price: bigint;
  conf: bigint;
  exponent: number;
  publishTime: number;
  prevPublishTime?: number;
}

export const normFeedId = (id: string) => id.replace(/^0x/, "").toLowerCase();

/** Build raw PriceUpdateV2 account data (Full verification). Used by tests. */
export function encodePriceUpdate(m: PriceMessage, writeAuthority = new Uint8Array(32)): Buffer {
  const b = Buffer.alloc(PRICE_UPDATE_V2_SIZE);
  let o = 0;
  Buffer.from(PRICE_UPDATE_V2_DISC).copy(b, o); o += 8;
  Buffer.from(writeAuthority).copy(b, o); o += 32;
  b.writeUInt8(1, o); o += 1; // VerificationLevel::Full
  Buffer.from(normFeedId(m.feedId), "hex").copy(b, o); o += 32;
  b.writeBigInt64LE(m.price, o); o += 8;
  b.writeBigUInt64LE(m.conf, o); o += 8;
  b.writeInt32LE(m.exponent, o); o += 4;
  b.writeBigInt64LE(BigInt(m.publishTime), o); o += 8;
  b.writeBigInt64LE(BigInt(m.prevPublishTime ?? m.publishTime - 1), o); o += 8; // prev_publish_time
  b.writeBigInt64LE(m.price, o); o += 8; // ema_price
  b.writeBigUInt64LE(m.conf, o); o += 8; // ema_conf
  b.writeBigUInt64LE(0n, o); // posted_slot
  return b;
}

export function decodePriceUpdate(data: Uint8Array): PriceMessage & { micro: number } {
  const b = Buffer.from(data);
  let o = 8 + 32;
  const level = b.readUInt8(o);
  o += level === 0 ? 2 : 1;
  const feedId = b.subarray(o, o + 32).toString("hex"); o += 32;
  const price = b.readBigInt64LE(o); o += 8;
  const conf = b.readBigUInt64LE(o); o += 8;
  const exponent = b.readInt32LE(o); o += 4;
  const publishTime = Number(b.readBigInt64LE(o)); o += 8;
  const prevPublishTime = Number(b.readBigInt64LE(o));
  return { feedId, price, conf, exponent, publishTime, prevPublishTime, micro: toMicro(price, exponent) };
}

export function toMicro(price: bigint, exponent: number): number {
  const shift = 6 + exponent;
  return Number(shift >= 0 ? price * 10n ** BigInt(shift) : price / 10n ** BigInt(-shift));
}

/** Latest prices for display (no on-chain posting). Returns feedId -> USD. */
export async function hermesLatest(feedIds: string[], hermes = HERMES_URL): Promise<Map<string, { usd: number; publishTime: number }>> {
  const q = feedIds.map((f) => `ids[]=${normFeedId(f)}`).join("&");
  const r = await fetch(`${hermes}/v2/updates/price/latest?${q}&parsed=true&encoding=base64`);
  if (!r.ok) throw new Error(`hermes ${r.status}`);
  const j = (await r.json()) as { parsed: { id: string; price: { price: string; expo: number; publish_time: number } }[] };
  const out = new Map<string, { usd: number; publishTime: number }>();
  for (const p of j.parsed ?? []) {
    out.set(normFeedId(p.id), { usd: Number(p.price.price) * 10 ** p.price.expo, publishTime: p.price.publish_time });
  }
  return out;
}

export interface OnchainPrice {
  usd: number;
  publishTime: number;
  prevPublishTime: number;
  account: PublicKey;
}

/** Read Pyth's sponsored on-chain price accounts (one RPC call). Missing feeds are omitted. */
export async function onchainPrices(
  connection: { getMultipleAccountsInfo(keys: PublicKey[]): Promise<({ data: Uint8Array } | null)[]> },
  feedIds: string[],
): Promise<Map<string, OnchainPrice>> {
  const ids = [...new Set(feedIds.map(normFeedId))];
  const keys = ids.map((f) => sponsoredPriceAccount(f));
  const infos = await connection.getMultipleAccountsInfo(keys);
  const out = new Map<string, OnchainPrice>();
  infos.forEach((info, i) => {
    if (!info || info.data.length < PRICE_UPDATE_V2_SIZE - 1) return;
    try {
      const d = decodePriceUpdate(info.data);
      out.set(ids[i], { usd: d.micro / 1e6, publishTime: d.publishTime, prevPublishTime: d.prevPublishTime ?? 0, account: keys[i] });
    } catch {
      /* not a price account */
    }
  });
  return out;
}
