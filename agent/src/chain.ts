import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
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
  onchainPrices,
  thesisPda,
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
    this.connection = new Connection(env.rpcUrl, { commitment: "confirmed", wsEndpoint: env.wsUrl });
    const wallet = new Wallet(signer);
    this.provider = new AnchorProvider(this.connection, wallet, { commitment: "confirmed" });
    this.program = getProgram(this.provider);
    // Pyth's Aug 2026 upgrade gates Hermes price updates behind an API key (Bearer).
    this.hermes = new HermesClient(env.hermesUrl, env.pythApiKey ? { headers: { Authorization: `Bearer ${env.pythApiKey}` } } : {});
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

  /** Every thesis, enumerated by PDA from the config counter. Avoids getProgramAccounts,
   * which many RPC plans (e.g. Alchemy free tier) don't serve. */
  async theses() {
    const count = (await this.config()).thesisCount.toNumber();
    const pdas = Array.from({ length: count }, (_, i) => thesisPda(i));
    const out: { publicKey: PublicKey; account: Awaited<ReturnType<DeskProgram["account"]["thesis"]["fetch"]>> }[] = [];
    for (let i = 0; i < pdas.length; i += 100) {
      const chunk = pdas.slice(i, i + 100);
      const accs = await this.program.account.thesis.fetchMultiple(chunk);
      accs.forEach((a, j) => a && out.push({ publicKey: chunk[j], account: a }));
    }
    return out;
  }

  async entry(thesis: PublicKey, index: number) {
    return this.program.account.journalEntry.fetchNullable(entryPda(thesis, index));
  }

  /** Price source: Hermes (needs PYTH_API_KEY since Pyth's Aug 2026 upgrade) or Pyth's sponsored on-chain accounts. */
  get priceSource(): "hermes" | "onchain" {
    return env.pythApiKey ? "hermes" : "onchain";
  }

  /** Latest prices keyed by normalized feed id. */
  async latestPrices(feedIds: string[]): Promise<{ prices: Map<string, { usd: number; publishTime: number }> }> {
    if (this.priceSource === "onchain") return { prices: await onchainPrices(this.connection, feedIds) };
    const r = await this.hermes.getLatestPriceUpdates(feedIds.map((f) => "0x" + normFeedId(f)), { parsed: true, encoding: "base64" });
    const out = new Map<string, { usd: number; publishTime: number }>();
    for (const p of r.parsed ?? []) out.set(normFeedId(p.id), { usd: Number(p.price.price) * 10 ** p.price.expo, publishTime: p.price.publish_time });
    return { prices: out };
  }

  /**
   * Run `build(priceAccountFor)` with fresh prices for `feedIds`.
   * - onchain: pass Pyth's sponsored accounts straight to the program (no posting, no key).
   * - hermes: post Wormhole-verified updates in the same bundle, then close them.
   */
  async withPrices(
    feedIds: string[],
    build: (priceAccount: (feedId: string) => PublicKey) => Promise<TransactionInstruction[]>,
  ): Promise<string[]> {
    if (this.priceSource === "onchain") {
      const now = Math.floor(Date.now() / 1000);
      const prices = await onchainPrices(this.connection, feedIds);
      const stale = feedIds.filter((f) => {
        const p = prices.get(normFeedId(f));
        return !p || now - p.publishTime > 25;
      });
      if (stale.length) throw new Error(`StalePrice: no fresh on-chain Pyth price for ${stale.length} feed(s)`);
      const ixs = await build((feedId) => prices.get(normFeedId(feedId))!.account);
      return [await this.send(ixs)];
    }
    const r = await this.hermes.getLatestPriceUpdates(feedIds.map((f) => "0x" + normFeedId(f)), { encoding: "base64" });
    return this.postAndRun(r.binary.data, build);
  }

  /**
   * Settlement needs, per feed, the FIRST print at/after `endTs`.
   * - hermes: fetched historically, so it can run any time later.
   * - onchain: only while the sponsored account still holds that first print
   *   (it is overwritten every few seconds), so keepers must be quick.
   * Returns "ready" and runs, "wait" (not yet printed), or "missed".
   */
  async settleWithFirstPrints(
    endTs: number,
    feedIds: string[],
    build: (priceAccount: (feedId: string) => PublicKey) => Promise<TransactionInstruction[]>,
  ): Promise<"ready" | "wait" | "missed"> {
    if (this.priceSource === "hermes") {
      const r = await this.hermes.getPriceUpdatesAtTimestamp(endTs, feedIds.map((f) => "0x" + normFeedId(f)), { parsed: true, encoding: "base64" });
      const parsed = r.parsed ?? [];
      if (parsed.length < feedIds.length || parsed.some((q) => q.price.publish_time < endTs)) return "wait";
      await this.postAndRun(r.binary.data, build);
      return "ready";
    }
    const prices = await onchainPrices(this.connection, feedIds);
    const all = feedIds.map((f) => prices.get(normFeedId(f)));
    if (all.some((p) => !p || p.publishTime < endTs)) return "wait";
    if (all.some((p) => p!.prevPublishTime >= endTs)) return "missed";
    await this.send(await build((feedId) => prices.get(normFeedId(feedId))!.account));
    return "ready";
  }

  private async send(ixs: TransactionInstruction[]) {
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: env.priorityMicroLamports }),
      ...ixs,
    );
    return this.provider.sendAndConfirm(tx);
  }

  private async postAndRun(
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
}

export const bn = (n: number | bigint) => new BN(n.toString());
export const roMeta = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
