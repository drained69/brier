import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { Keypair, PublicKey } from "@solana/web3.js";
import { DEFAULT_RISK_POLICY, DEVNET_MUSDC, type RiskPolicy } from "@thesis-desk/client";

// Minimal .env loader (no dependency).
try {
  for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {
  /* no .env */
}

const loadKeypair = (path: string) =>
  Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path.replace(/^~/, homedir()), "utf8"))));

export const env = {
  coingeckoApiKey: process.env.COINGECKO_API_KEY,
  rpcUrl: process.env.RPC_URL ?? "https://api.devnet.solana.com",
  /** Collateral the keeper deposits into each new pm-AMM market so it can be traded (0 = off). */
  seedLiquidity: Number(process.env.SEED_LIQUIDITY ?? 100),
  /** Cap on the book's expected annual volatility from CoinGecko history (1 = 100%); the desk scales down, never up. 0 turns it off. */
  bookVolTarget: Number(process.env.BOOK_VOL_TARGET ?? 1),
  /** pm-AMM devnet faucet (1,000 mUSDC per wallet per hour); the keeper uses it to fund liquidity seeding. */
  faucetUrl: process.env.FAUCET_URL ?? "https://pm-amm-devnet.vercel.app/api/faucet",
  /** Evidence policy for new exposure; each limit can be overridden. Every memo records the policy used. */
  riskPolicy: {
    ...DEFAULT_RISK_POLICY,
    ...(process.env.RISK_MAX_DRAWDOWN_PCT ? { maxDrawdownPct: Number(process.env.RISK_MAX_DRAWDOWN_PCT) } : {}),
    ...(process.env.RISK_MAX_DIVERGENCE_PCT ? { maxDivergencePct: Number(process.env.RISK_MAX_DIVERGENCE_PCT) } : {}),
  } as RiskPolicy,
  /** Websocket for transaction confirmations. Some RPC providers (e.g. Alchemy) don't serve
   * signatureSubscribe, so on devnet fall back to the public websocket. */
  wsUrl:
    process.env.WS_URL ||
    (process.env.RPC_URL && /devnet/.test(process.env.RPC_URL) && !/api\.devnet\.solana\.com/.test(process.env.RPC_URL)
      ? "wss://api.devnet.solana.com"
      : undefined),
  hermesUrl: process.env.HERMES_URL ?? "https://hermes.pyth.network",
  /** Optional. Without it, prices come from Pyth's sponsored on-chain accounts (SOL, BTC, ETH stay fresh). */
  pythApiKey: process.env.PYTH_API_KEY || undefined,
  /** Agent signing key: commits memos + rebalances. Holds only SOL for fees. */
  agentKeypair: () => loadKeypair(process.env.AGENT_KEYPAIR ?? "~/.config/solana/id.json"),
  /** Admin key (setup only). */
  adminKeypair: () => loadKeypair(process.env.ADMIN_KEYPAIR ?? "~/.config/solana/id.json"),
  collateralMint: new PublicKey(process.env.COLLATERAL_MINT ?? DEVNET_MUSDC.toBase58()),
  /** This process runs one desk (one model). */
  deskIndex: Number(process.env.DESK_INDEX ?? 0),
  /** "anthropic" (Claude + web search) or "openai-compatible" (Nosana, DeepSeek, Qwen...). */
  provider: (process.env.LLM_PROVIDER ?? "anthropic") as "anthropic" | "gemini" | "openai-compatible",
  model:
    process.env.LLM_MODEL ??
    (process.env.LLM_PROVIDER === "gemini" ? "gemini-flash-latest" : process.env.CLAUDE_MODEL ?? "claude-opus-5-5"),
  /** Free key from Google AI Studio (aistudio.google.com/apikey); used when LLM_PROVIDER=gemini. */
  geminiApiKey: process.env.GEMINI_API_KEY || undefined,
  /** Comma-separated models to try when LLM_MODEL is overloaded or out of quota. */
  fallbackModels: (process.env.LLM_FALLBACK_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean),
  llmBaseUrl: process.env.LLM_BASE_URL,
  llmApiKey: process.env.LLM_API_KEY,
  /** Also run keeper duties: settle, trigger stops, join arenas, launch + resolve group markets. */
  keeper: process.env.KEEPER !== "0",
  /** How often to re-underwrite a live book (seconds). */
  reunderwriteSecs: Number(process.env.REUNDERWRITE_SECS ?? 24 * 3600),
  pollSecs: Number(process.env.POLL_SECS ?? 30),
  memoDir: process.env.MEMO_DIR ?? new URL("../data/memos/", import.meta.url).pathname,
  memoPort: Number(process.env.MEMO_PORT ?? 8787),
  /** Public base URL where memos are served (stored on-chain in each journal entry). */
  memoBaseUrl: (process.env.MEMO_BASE_URL ?? "http://localhost:8787").trim().replace(/\/+$/, ""),
  /** Thesis creation fee (covers research + journal rent). */
  creationFeeSol: Number(process.env.CREATION_FEE_SOL ?? 0.05),
  treasury: process.env.TREASURY ? new PublicKey(process.env.TREASURY) : undefined,
  priorityMicroLamports: Number(process.env.PRIORITY_MICROLAMPORTS ?? 20_000),
  /** Launch a pm-AMM market for each thesis right after its first deploy. */
  autoLaunchMarkets: process.env.AUTO_LAUNCH_MARKETS !== "0",
  /** Skip Claude and use a deterministic momentum book (for offline demos/tests). */
  offline: process.env.AGENT_OFFLINE === "1",
};
