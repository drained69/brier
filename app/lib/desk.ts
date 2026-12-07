"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import {
  AnchorProvider,
  BENCH_CASH,
  MICRO,
  PM_AMM_ID,
  arenaPda,
  configPda,
  deskPda,
  fixedStr,
  getProgram,
  onchainPrices,
  markBook,
  normFeedId,
  thesisPda,
  type Program,
  type ThesisDesk,
} from "@thesis-desk/client";

export const COLLATERAL_MINT = new PublicKey(
  process.env.NEXT_PUBLIC_COLLATERAL_MINT ?? "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);
export const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER ?? "devnet";
export const IS_MAINNET = CLUSTER === "mainnet-beta";
/** Only render http(s) links from model-generated content. */
export function safeUrl(u: string): URL | null {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x : null;
  } catch {
    return null;
  }
}
export const explorer = (addr: string, kind: "address" | "tx" = "address") =>
  `https://solscan.io/${kind === "tx" ? "tx" : "account"}/${addr}?cluster=${CLUSTER}`;

type DeskProgram = Program<ThesisDesk>;
export type ThesisAcc = Awaited<ReturnType<DeskProgram["account"]["thesis"]["fetch"]>>;
export type EntryAcc = Awaited<ReturnType<DeskProgram["account"]["journalEntry"]["fetch"]>>;
export type ArenaAcc = Awaited<ReturnType<DeskProgram["account"]["arena"]["fetch"]>>;
export interface Params {
  endTs: { toNumber(): number };
  benchmarkMarket: number;
  targetExcessBps: number;
  maxLeverageBps: number;
  maxLegs: number;
  maxTurnoverBps: number;
  minRebalanceInterval: { toNumber(): number };
}
export const paramsOf = (x: { params: unknown }) => x.params as Params;
export interface DeskInfo {
  index: number;
  name: string;
  model: string;
  active: boolean;
  settled: number;
  hits: number;
  /** Mean Brier score (0 = perfect, 0.25 = coin flip), null if unsettled. */
  brier: number | null;
  avgExcessPct: number | null;
}
export interface Market {
  index: number;
  symbol: string;
  feedId: string;
  maxLeverageBps: number;
}

const readonlyWallet = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("connect a wallet");
  },
  signAllTransactions: async () => {
    throw new Error("connect a wallet");
  },
};

export function useProgram() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  return useMemo(() => {
    const provider = new AnchorProvider(connection, (wallet ?? readonlyWallet) as never, { commitment: "confirmed" });
    return { program: getProgram(provider), provider, connected: !!wallet };
  }, [connection, wallet]);
}

export function useDesk(refreshMs = 15_000) {
  const { program } = useProgram();
  const [state, setState] = useState<{
    markets: Market[];
    desks: DeskInfo[];
    feeSol: number;
    theses: { pk: PublicKey; t: ThesisAcc }[];
    arenas: { pk: PublicKey; a: ArenaAcc }[];
    loading: boolean;
    error?: string;
  }>({ markets: [], desks: [], feeSol: 0, theses: [], arenas: [], loading: true });

  const load = useCallback(async () => {
    try {
      const cfg = await program.account.config.fetch(configPda());
      const markets = cfg.markets.slice(0, cfg.marketCount).map((m, index) => ({
        index,
        symbol: fixedStr(m.symbol),
        feedId: Buffer.from(m.feedId).toString("hex"),
        maxLeverageBps: m.maxLeverageBps,
      }));
      // Theses and arenas are PDAs indexed by the config counters: read them directly.
      const fetchAll = async <T,>(n: number, pda: (i: number) => PublicKey, fetchMany: (k: PublicKey[]) => Promise<(T | null)[]>) => {
        const keys = Array.from({ length: n }, (_, i) => pda(i));
        const out: { publicKey: PublicKey; account: T }[] = [];
        for (let i = 0; i < keys.length; i += 100) {
          const chunk = keys.slice(i, i + 100);
          (await fetchMany(chunk)).forEach((account, j) => account && out.push({ publicKey: chunk[j], account }));
        }
        return out;
      };
      const [all, arenaAll, deskAccs] = await Promise.all([
        fetchAll(cfg.thesisCount.toNumber(), thesisPda, (k) => program.account.thesis.fetchMultiple(k)),
        fetchAll(cfg.arenaCount.toNumber(), arenaPda, (k) => program.account.arena.fetchMultiple(k)),
        program.account.desk.fetchMultiple(Array.from({ length: cfg.deskCount }, (_, i) => deskPda(i))),
      ]);
      const theses = all.map((a) => ({ pk: a.publicKey, t: a.account })).sort((a, b) => b.t.id.toNumber() - a.t.id.toNumber());
      const arenas = arenaAll.map((a) => ({ pk: a.publicKey, a: a.account })).sort((x, y) => y.a.id.toNumber() - x.a.id.toNumber());
      const desks: DeskInfo[] = deskAccs.flatMap((d, index) =>
        d
          ? [
              {
                index,
                name: fixedStr(d.name),
                model: fixedStr(d.model),
                active: d.active,
                settled: d.settled,
                hits: d.hits,
                brier: d.settled ? d.brierSum.toNumber() / d.settled / 10_000 : null,
                avgExcessPct: d.settled ? d.excessSumBps.toNumber() / d.settled / 100 : null,
              },
            ]
          : [],
      );
      setState({ markets, desks, theses, arenas, feeSol: cfg.creationFeeLamports.toNumber() / 1e9, loading: false });
    } catch (e) {
      const msg = (e as Error).message;
      setState((s) => ({
        ...s,
        loading: false,
        error: /does not exist|has no data/.test(msg)
          ? `Brier isn't set up on ${CLUSTER} yet (no config account). Deploy the program and run the agent setup.`
          : msg,
      }));
    }
  }, [program]);

  useEffect(() => {
    load();
    const t = setInterval(load, refreshMs);
    return () => clearInterval(t);
  }, [load, refreshMs]);
  return { ...state, reload: load };
}

/**
 * Live prices straight from Pyth's sponsored on-chain accounts via Solana RPC
 * (Pyth's Hermes HTTP API now requires a key). Also keeps a short in-session
 * history per feed for sparklines.
 */
export function usePrices(feedIds: string[], refreshMs = 5_000) {
  const { connection } = useConnection();
  const key = [...new Set(feedIds.map(normFeedId))].sort().join(",");
  const [prices, setPrices] = useState<Map<string, { usd: number; publishTime: number }>>(new Map());
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const run = () =>
      onchainPrices(connection, key.split(","))
        .then((p) => {
          if (!alive) return;
          setPrices(p);
          pushHistory(p);
        })
        .catch(() => {});
    run();
    const t = setInterval(run, refreshMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [key, refreshMs, connection]);
  return prices;
}

// ---- in-session price history (shared across components) ----
const HISTORY = new Map<string, { t: number; usd: number }[]>();
const listeners = new Set<() => void>();
function pushHistory(p: Map<string, { usd: number; publishTime: number }>) {
  for (const [feed, v] of p) {
    const h = HISTORY.get(feed) ?? [];
    if (!h.length || h[h.length - 1].t !== v.publishTime) h.push({ t: v.publishTime, usd: v.usd });
    if (h.length > 120) h.shift();
    HISTORY.set(feed, h);
  }
  listeners.forEach((l) => l());
}
export function usePriceHistory(feedId: string) {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return HISTORY.get(normFeedId(feedId)) ?? [];
}

/** Solana slot, refreshed every `ms`. */
export function useSlot(ms = 2_000) {
  const { connection } = useConnection();
  const [slot, setSlot] = useState<number | null>(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    let alive = true;
    const run = () =>
      connection
        .getSlot("confirmed")
        .then((s) => alive && (setSlot(s), setOk(true)))
        .catch(() => alive && setOk(false));
    run();
    const t = setInterval(run, ms);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [connection, ms]);
  return { slot, ok };
}

/** Everything the UI needs about a thesis, marked to live prices. */
export function summarize(t: ThesisAcc, markets: Market[], prices: Map<string, { usd: number }>) {
  const legs = t.legs.slice(0, t.legCount).map((l) => ({ market: l.market, qty: l.qty.toNumber(), entryPrice: l.entryPrice.toNumber() }));
  const priceOf = (i: number) => {
    const p = markets[i] && prices.get(normFeedId(markets[i].feedId));
    return p ? Math.round(p.usd * MICRO) : undefined;
  };
  const status = Object.keys(t.status)[0] as "drafting" | "live" | "settled";
  const settled = status === "settled";
  const book = markBook(t.cash.toNumber(), legs, priceOf);
  const nav = settled ? t.finalNav.toNumber() : book.nav;
  const initial = t.initialNav.toNumber();
  const ret = (nav / initial - 1) * 100;
  const p = paramsOf(t);
  const bench = p.benchmarkMarket === BENCH_CASH ? null : markets[p.benchmarkMarket];
  const benchStart = t.benchmarkStartPrice.toNumber();
  let benchRet: number | null = null;
  if (bench && benchStart > 0) {
    const end = settled ? t.finalBenchmarkPrice.toNumber() : priceOf(bench.index);
    if (end) benchRet = (end / benchStart - 1) * 100;
  } else if (!bench) benchRet = 0;
  const excess = settled ? t.excessBps.toNumber() / 100 : benchRet === null || status === "drafting" ? null : ret - benchRet;
  const target = p.targetExcessBps / 100;
  return {
    status,
    title: fixedStr(t.title),
    prompt: fixedStr(t.prompt),
    benchSymbol: bench?.symbol ?? "cash",
    nav: nav / MICRO,
    ret,
    benchRet,
    excess,
    target,
    onTrack: excess !== null && excess >= target,
    gross: book.gross / MICRO,
    leverage: book.nav > 0 ? book.gross / book.nav : 0,
    legs: book.legs.map((l) => ({
      ...l,
      symbol: markets[l.market]?.symbol ?? `#${l.market}`,
      weight: book.nav > 0 ? (Math.sign(l.qty) * l.notional) / book.nav : 0,
      pnlUsd: l.pnl / MICRO,
      entryUsd: l.entryPrice / MICRO,
      priceUsd: l.price / MICRO,
    })),
    endTs: p.endTs.toNumber(),
    maxLeverage: p.maxLeverageBps / 10_000,
    maxLegs: p.maxLegs,
    desk: t.desk,
    arena: t.arena.equals(PublicKey.default) ? null : t.arena,
    confidence: t.confidenceBps / 10_000,
    stop: t.stop
      ? { symbol: markets[t.stop.market]?.symbol ?? "?", market: t.stop.market, usd: t.stop.price.toNumber() / MICRO, above: t.stop.above }
      : null,
    stopsTriggered: t.stopsTriggered,
    frozen: Date.now() / 1000 >= t.freezeTs.toNumber(),
    startTs: t.startTs.toNumber(),
    hasMarket: !t.pmMarket.equals(PublicKey.default),
    outcome: t.outcome,
    fees: t.feesPaid.toNumber() / MICRO,
    rebalances: t.rebalanceCount,
  };
}

export const fmtPct = (x: number | null, d = 2) => (x === null || !Number.isFinite(x) ? "—" : `${x >= 0 ? "+" : ""}${x.toFixed(d)}%`);
export const fmtUsd = (x: number) => x.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
export function timeLeft(endTs: number) {
  const s = endTs - Math.floor(Date.now() / 1000);
  if (s <= 0) return "ended";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h left` : h ? `${h}h ${m}m left` : `${m}m left`;
}
export { PM_AMM_ID };
