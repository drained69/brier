import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { memoHash } from "@thesis-desk/client";
import { env } from "./env.js";

/**
 * Memos are stored as the exact JSON string that was hashed on-chain, and
 * served verbatim so anyone can re-hash and compare with the journal entry.
 */
export function saveMemo(thesis: string, index: number, memo: unknown) {
  const json = JSON.stringify(memo, null, 2);
  const dir = join(env.memoDir, thesis);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${index}.json`), json);
  return { json, hash: memoHash(json), uri: `${env.memoBaseUrl}/memos/${thesis}/${index}.json` };
}

export function loadMemo<T = Record<string, unknown>>(thesis: string, index: number): T | null {
  const p = join(env.memoDir, thesis, `${index}.json`);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as T) : null;
}

/** On-chain journal entries store the memo URL in 128 bytes; path is up to ~62 of them. */
const URI_BUDGET = 128 - "/memos/".length - 44 - "/".length - 6 - ".json".length;

/** Explain at startup when the memo URLs this desk commits won't open for other people. */
export function checkMemoBaseUrl(base = env.memoBaseUrl): string[] {
  const issues: string[] = [];
  let u: URL;
  try {
    u = new URL(base);
  } catch {
    return [`MEMO_BASE_URL "${base}" is not a valid URL.`];
  }
  if (/^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(u.hostname))
    issues.push(`MEMO_BASE_URL is ${base}: only this machine can open it, so visitors see "memo not loaded". Point it at a public HTTPS URL that forwards to port ${env.memoPort} (e.g. \`cloudflared tunnel --url http://localhost:${env.memoPort}\`).`);
  else if (u.protocol !== "https:")
    issues.push(`MEMO_BASE_URL uses plain http; browsers on the https site will block it. Use an https URL.`);
  if (base.length > URI_BUDGET) issues.push(`MEMO_BASE_URL is ${base.length} characters; keep it at most ${URI_BUDGET} so memo URLs fit on-chain.`);
  return issues;
}

export function serveMemos() {
  const server = createServer((req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    const url = new URL(req.url ?? "/", "http://x");
    const m = url.pathname.match(/^\/memos\/([1-9A-HJ-NP-Za-km-z]{32,44})\/(\d+)\.json$/);
    if (m) {
      const p = join(env.memoDir, m[1], `${m[2]}.json`);
      if (existsSync(p)) {
        res.setHeader("content-type", "application/json");
        res.end(readFileSync(p));
        return;
      }
    }
    const list = url.pathname.match(/^\/memos\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (list) {
      const dir = join(env.memoDir, list[1]);
      const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(files.map((f) => Number(f.replace(".json", ""))).sort((a, b) => a - b)));
      return;
    }
    if (url.pathname === "/health") {
      res.end("ok");
      return;
    }
    res.statusCode = 404;
    res.end("not found");
  });
  server.listen(env.memoPort, () => console.log(`[memos] serving on :${env.memoPort}`));
  return server;
}
