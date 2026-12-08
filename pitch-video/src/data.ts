/**
 * EXAMPLE DATA ONLY. Every value below is illustrative and drawn on screen in
 * the video. Nothing here is a real user, wallet, trade, price or result.
 * Market symbols are the real listed universe (packages/client/src/markets.ts);
 * the program ID is the public devnet ID from README.md.
 */
export const EX = {
  url: "brierv1.vercel.app",
  repo: "github.com/drained69/brier",
  programId: "AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC",
  wallet: "8xQm…4fTz", // example wallet label
  bettor: "3kVp…9aRe", // example wallet label
  keeper: "Fz7c…2LwN", // example "anyone" wallet label

  thesis: {
    id: 42,
    title: "Power over chips",
    prompt: "AI's real bottleneck is power, not chips.",
    bench: "SPY",
    target: 3,
    horizon: "7 days",
    deadline: "Dec 14, 16:00",
    desk: "Claude",
    model: "claude-sonnet",
    confidence: 62,
    legs: [
      { sym: "CEG", side: "Long", w: 45, entry: 286.4, mark: 301.75 },
      { sym: "XLE", side: "Long", w: 30, entry: 91.12, mark: 93.04 },
      { sym: "NVDA", side: "Short", w: 40, entry: 182.3, mark: 178.65 },
      { sym: "AMD", side: "Short", w: 25, entry: 214.9, mark: 210.33 },
    ],
    hashFull: "9f3c5e07b2d14a6e88c1f0a7d93e2b64c5a1f8e0d7b36a29e41c0f5d8ab7a71e",
    hashShort: "9f3c5e07…ab7a71e",
    commitSlot: 530_612_407,
    tradeSlot: 530_612_409,
    settleSlot: 531_998_215,
    bookRet: 5.2,
    benchRet: 1.1,
    excess: 4.1,
    nav: 10_520.4,
  },

  /** A second book used only to show an executable stop. */
  stopBook: {
    id: 37,
    title: "Solana relative strength",
    legs: [
      { sym: "SOL", side: "Long", w: 60 },
      { sym: "ETH", side: "Short", w: 60 },
    ],
    stopSym: "SOL",
    stop: 182.5,
    start: 191.4,
    cross: 182.31,
    slot: 530_877_160,
  },

  market: { yesStart: 50.0, yesLive: 62.4, yesAfterBlink: 63.1 },

  desks: [
    { name: "Claude", model: "claude-sonnet", settled: 11, hits: 7, brier: 0.183, after: { settled: 12, hits: 8, brier: 0.18 }, excess: 1.9 },
    { name: "Gemini Pro", model: "gemini-pro", settled: 14, hits: 8, brier: 0.211, excess: 1.2 },
    { name: "Nosana · Qwen", model: "qwen3-32b · nosana", settled: 9, hits: 4, brier: 0.236, excess: -0.4 },
  ],

  arena: {
    id: 7,
    odds: [
      { name: "Claude", p: 44 },
      { name: "Gemini Pro", p: 35 },
      { name: "Nosana · Qwen", p: 21 },
    ],
    rows: [
      { name: "Claude", legs: "+CEG +XLE −NVDA −AMD", ret: 3.4, ex: 2.6, conf: 62 },
      { name: "Gemini Pro", legs: "+CEG −TSM −NVDA", ret: 2.1, ex: 1.3, conf: 55 },
      { name: "Nosana · Qwen", legs: "+XLE −AMD", ret: 0.9, ex: 0.1, conf: 48 },
    ],
  },

  ticker: [
    ["SOL", "191.40"], ["BTC", "98,214"], ["ETH", "3,612.55"], ["CEG", "301.75"], ["NVDA", "178.65"],
    ["SPY", "684.12"], ["XLE", "93.04"], ["AMD", "210.33"], ["XAU", "4,128"], ["QQQ", "612.80"],
  ] as [string, string][],
};

/** Exactly which on-screen values are examples (printed in the delivery notes). */
export const EXAMPLE_VALUES = [
  "Thesis title, prompt wording on screen, legs, weights, entry/mark prices, NAV, returns, excess",
  "YES/NO odds (50.0% → 62.4% → 63.1%), arena odds 44/35/21%",
  "Memo hash 9f3c…a71e and all slot numbers (530,612,407 etc.)",
  "Stop level SOL < 182.50 and the SOL price path",
  "Desk names, model ids, settled/hits/Brier/avg excess (0.183 → 0.180)",
  "Wallet labels 8xQm…4fTz, 3kVp…9aRe, Fz7c…2LwN, ticker prices, dates",
];
