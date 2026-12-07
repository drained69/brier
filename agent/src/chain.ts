import { Connection, Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { HermesClient } from "@pythnetwork/hermes-client";
import { PythSolanaReceiver } from "@pythnetwork/pyth-solana-receiver";
import {
  AnchorProvider,
  BN,
  Wallet,
  configPda,
  deskPda,
  entryPda,
  fixedStr,
  getProgram,
  normFeedId,
  type Program,
  type ThesisDesk,
} from "@thesis-desk/client";
import { env } from "./env.js";

export type DeskProgram = Program<ThesisDesk>;
export type ConfigAccount = Awaited<ReturnType<DeskProgram["account"]["config"]["fetch"]>>;
export type ThesisAccount = Awaited<ReturnType<DeskProgram["account"]["thesis"]["fetch"]>>;
export type DeskAccount = Awaited<ReturnType<DeskProgram["account"]["desk"]["fetch"]>>;
export type ArenaAccount = Awaited<ReturnType<DeskProgram["account"]["arena"]["fetch"]>>;

export interface MarketInfo {
  index: number;
  symbol: string;
  feedId: string;
  maxLeverageBps: number;
  active: boolean;
}

export class Chain {
  readonly connection: Connection;
  readonly provider: AnchorProvider;
  readonly program: DeskProgram;
  readonly hermes: HermesClient;
  readonly receiver: PythSolanaReceiver;

  constructor(readonly signer: Keypair) {
    this.connection = new Connection(env.rpcUrl, "confirmed");
    const wallet = new Wallet(signer);
    this.provider = new AnchorProvider(this.connection, wallet, { commitment: "confirmed" });
    this.program = getProgram(this.provider);
    this.hermes = new HermesClient(env.hermesUrl);
    // pyth-solana-receiver types its wallet against @coral-xyz/anchor; shapes match.
    this.receiver = new PythSolanaReceiver({ connection: this.connection, wallet: wallet as never });
  }

  async config() {
    return this.program.account.config.fetch(configPda());
  }

  markets(cfg: ConfigAccount): MarketInfo[] {
    return cfg.markets.slice(0, cfg.marketCount).map((m, index) => ({
      index,
      symbol: fixedStr(m.symbol),
      feedId: Buffer.from(m.feedId).toString("hex"),
      maxLeverageBps: m.maxLeverageBps,
      active: m.active,
    }));
  }

  async desks(count: number): Promise<DeskAccount[]> {
    const pdas = Array.from({ length: count }, (_, i) => deskPda(i));
    const accs = await this.program.account.desk.fetchMultiple(pdas);
    return accs.map((a, i) => {
      if (!a) throw new Error(`desk ${i} missing`);
      return a;
    });
  }

  async theses() {
    return this.program.account.thesis.all();
  }

  async entry(thesis: PublicKey, index: number) {
    return this.program.account.journalEntry.fetchNullable(entryPda(thesis, index));
  }

  /** Latest Hermes prices (parsed), keyed by normalized feed id. */
  async latestPrices(feedIds: string[]) {
    const r = await this.hermes.getLatestPriceUpdates(feedIds.map((f) => "0x" + normFeedId(f)), { parsed: true, encoding: "base64" });
    const out = new Map<string, { usd: number; publishTime: number }>();
    for (const p of r.parsed ?? []) {
      out.set(normFeedId(p.id), { usd: Number(p.price.price) * 10 ** p.price.expo, publishTime: p.price.publish_time });
    }
    return { prices: out, updateData: r.binary.data };
  }

  /**
   * Post Wormhole-verified price updates, run `build(priceAccountFor)` in the
   * same bundle, then close the ephemeral price accounts to reclaim rent.
   */
  async withPostedPrices(
    updateData: string[],
    build: (priceAccount: (feedId: string) => PublicKey) => Promise<TransactionInstruction[]>,
  ): Promise<string[]> {
    const builder = this.receiver.newTransactionBuilder({ closeUpdateAccounts: true });
    await builder.addPostPriceUpdates(updateData);
    await builder.addPriceConsumerInstructions(async (get) => {
      const ixs = await build((feedId) => get("0x" + normFeedId(feedId)));
      return ixs.map((instruction) => ({ instruction, signers: [] }));
    });
    const txs = await builder.buildVersionedTransactions({ computeUnitPriceMicroLamports: env.priorityMicroLamports, tightComputeBudget: true });
    return this.receiver.provider.sendAll(txs, { skipPreflight: true });
  }

  async priceUpdatesAt(publishTime: number, feedIds: string[]) {
    const r = await this.hermes.getPriceUpdatesAtTimestamp(publishTime, feedIds.map((f) => "0x" + normFeedId(f)), {
      parsed: true,
      encoding: "base64",
    });
    return r;
  }
}

export const bn = (n: number | bigint) => new BN(n.toString());
export const roMeta = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
