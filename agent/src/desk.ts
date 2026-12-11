import { ComputeBudgetProgram, PublicKey, Transaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createRequire } from "node:module";
import {
  BENCH_CASH,
  MARKET_UNIVERSE,
  MICRO,
  PM_AMM_ID,
  arenaAuthPda,
  arenaLegAccounts,
  DEVNET_MUSDC,
  arenaPda,
  closePda,
  closeCopyIxs,
  configPda,
  copyBookPda,
  fetchCopies,
  deskPda,
  entryPda,
  fixedStr,
  launchMarketAccounts,
  markBook,
  mktAuthPda,
  normFeedId,
  onchainPrices,
  pmGroupPda,
  randomMarketId,
  evaluateRisk,
  memoHash,
  toHex,
  thesisPda,
} from "@thesis-desk/client";
import { makeBrain, offlineDecision, type Decision, type DeskContext } from "./brain.js";
import { Chain, bn, roMeta, type ArenaAccount, type DeskAccount, type MarketInfo, type ThesisAccount } from "./chain.js";
import { env } from "./env.js";
import { loadMemo, saveMemo } from "./memos.js";
import { size, volTargetWeights, type SizedLeg } from "./sizing.js";
import { CoinGeckoEvidence } from "./coingecko.js";
import type { MarketEvidence } from "@thesis-desk/client";

// @pm-amm/sdk's ESM build named-imports CJS @anchor-lang/core; load its CJS build.
const { PmAmmClient } = createRequire(import.meta.url)("@pm-amm/sdk") as typeof import("@pm-amm/sdk");

// The program rejects prices older than 30s; devnet sponsored feeds print every ~15-25s.
const FRESH_SECS = 28;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (t: PublicKey | string, ...a: unknown[]) => console.log(`[${String(t).slice(0, 6)}]`, ...a);
const errMsg = (e: unknown) => (e as Error).message.split("\n")[0];

type StoredMemo = { decision: Decision; sized: SizedLeg[]; kind: string; evidence?: MarketEvidence[] };

export const trackRecord = (d: DeskAccount) =>
  d.settled === 0
    ? "no settled books yet"
    : `${d.settled} settled, ${d.hits} hit target, Brier ${(d.brierSum.toNumber() / d.settled / 10_000).toFixed(3)}, avg excess ${(d.excessSumBps.toNumber() / d.settled / 100).toFixed(2)}%`;

export class Desk {
  private evidence = new CoinGeckoEvidence(env.coingeckoApiKey, fetch, process.env.COINGECKO_PLAN);
  private brain = makeBrain();
  private pm: InstanceType<typeof PmAmmClient>;
  /** Signing client, used by the keeper to seed liquidity into new markets. */
  private _pmSigner?: InstanceType<typeof PmAmmClient>;
  private get pmSigner() {
    return (this._pmSigner ??= PmAmmClient.fromProvider(this.chain.provider as never, PM_AMM_ID, env.collateralMint));
  }
  private seeded = new Set<string>();
  /** Resolved markets whose LP collateral the keeper has already tried to reclaim. */
  private reclaimed = new Set<string>();
  /** Last time the keeper asked pm-AMM's faucet for mUSDC (it allows one claim per wallet per hour). */
  private lastFaucetClaim = 0;
  private lowFundsLogged = false;
  constructor(readonly chain: Chain) {
    this.pm = PmAmmClient.readOnly(chain.connection, PM_AMM_ID, env.collateralMint);
  }

  get me() {
    return this.chain.signer.publicKey;
  }

  private missed = new Set<string>();
  private deadlines: { pk: PublicKey; endTs: number }[] = [];

  /** Unsettled deadlines seen on the last tick (for the fast settlement loop). */
  nextDeadline(now = Math.floor(Date.now() / 1000)) {
    const soon = this.deadlines.filter((d) => d.endTs >= now - 120 && !this.missed.has(d.pk.toBase58()));
    return soon.length ? Math.min(...soon.map((d) => d.endTs)) : null;
  }

  /** Settle any thesis whose deadline has passed (called every second around deadlines). */
  async settleDue() {
    const now = Math.floor(Date.now() / 1000);
    const due = this.deadlines.filter((d) => d.endTs <= now && !this.missed.has(d.pk.toBase58()));
    if (!due.length) return;
    const cfg = await this.chain.config();
    const markets = this.chain.markets(cfg);
    for (const d of due) {
      const t = await this.chain.program.account.thesis.fetch(d.pk);
      if ("settled" in t.status) {
        this.deadlines = this.deadlines.filter((x) => !x.pk.equals(d.pk));
        continue;
      }
      await this.settle(d.pk, t, markets).catch((e) => log(d.pk, "settle:", errMsg(e)));
    }
  }

  async tick() {
    const cfg = await this.chain.config();
    const markets = this.chain.markets(cfg);
    const desks = await this.chain.desks(cfg.deskCount);
    const myDesk = desks[env.deskIndex];
    const isMine = !!myDesk && myDesk.active && myDesk.key.equals(this.me);
    if (!isMine) log("desk", `key ${this.me.toBase58().slice(0, 6)} is not desk ${env.deskIndex}'s active key; keeper duties only`);
    const now = Math.floor(Date.now() / 1000);

    if (env.keeper) await this.keepArenas(cfg.arenaCount.toNumber(), cfg.thesisCount.toNumber(), now).catch((e) => log("arena", errMsg(e)));

    const all = await this.chain.theses();
    if (env.keeper && env.seedLiquidity > 0) await this.seedLiquidity(all, cfg.arenaCount.toNumber(), now).catch((e) => log("liquidity", errMsg(e)));
    this.deadlines = all.filter((x) => !("settled" in x.account.status)).map((x) => ({ pk: x.publicKey, endTs: x.account.params.endTs.toNumber() }));
    for (const { publicKey, account: t } of all) {
      if ("settled" in t.status) continue;
      try {
        if (now >= t.params.endTs.toNumber()) {
          if (env.keeper) await this.settle(publicKey, t, markets);
        } else {
          if (env.keeper && t.stop) await this.maybeTriggerStop(publicKey, t, markets);
          if (isMine && t.desk === env.deskIndex) await this.manage(publicKey, t, markets, desks, now);
        }
      } catch (e) {
        log(publicKey, "error:", errMsg(e));
      }
    }
    if (env.keeper) await this.finalizeCopies(all.filter((x) => "settled" in x.account.status).map((x) => x.publicKey)).catch((e) => log("copies", errMsg(e)));
  }

  /**
   * Copy trading: once a book settles, close every open copy at the settled
   * NAV so copier records are final. Permissionless; one RPC call finds the
   * books that still have open copies.
   */
  private async finalizeCopies(settled: PublicKey[]) {
    if (!settled.length) return;
    const books = [];
    for (let i = 0; i < settled.length; i += 100) books.push(...(await this.chain.program.account.copyBook.fetchMultiple(settled.slice(i, i + 100).map(copyBookPda))));
    for (const [i, book] of books.entries()) {
      if (!book || book.open === 0) continue;
      const pk = settled[i];
      const { copies } = await fetchCopies(this.chain.program, pk, 1_000);
      const open = copies.filter((r) => !r.c.closed);
      for (let j = 0; j < open.length; j += 4) {
        const ixs = [];
        for (const r of open.slice(j, j + 4)) ixs.push(...(await closeCopyIxs(this.chain.program, this.chain.connection, pk, r.c.index, this.me)).slice(1));
        await this.chain.program.provider.sendAndConfirm!(new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), ...ixs));
      }
      log(pk, `finalized ${open.length} cop${open.length === 1 ? "y" : "ies"} at the settled NAV`);
    }
  }

  // ------------------------------------------------------------- managing
  private async manage(pk: PublicKey, t: ThesisAccount, markets: MarketInfo[], desks: DeskAccount[], now: number) {
    // Resume a committed-but-unexecuted decision (e.g. after a restart).
    let force = false;
    if (t.pendingEntry !== null) {
      const memo = loadMemo<StoredMemo>(pk.toBase58(), t.pendingEntry);
      const entry = await this.chain.entry(pk, t.pendingEntry);
      const ageSecs = now - (entry?.committedTs.toNumber() ?? 0);
      if (memo && ageSecs < 600) {
        try {
          return await this.execute(pk, t, markets, t.pendingEntry, memo.sized);
        } catch (e) {
          log(pk, `pending #${t.pendingEntry} failed (${errMsg(e)}); re-underwriting`);
        }
      } else log(pk, `pending #${t.pendingEntry} is stale or has no local memo; superseding`);
      force = true;
    }

    const drafting = "drafting" in t.status;
    // A blocked opening is a journal-only hold. Avoid paying for research every poll.
    if (drafting && !force && t.journalCount > 0) {
      const last = await this.chain.entry(pk, t.journalCount - 1);
      if (last && now - last.committedTs.toNumber() < 300) return;
    }
    if (!drafting && !force) {
      const last = t.journalCount > 0 ? await this.chain.entry(pk, t.journalCount - 1) : null;
      const lastTs = Math.max(t.lastRebalanceTs.toNumber(), last?.committedTs.toNumber() ?? 0);
      // Re-underwrite on schedule, or right away after a stop flattened the book.
      const stoppedOut = t.legCount === 0 && t.stopsTriggered > 0 && lastTs < t.lastRebalanceTs.toNumber();
      if (!stoppedOut && now - lastTs < Math.max(env.reunderwriteSecs, t.params.minRebalanceInterval.toNumber())) return;
    }
    await this.underwrite(pk, t, markets, desks, now);
  }

  private async underwrite(pk: PublicKey, t: ThesisAccount, markets: MarketInfo[], desks: DeskAccount[], now: number) {
    const p = t.params;
    const active = markets.filter((m) => m.active);
    let { prices } = await this.chain.latestPrices(active.map((m) => m.feedId));
    const px = (m: MarketInfo) => prices.get(normFeedId(m.feedId));
    const isOpen = (m: MarketInfo) => {
      const q = px(m);
      const clock = Math.floor(Date.now() / 1000);
      return !!q && Number.isFinite(q.usd) && q.usd > 0 && clock - q.publishTime <= FRESH_SECS && q.publishTime <= clock + 30;
    };
    const legs = t.legs.slice(0, t.legCount).map((l) => ({ market: l.market, qty: l.qty.toNumber(), entryPrice: l.entryPrice.toNumber() }));
    const book = markBook(t.cash.toNumber(), legs, (i) => {
      const q = px(markets[i]);
      return q ? Math.round(q.usd * MICRO) : undefined;
    });
    const navUsd = book.nav / MICRO;
    const bench = p.benchmarkMarket === BENCH_CASH ? null : markets[p.benchmarkMarket];
    const benchRet =
      bench && !("drafting" in t.status) && px(bench) ? (px(bench)!.usd / (t.benchmarkStartPrice.toNumber() / MICRO) - 1) * 100 : null;

    let rivals: string[] | undefined;
    if (!t.arena.equals(PublicKey.default)) {
      const arena = await this.chain.program.account.arena.fetch(t.arena);
      rivals = [...arena.desks.slice(0, arena.deskCount)]
        .filter((d) => d !== t.desk)
        .map((d) => `${fixedStr(desks[d].name)} (${fixedStr(desks[d].model)})`);
    }

    // Evidence only for markets with an oracle price: an unpriced market can't be traded, so collecting for it
    // would only spend API quota (and a missing row fails closed at the gate anyway).
    const priced = () => active.filter((m) => px(m)).map((m) => m.symbol);
    const researchEvidence = await this.evidence.collect(priced(), undefined, { structure: true });
    const ctx: DeskContext = {
      evidence: researchEvidence,
      title: fixedStr(t.title),
      prompt: fixedStr(t.prompt),
      benchmark: bench ? bench.symbol : "cash",
      targetExcessPct: p.targetExcessBps / 100,
      daysLeft: (p.endTs.toNumber() - now) / 86_400,
      maxLeverage: p.maxLeverageBps / 10_000,
      maxLegs: p.maxLegs,
      maxTurnoverPct: p.maxTurnoverBps / 100,
      universe: active
        .filter((m) => px(m))
        .map((m) => ({
          symbol: m.symbol,
          usd: px(m)!.usd,
          maxLeverage: m.maxLeverageBps / 10_000,
          sessionBound: !!MARKET_UNIVERSE.find((u) => u.symbol === m.symbol)?.sessionBound,
          open: isOpen(m),
        })),
      book: book.legs.map((l) => ({
        symbol: markets[l.market].symbol,
        weight: (Math.sign(l.qty) * l.notional) / book.nav,
        pnlPct: (l.pnl / ((Math.abs(l.qty) * l.entryPrice) / MICRO)) * 100,
      })),
      navUsd,
      initialNavUsd: t.initialNav.toNumber() / MICRO,
      benchReturnPct: benchRet,
      isFirst: "drafting" in t.status,
      trackRecord: trackRecord(desks[t.desk]),
      rivals,
    };

    log(pk, `underwriting "${ctx.title}" with ${this.brain.model} (NAV $${navUsd.toFixed(2)})`);
    const { decision, research } = env.offline ? { decision: offlineDecision(ctx), research: "" } : await this.brain.decide(ctx);
    log(pk, `decision: ${decision.action} - ${decision.headline}`);

    // Research can take minutes. Refresh observations and sizing marks after it,
    // retaining the original research inputs rather than silently rewriting them.
    ({ prices } = await this.chain.latestPrices(active.map((m) => m.feedId)));
    const evidence = await this.evidence.collect(priced(), undefined, { structure: true });
    // A live feed can be a few seconds past the freshness cutoff between prints. Wait briefly for the
    // next print on the markets this decision trades instead of dropping them from the book.
    const wanted = active.filter((m) => decision.legs.some((l) => l.symbol === m.symbol) || legs.some((l) => l.market === m.index));
    for (let i = 0; i < 8 && wanted.some((m) => px(m) && !isOpen(m)); i++) {
      await new Promise((r) => setTimeout(r, 4_000));
      ({ prices } = await this.chain.latestPrices(active.map((m) => m.feedId)));
    }
    const executionBook = markBook(t.cash.toNumber(), legs, (i) => {
      const q = px(markets[i]);
      return q ? Math.round(q.usd * MICRO) : undefined;
    });
    const executionNavUsd = executionBook.nav / MICRO;

    let kind = decision.action === "hold" ? "hold" : ctx.isFirst ? "deploy" : decision.action === "close" ? "close" : "rebalance";
    let sized: SizedLeg[] = [];
    let notes: string[] = [];
    if (kind !== "hold") {
      if (legs.some((l) => !isOpen(markets[l.market]))) {
        log(pk, "waiting: current-position oracle is not fresh enough to size a rebalance");
        return;
      }
      const mm = new Map(
        active.filter((m) => isOpen(m)).map((m) => [m.symbol, { index: m.index, usd: px(m)!.usd, maxLeverage: m.maxLeverageBps / 10_000 }]),
      );
      const frozen = Math.floor(Date.now() / 1000) >= t.freezeTs.toNumber();
      // Volatility target from the CoinGecko history already collected as evidence (scale down only).
      const history = Object.fromEntries(evidence.filter((e) => e.history).map((e) => [e.symbol, e.history!]));
      const vt = kind === "close" ? null : volTargetWeights(decision.legs, history, env.bookVolTarget);
      ({ legs: sized, notes } = size({
        navUsd: executionNavUsd,
        maxLeverage: ctx.maxLeverage,
        maxLegs: p.maxLegs,
        maxTurnover: ctx.isFirst ? null : p.maxTurnoverBps / 10_000,
        markets: mm,
        current: legs.map((l) => ({ market: l.market, qty: l.qty })),
        targets: kind === "close" ? [] : vt!.targets,
      }));
      if (vt) notes.unshift(...vt.notes);
      if (frozen) {
        // Final window: the program only accepts same-side reductions of existing legs.
        sized = sized.flatMap((l) => {
          const old = legs.find((o) => o.market === l.market);
          if (!old || Math.sign(old.qty) !== Math.sign(l.qty)) return [];
          return [{ ...l, qty: Math.sign(l.qty) * Math.min(Math.abs(l.qty), Math.abs(old.qty)) }];
        });
        notes.push("final window: reductions only");
      }
      const needed = new Set([...legs.map((l) => l.market), ...sized.map((l) => l.market)]);
      if (ctx.isFirst && bench) needed.add(bench.index);
      const closed = [...needed].filter((i) => !isOpen(markets[i]));
      if (closed.length) {
        log(pk, `waiting: oracle not live for ${closed.map((i) => markets[i].symbol).join(", ")}`);
        return;
      }
      if (ctx.isFirst && sized.length === 0) {
        notes.push("No executable opening legs; journal-only hold");
        kind = "hold";
      }
    }

    const proposed = kind === "hold" ? legs.map((l) => ({ symbol: markets[l.market].symbol, qty: l.qty })) : sized.map((l) => ({ symbol: l.symbol, qty: l.qty }));
    const risk = evaluateRisk({
        policy: env.riskPolicy,
      now: Math.floor(Date.now() / 1000), evidence,
      current: legs.map((l) => ({ symbol: markets[l.market].symbol, qty: l.qty })), proposed,
      oraclePrices: Object.fromEntries(active.map((m) => [m.symbol, px(m)?.usd ?? NaN])),
    });
    if (risk.outcome === "blocked") {
      notes.push("Risk gate blocked the entire proposal; existing positions and stops are unchanged");
      kind = "hold";
      sized = [];
    }

    // ---- stop: only arm it if it is a valid, not-yet-crossed price level ----
    let stop: { market: number; price: ReturnType<typeof bn>; above: boolean } | null = null;
    if (decision.stop && sized.length) {
      const m = markets.find((x) => x.symbol === decision.stop!.symbol);
      const cur = m && px(m)?.usd;
      const above = decision.stop.trigger === "above";
      if (m && cur && decision.stop.price > 0 && (above ? cur < decision.stop.price : cur > decision.stop.price)) {
        stop = { market: m.index, price: bn(Math.round(decision.stop.price * MICRO)), above };
      } else notes.push(`stop ignored: ${JSON.stringify(decision.stop)} is invalid or already crossed`);
    }
    const confidenceBps = Math.round(Math.min(1, Math.max(0, decision.confidence)) * 10_000);

    // ---- commit memo on-chain BEFORE trading ----
    const index = t.journalCount;
    const memo = {
      version: 3,
      research_evidence: researchEvidence,
      evidence,
      risk,
      proposed,
      thesis: pk.toBase58(),
      index,
      kind,
      desk: t.desk,
      created_at: new Date().toISOString(),
      model: env.offline ? "offline" : this.brain.lastModel ?? this.brain.model,
      inputs: { nav_usd: navUsd, execution_nav_usd: executionNavUsd, benchmark_return_pct: benchRet, universe: ctx.universe, book: ctx.book, track_record: ctx.trackRecord,
        execution_oracle_marks: active.map((m) => ({ symbol: m.symbol, usd: px(m)?.usd ?? null, publish_time: px(m)?.publishTime ?? null })) },
      decision,
      sized,
      stop: stop && { market: markets[stop.market].symbol, price_usd: stop.price.toNumber() / MICRO, trigger: stop.above ? "above" : "below" },
      confidence_bps: confidenceBps,
      sizing_notes: notes,
      research,
    };
    const { hash, uri } = saveMemo(pk.toBase58(), index, memo);
    await this.chain.program.methods
      .commitDecision({ [kind]: {} } as never, hash, uri, confidenceBps, stop)
      .accountsPartial({
        agent: this.me,
        config: configPda(),
        thesis: pk,
        desk: deskPda(t.desk),
        entry: entryPda(pk, index),
        previousEntry: t.pendingEntry === null ? null : entryPda(pk, t.pendingEntry),
      })
      .rpc();
    log(pk, `committed memo #${index} (${kind}, ${(confidenceBps / 100).toFixed(0)}% confident) ${uri}`);
    if (kind === "hold") return;

    const fresh = await this.chain.program.account.thesis.fetch(pk);
    await this.execute(pk, fresh, markets, index, sized);
  }

  private async execute(pk: PublicKey, t: ThesisAccount, markets: MarketInfo[], index: number, sized: SizedLeg[]) {
    // The program requires the commit slot < execution slot.
    const entry = await this.chain.entry(pk, index);
    const memo = loadMemo<StoredMemo>(pk.toBase58(), index);
    if (!entry || !memo || toHex(memoHash(JSON.stringify(memo, null, 2))) !== toHex(entry.memoHash)) throw new Error("Local evidence memo does not match the onchain commitment");
    if (JSON.stringify(memo.sized) !== JSON.stringify(sized)) throw new Error("Execution targets differ from the committed memo");
    while (entry && (await this.chain.connection.getSlot("confirmed")) <= entry.committedSlot.toNumber()) await sleep(400);

    const needed = new Set([...t.legs.slice(0, t.legCount).map((l) => l.market), ...sized.map((l) => l.market)]);
    if ("drafting" in t.status && t.params.benchmarkMarket !== BENCH_CASH) needed.add(t.params.benchmarkMarket);
    if (entry?.stop && sized.length) needed.add(entry.stop.market);
    const feeds = [...needed].map((i) => markets[i].feedId);
    // Prices must be <= 30s old at execution; refetch and retry on staleness.
    let sigs: string[] = [];
    for (let attempt = 1; ; attempt++) {
      const { prices } = await this.chain.latestPrices(feeds);
      const risk = evaluateRisk({
        policy: env.riskPolicy,
        now: Math.floor(Date.now() / 1000), evidence: memo.evidence ?? [],
        current: t.legs.slice(0, t.legCount).map((l) => ({ symbol: markets[l.market].symbol, qty: l.qty.toNumber() })),
        proposed: sized.map((l) => ({ symbol: l.symbol, qty: l.qty })),
        oraclePrices: Object.fromEntries(markets.map((m) => [m.symbol, prices.get(normFeedId(m.feedId))?.usd ?? NaN])),
      });
      if (risk.outcome === "blocked") throw new Error("Execution risk check failed; fresh research and a new commitment are required");
      try {
        sigs = await this.postAndRebalance(pk, t, index, sized, feeds);
        break;
      } catch (e) {
        if (attempt >= 3 || !/StalePrice|0x1785|blockhash|did not land/i.test(String(e))) throw e;
        log(pk, `retrying execution (${attempt})`);
      }
    }
    log(pk, `executed #${index}: ${sized.map((l) => `${l.symbol} ${(l.weight * 100).toFixed(0)}%`).join(", ") || "flat"} (${sigs.length} txs)`);

    // Arena books share the group market; solo books get their own binary market.
    if (env.autoLaunchMarkets && "drafting" in t.status && t.arena.equals(PublicKey.default)) await this.launchMarket(pk).catch((e) => log(pk, "launch failed:", errMsg(e)));
  }

  private async postAndRebalance(pk: PublicKey, t: ThesisAccount, index: number, sized: SizedLeg[], feeds: string[]) {
    const sigs = await this.chain.withPrices(feeds, async (priceAccount) => [
      await this.chain.program.methods
        .rebalance(sized.map((l) => ({ market: l.market, qty: bn(l.qty) })))
        .accountsPartial({ agent: this.me, config: configPda(), thesis: pk, desk: deskPda(t.desk), entry: entryPda(pk, index) })
        .remainingAccounts(feeds.map((f) => roMeta(priceAccount(f))))
        .instruction(),
    ]);
    // sendAll uses skipPreflight: confirm the thesis actually advanced.
    const after = await this.chain.program.account.journalEntry.fetch(entryPda(pk, index));
    if (!after.executed) throw new Error("rebalance did not land");
    return sigs;
  }

  // ------------------------------------------------------------- keeper: stops
  private async maybeTriggerStop(pk: PublicKey, t: ThesisAccount, markets: MarketInfo[]) {
    const s = t.stop!;
    const m = markets[s.market];
    const { prices } = await this.chain.latestPrices([m.feedId]);
    const cur = prices.get(normFeedId(m.feedId))?.usd;
    if (!cur) return;
    const level = s.price.toNumber() / MICRO;
    if (s.above ? cur < level : cur > level) return;
    const feeds = [...new Set([...t.legs.slice(0, t.legCount).map((l) => l.market), s.market])].map((i) => markets[i].feedId);
    await this.chain.withPrices(feeds, async (priceAccount) => [
      await this.chain.program.methods
        .triggerStop()
        .accountsPartial({ config: configPda(), thesis: pk })
        .remainingAccounts(feeds.map((f) => roMeta(priceAccount(f))))
        .instruction(),
    ]);
    log(pk, `stop triggered: ${m.symbol} ${s.above ? ">=" : "<="} ${level} (now ${cur})`);
  }

  // ------------------------------------------------------------- keeper: arenas
  private async keepArenas(arenaCount: number, thesisCount: number, now: number) {
    let nextThesis = thesisCount;
    for (let id = 0; id < arenaCount; id++) {
      const pk = arenaPda(id);
      const a = await this.chain.program.account.arena.fetchNullable(pk);
      if (!a || a.settled) continue;
      try {
        // 1. fill empty desk slots
        for (let s = 0; s < a.deskCount; s++) {
          if (!a.theses[s].equals(PublicKey.default) || now >= a.params.endTs.toNumber() - 600) continue;
          await this.chain.program.methods.joinArena(s).accountsPartial({ payer: this.me, config: configPda(), arena: pk, thesis: thesisPda(nextThesis) }).rpc();
          log(pk, `arena #${id}: created book for slot ${s} (thesis #${nextThesis})`);
          nextThesis++;
          return; // re-read state next tick
        }
        // 2. group market "which desk wins?" + legs
        if (env.autoLaunchMarkets && a.joined === a.deskCount && now < a.params.endTs.toNumber() - 900) await this.launchArenaMarkets(pk, a);
        // 3. settle once every book is settled, then cascade leg resolution
        if (now >= a.params.endTs.toNumber()) await this.settleArena(pk, a);
      } catch (e) {
        log(pk, `arena #${id}:`, errMsg(e));
      }
    }
  }

  private async launchArenaMarkets(pk: PublicKey, a: ArenaAccount) {
    if (a.groupMarket.equals(PublicKey.default)) {
      const gid = randomMarketId();
      const feeAta = getAssociatedTokenAddressSync(env.collateralMint, arenaAuthPda(pk), true);
      await this.chain.program.methods
        .launchArenaGroup(bn(gid))
        .accountsPartial({ payer: this.me, arena: pk, arenaAuth: arenaAuthPda(pk), groupMarket: pmGroupPda(gid) })
        .preInstructions([createAssociatedTokenAccountIdempotentInstruction(this.me, feeAta, arenaAuthPda(pk), env.collateralMint)])
        .rpc();
      log(pk, `arena #${a.id}: group market ${gid} launched`);
      return;
    }
    for (let s = 0; s < a.deskCount; s++) {
      if (!a.legMarkets[s].equals(PublicKey.default)) continue;
      const mid = randomMarketId();
      await this.chain.program.methods
        .addArenaLeg(s, bn(mid))
        .accountsPartial({ payer: this.me, ...arenaLegAccounts(pk, a.groupId.toNumber(), a.desks[s], mid, env.collateralMint) })
        .preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 })])
        .rpc();
      log(pk, `arena #${a.id}: leg ${s} market ${mid} attached`);
      return;
    }
  }

  private async settleArena(pk: PublicKey, a: ArenaAccount) {
    const theses = a.theses.slice(0, a.deskCount);
    const accs = await Promise.all(theses.map((t) => this.chain.program.account.thesis.fetch(t)));
    if (accs.some((t) => !("settled" in t.status))) return; // books settle first
    const hasGroup = !a.groupMarket.equals(PublicKey.default);
    await this.chain.program.methods
      .settleArena()
      .accountsPartial({
        arena: pk,
        arenaAuth: hasGroup ? arenaAuthPda(pk) : null,
        groupMarket: hasGroup ? a.groupMarket : null,
        pmAmmProgram: hasGroup ? PM_AMM_ID : null,
      })
      .remainingAccounts(theses.map(roMeta))
      .rpc();
    const after = await this.chain.program.account.arena.fetch(pk);
    log(pk, `arena #${a.id} settled: slot ${after.winner} wins`);
    if (hasGroup && after.legsAttached === after.deskCount) {
      for (let i = 0; i < after.deskCount; i++) {
        const ix = await this.pm.ix.resolveGroupLeg({ group: after.groupMarket, market: after.legMarkets[i], legIndex: i });
        await this.chain.provider.sendAndConfirm(new Transaction().add(ix));
      }
      log(pk, `arena #${a.id}: all legs resolved`);
    }
  }

  // ------------------------------------------------------------- markets
  /** A pm-AMM market starts with zero liquidity and rejects every swap until someone deposits.
   * The keeper seeds each open market (solo and arena legs) once with its own deposit so people can bet right away. */
  private async seedLiquidity(all: { publicKey: PublicKey; account: ThesisAccount }[], arenaCount: number, now: number) {
    const open: PublicKey[] = all
      .filter(({ account: t }) => !("settled" in t.status) && now < t.params.endTs.toNumber() - 300 && !t.pmMarket.equals(PublicKey.default))
      .map(({ account: t }) => t.pmMarket);
    // Settled books' markets: where the keeper's earlier seed deposits can be reclaimed once they resolve.
    const done: PublicKey[] = all
      .filter(({ account: t }) => "settled" in t.status && !t.pmMarket.equals(PublicKey.default))
      .map(({ account: t }) => t.pmMarket);
    const arenas = await this.chain.program.account.arena.fetchMultiple(Array.from({ length: arenaCount }, (_, i) => arenaPda(i)));
    for (const a of arenas) {
      if (!a) continue;
      const legs = a.legMarkets.slice(0, a.deskCount).filter((l) => !l.equals(PublicKey.default));
      if (!a.settled && now < a.params.endTs.toNumber() - 300) open.push(...legs);
      else if (a.settled) done.push(...legs);
    }
    for (const market of open) {
      if (this.seeded.has(market.toBase58())) continue;
      const m = await this.pm.fetchMarket(market);
      if (!m || m.resolved) continue;
      // Seed unless the keeper already has its own LP position here. Checking "any liquidity" was wrong:
      // one bettor adding a few mUSDC first left the pool too thin to trade (every buy hit SlippageExceeded).
      if (await this.pm.fetchLpPosition(market, this.pmSigner.walletPubkey())) {
        this.seeded.add(market.toBase58());
        continue;
      }
      if (!(await this.ensureSeedFunds(done))) return; // no collateral: skip seeding this tick instead of sending txs that fail
      await this.pmSigner.send.depositLiquidity(market, env.seedLiquidity);
      this.seeded.add(market.toBase58());
      log(market, `seeded ${env.seedLiquidity} ${env.collateralMint.equals(DEVNET_MUSDC) ? "mUSDC" : "USDC"} of liquidity`);
    }
  }

  /** The keeper's collateral balance, in whole tokens (0 if it has no token account yet). */
  private async collateralBalance(): Promise<number> {
    const ata = getAssociatedTokenAddressSync(env.collateralMint, this.me);
    const b = await this.chain.connection.getTokenAccountBalance(ata).catch(() => null);
    return b?.value.uiAmount ?? 0;
  }

  /** Take back the keeper's seed liquidity from markets that have resolved: `claim_lp_residuals` turns its LP
   * share into outcome tokens (withdrawing is closed after resolution), then `claim_winnings` redeems the winning
   * side for collateral. Each market is tried once per process; a market with nothing left to claim just fails
   * simulation, which costs nothing. */
  private async reclaimResolvedLiquidity(markets: PublicKey[]) {
    for (const market of markets) {
      const key = market.toBase58();
      if (this.reclaimed.has(key)) continue;
      this.reclaimed.add(key);
      const lp = await this.pm.fetchLpPosition(market, this.me).catch(() => null);
      if (!lp || lp.shares.isZero()) continue;
      const m = await this.pm.fetchMarket(market).catch(() => null);
      if (!m?.resolved) {
        this.reclaimed.delete(key); // not resolved yet: try again on a later tick
        continue;
      }
      const before = await this.collateralBalance();
      await this.pmSigner.send.claimLpResiduals(market).catch(() => undefined);
      await this.pmSigner.send.claimWinnings(market).catch(() => undefined);
      const got = (await this.collateralBalance()) - before;
      if (got > 0) log(market, `reclaimed ${got.toFixed(2)} of seed liquidity from the resolved market`);
    }
  }

  /** Make sure the keeper can afford one seed deposit. First it reclaims its liquidity from resolved markets;
   * on devnet it then tops itself up from pm-AMM's faucet (at most once an hour). If both come up short, it says
   * so once and waits instead of failing every tick. */
  private async ensureSeedFunds(resolved: PublicKey[] = []): Promise<boolean> {
    const unit = env.collateralMint.equals(DEVNET_MUSDC) ? "mUSDC" : "USDC";
    const funded = () => {
      if (this.lowFundsLogged) log("liquidity", `funded again; seeding resumes`);
      this.lowFundsLogged = false;
      return true;
    };
    if ((await this.collateralBalance()) >= env.seedLiquidity) return funded();
    await this.reclaimResolvedLiquidity(resolved);
    if ((await this.collateralBalance()) >= env.seedLiquidity) return funded();
    if (env.collateralMint.equals(DEVNET_MUSDC) && Date.now() - this.lastFaucetClaim > 3_600_000) {
      this.lastFaucetClaim = Date.now();
      try {
        const r = await fetch(env.faucetUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ wallet: this.me.toBase58() }),
          signal: AbortSignal.timeout(20_000),
        });
        if (r.ok) {
          log("liquidity", `claimed test ${unit} from the pm-AMM faucet`);
          await sleep(3_000);
          if ((await this.collateralBalance()) >= env.seedLiquidity) return true;
        } else if (!this.lowFundsLogged) log("liquidity", `pm-AMM faucet returned ${r.status}`);
      } catch (e) {
        if (!this.lowFundsLogged) log("liquidity", `pm-AMM faucet unreachable: ${(e as Error).message}`);
      }
    }
    if (!this.lowFundsLogged) {
      log("liquidity", `keeper ${this.me.toBase58()} has under ${env.seedLiquidity} ${unit}; new markets stay unseeded until it is funded`);
      this.lowFundsLogged = true;
    }
    return false;
  }

  async launchMarket(pk: PublicKey) {
    const id = randomMarketId();
    await this.chain.program.methods
      .launchMarket(bn(id))
      .accountsPartial({ payer: this.me, ...launchMarketAccounts(pk, id, env.collateralMint) })
      .preInstructions([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
        createAssociatedTokenAccountIdempotentInstruction(this.me, getAssociatedTokenAddressSync(env.collateralMint, mktAuthPda(pk), true), mktAuthPda(pk), env.collateralMint),
      ])
      .rpc();
    log(pk, `launched pm-AMM market id ${id}`);
    return id;
  }

  // ------------------------------------------------------------- settlement
  /** Store post-deadline prints in the thesis's close account. True once every needed market has one. */
  private async recordCloses(pk: PublicKey, idx: Set<number>, endTs: number, markets: MarketInfo[]): Promise<boolean> {
    const have = async () => {
      const c = await this.chain.program.account.closePrices.fetchNullable(closePda(pk));
      return [...idx].filter((i) => !c || c.publishTime[i].toNumber() < endTs);
    };
    let missing = await have();
    if (!missing.length) return true;
    const prices = await onchainPrices(this.chain.connection, missing.map((i) => markets[i].feedId));
    const ready = missing.map((i) => prices.get(normFeedId(markets[i].feedId))).filter((p) => p && p.publishTime >= endTs);
    if (!ready.length) return false;
    const now = Math.floor(Date.now() / 1000);
    const cfg = await this.chain.config();
    const late = ready.some((p) => p!.publishTime > endTs + 15 * 60);
    if (late && !cfg.admin.equals(this.me)) return false;
    await this.chain.program.methods
      .recordClose()
      .accountsPartial({ payer: this.me, config: configPda(), thesis: pk, close: closePda(pk), admin: late ? this.me : null })
      .remainingAccounts(ready.map((p) => roMeta(p!.account)))
      .rpc();
    log(pk, `recorded closing print${ready.length > 1 ? "s" : ""} for ${ready.length} market(s)${late ? ` (late, ${Math.round((now - endTs) / 60)} min after the deadline, admin)` : ready.every((p) => p!.prevPublishTime < endTs) ? " (first print)" : ""}`);
    missing = await have();
    return missing.length === 0;
  }

  private async settle(pk: PublicKey, t: ThesisAccount, markets: MarketInfo[]) {
    const endTs = t.params.endTs.toNumber();
    const pmAccounts = t.pmMarket.equals(PublicKey.default)
      ? { mktAuth: null, pmMarket: null, pmAmmProgram: null }
      : { mktAuth: mktAuthPda(pk), pmMarket: t.pmMarket, pmAmmProgram: PM_AMM_ID };
    const base = this.chain.program.methods.settle().accountsPartial({ config: configPda(), thesis: pk, desk: deskPda(t.desk), ...pmAccounts, admin: null });

    if ("drafting" in t.status) {
      await base.rpc();
      log(pk, "settled (never deployed) -> NO");
      return;
    }
    const idx = new Set(t.legs.slice(0, t.legCount).map((l) => l.market));
    if (t.params.benchmarkMarket !== BENCH_CASH) idx.add(t.params.benchmarkMarket);
    const feeds = [...idx].map((i) => markets[i].feedId);
    if (feeds.length === 0) {
      await base.rpc();
    } else if (this.chain.priceSource === "onchain") {
      // Record the first print after the deadline as soon as it appears (the
      // sponsored accounts are overwritten every ~20s), then settle from the
      // recorded closes. Prints later than 15 min need the admin key.
      if (!(await this.recordCloses(pk, idx, endTs, markets))) return;
      await this.chain.program.methods
        .settle()
        .accountsPartial({ config: configPda(), thesis: pk, desk: deskPda(t.desk), ...pmAccounts, admin: null, close: closePda(pk) })
        .preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 })])
        .rpc();
    } else {
      const r = await this.chain.settleWithFirstPrints(endTs, feeds, async (priceAccount) => [
        await base.remainingAccounts(feeds.map((f) => roMeta(priceAccount(f)))).instruction(),
      ]);
      if (r === "wait") return; // first post-deadline print not out yet; the fast loop retries every second
      if (r === "missed") {
        if (!this.missed.has(pk.toBase58())) log(pk, "missed the first post-deadline print; use the admin fallback after the grace period");
        this.missed.add(pk.toBase58());
        return;
      }
    }
    const after = await this.chain.program.account.thesis.fetch(pk);
    if (!("settled" in after.status)) throw new Error("settle did not land");
    log(pk, `settled: final NAV $${(after.finalNav.toNumber() / MICRO).toFixed(2)}, excess ${after.excessBps.toNumber() / 100}% -> ${after.outcome === 1 ? "YES" : "NO"}`);
  }
}
