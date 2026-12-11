import { Connection, PublicKey } from "@solana/web3.js";
import { AnchorProvider, getProgram, pmYesPrice, fixedStr, thesisPda } from "@thesis-desk/client";
import { PmAmmClient } from "@pm-amm/sdk";

export const RPC = process.env.RPC_URL ?? process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER ?? "devnet";
export const COLLATERAL = new PublicKey(process.env.NEXT_PUBLIC_COLLATERAL_MINT ?? "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const PM_AMM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
/** CAIP-2 chain ids for Solana Actions. */
export const CHAIN_ID = CLUSTER === "mainnet-beta" ? "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" : "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

export const ACTIONS_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": CHAIN_ID,
};

const readonlyWallet = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("read-only");
  },
  signAllTransactions: async () => {
    throw new Error("read-only");
  },
};

export function serverClients() {
  const connection = new Connection(RPC, "confirmed");
  const program = getProgram(new AnchorProvider(connection, readonlyWallet as never, { commitment: "confirmed" }));
  const pm = PmAmmClient.readOnly(connection, PM_AMM, COLLATERAL);
  return { connection, program, pm };
}

/** Thesis + its market price, for Blinks and share images. */
/** Thrown when a Blink asks for a thesis id that doesn't exist (or isn't a valid id). */
export class ThesisNotFound extends Error {}

export async function loadThesisCard(id: number) {
  const { program, pm } = serverClients();
  if (!Number.isSafeInteger(id) || id < 0) throw new ThesisNotFound("That isn't a valid thesis id.");
  const pk = thesisPda(id);
  const t = await program.account.thesis.fetchNullable(pk);
  if (!t) throw new ThesisNotFound(`There's no thesis #${id} on-chain yet.`);
  const hasMarket = !t.pmMarket.equals(PublicKey.default);
  const market = hasMarket ? await pm.fetchMarket(t.pmMarket) : null;
  const yes = market ? pmYesPrice(market) : null;
  const params = t.params as { targetExcessBps: number; benchmarkMarket: number; endTs: { toNumber(): number } };
  const cfg = await program.account.config.fetch((await import("@thesis-desk/client")).configPda());
  const bench = params.benchmarkMarket === 255 ? "cash" : fixedStr(cfg.markets[params.benchmarkMarket].symbol);
  return {
    pk,
    t,
    market,
    yes,
    title: fixedStr(t.title),
    prompt: fixedStr(t.prompt),
    bench,
    targetPct: params.targetExcessBps / 100,
    endTs: params.endTs.toNumber(),
    status: Object.keys(t.status)[0] as "drafting" | "live" | "settled",
    excessPct: Number(t.excessBps.toString()) / 100,
    outcome: t.outcome,
  };
}
