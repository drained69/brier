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
