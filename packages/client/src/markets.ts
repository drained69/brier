import { COIN_IDS } from "./coingecko.js";

/**
 * Perp market universe (Pyth feed ids resolved from Hermes, 2026-11-20).
 * Equities use the 24/7 "Equity.Index" feed where Pyth publishes one; the rest
 * are US-session feeds that only update during market hours. The on-chain
 * Config account is the source of truth; `agent setup` writes this list there.
 */
export interface MarketDef {
  symbol: string;
  assetType: "crypto" | "equity" | "metal";
  maxLeverageBps: number;
  feedId: string;
  /** Feed only updates in US market hours. */
  sessionBound: boolean;
}

export const MARKET_UNIVERSE: MarketDef[] = [
  { symbol: "SOL", assetType: "crypto", maxLeverageBps: 30000, feedId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d", sessionBound: false },
  { symbol: "BTC", assetType: "crypto", maxLeverageBps: 30000, feedId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43", sessionBound: false },
  { symbol: "ETH", assetType: "crypto", maxLeverageBps: 30000, feedId: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace", sessionBound: false },
  { symbol: "JUP", assetType: "crypto", maxLeverageBps: 20000, feedId: "0a0408d619e9380abad35060f9192039ed5042fa6f82301d0e48bb52be830996", sessionBound: false },
  { symbol: "HYPE", assetType: "crypto", maxLeverageBps: 20000, feedId: "4279e31cc369bbcc2faf022b382b080e32a8e689ff20fbc530d2a603eb6cd98b", sessionBound: false },
  { symbol: "XAU", assetType: "metal", maxLeverageBps: 30000, feedId: "765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2", sessionBound: false },
  { symbol: "NVDA", assetType: "equity", maxLeverageBps: 20000, feedId: "a470c4ac46f44b547b2cba52338f311fb642b79375ce5f0cfd5cb5b99227b852", sessionBound: false },
  { symbol: "TSLA", assetType: "equity", maxLeverageBps: 20000, feedId: "e6da44bff5b8b06897a3739dd331b440d6662595bb862e37046892c568ae3fc0", sessionBound: false },
  { symbol: "AAPL", assetType: "equity", maxLeverageBps: 20000, feedId: "aaba35e6f33fb973bb2201d48a79ae24795affa6ba8bd50a93dcaf7da0030f36", sessionBound: false },
  { symbol: "MSFT", assetType: "equity", maxLeverageBps: 20000, feedId: "d9144b30a3a162a2748d384dc53387571f3ec77b9edfe31739349396ed67a63a", sessionBound: false },
  { symbol: "AMD", assetType: "equity", maxLeverageBps: 20000, feedId: "fa1a3697811ac1b36846b4de42ad1b4d3c7b50b556eed405dbefbf4e4a0c7c07", sessionBound: false },
  { symbol: "TSM", assetType: "equity", maxLeverageBps: 20000, feedId: "e722560a66e4ab00522ef20a38fa2ba5d1b41f1c5404723ed895d202a7af7cc4", sessionBound: true },
  { symbol: "COIN", assetType: "equity", maxLeverageBps: 15000, feedId: "49387483ff50427bf0ff5928082b0cf16331421067c59f4c582a07aa117db1ac", sessionBound: false },
  { symbol: "MSTR", assetType: "equity", maxLeverageBps: 15000, feedId: "109b49ea13e04334cb570ba3b0fb1a18d500d8eeaf32ad1987816eb4bb26d8f3", sessionBound: false },
  { symbol: "SPY", assetType: "equity", maxLeverageBps: 30000, feedId: "f32c3fbdd20b846bb53395bf175c42955e00b1bffb5a778bb624982b318f5461", sessionBound: false },
  { symbol: "QQQ", assetType: "equity", maxLeverageBps: 30000, feedId: "6d595efb30db0e0139f254eb40985c8695e7ed7e5856287cb5084d2d7794b7eb", sessionBound: false },
  { symbol: "CEG", assetType: "equity", maxLeverageBps: 15000, feedId: "a541bc5c4b69961442e45e9198c7cce151ff9c2a1003f620c6d4a9785c77a4d9", sessionBound: true },
  { symbol: "XLE", assetType: "equity", maxLeverageBps: 20000, feedId: "8bf649e08e5a86129c57990556c8eec30e296069b524f4639549282bc5c07bb4", sessionBound: true },
];

/** Markets with a verified CoinGecko id (COIN_IDS in coingecko.ts). New exposure needs this evidence. */
export const EVIDENCE_SYMBOLS: readonly string[] = MARKET_UNIVERSE.map((m) => m.symbol).filter((s) => COIN_IDS[s]);

export const MARKET_NAMES: Readonly<Record<string, string>> = {
  SOL: "Solana", BTC: "Bitcoin", ETH: "Ethereum", JUP: "Jupiter", HYPE: "Hyperliquid", XAU: "Gold",
  NVDA: "NVIDIA", TSLA: "Tesla", AAPL: "Apple", MSFT: "Microsoft", AMD: "AMD", TSM: "TSMC",
  COIN: "Coinbase", MSTR: "Strategy", SPY: "S&P 500 ETF", QQQ: "Nasdaq-100 ETF", CEG: "Constellation", XLE: "Energy ETF",
};
