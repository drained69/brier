/**
 * Build-time data for the video, read from the repo (never typed by hand):
 *  - code snippets (verbatim lines + line numbers) from src/snippets.spec.ts
 *  - real counts: instructions, errors (+ Anchor error numbers), audit fixes
 *  - the real `pnpm test` run (TAP lines and totals)
 * Fails loudly if a snippet mark or on-screen identifier is missing from the source.
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SNIPPETS, IDENTIFIERS, type SnippetSpec } from "../src/snippets.spec";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const OUT = join(HERE, "..", "src", "generated");
mkdirSync(OUT, { recursive: true });
const read = (f: string) => readFileSync(join(REPO, f), "utf8");
const problems: string[] = [];

// ---------------------------------------------------------------- snippets
type Line = { n: number; text: string } | { gap: true };
const snippets: Record<string, { file: string; lines: Line[]; maxLen: number }> = {};
for (const [id, s] of Object.entries(SNIPPETS) as [string, SnippetSpec][]) {
  const src = read(s.file).split("\n");
  const picked: { n: number; text: string }[] = [];
  const out: Line[] = [];
  const used = new Set<string>();
  s.ranges.forEach((r, i) => {
    let a: number, b: number;
    if (Array.isArray(r)) [a, b] = r;
    else {
      const k = src.findIndex((l) => l.includes(r.find));
      if (k < 0) { problems.push(`${id}: anchor "${r.find}" not found in ${s.file}`); return; }
      a = k + 1 - (r.before ?? 0);
      b = k + 1 + (r.after ?? 0);
    }
    if (i > 0) out.push({ gap: true });
    for (let n = a; n <= b; n++) {
      let text = src[n - 1];
      if (text === undefined) { problems.push(`${id}: ${s.file}:${n} out of range`); continue; }
      for (const [key, ta] of Object.entries(s.trimAfter ?? {})) {
        if (!text.includes(key)) continue;
        used.add("t:" + key);
        const k = text.indexOf(ta);
        if (k < 0) problems.push(`${id}: trimAfter "${ta}" not on ${s.file}:${n}`);
        else text = text.slice(0, k + ta.length) + " …";
      }
      for (const [key, el] of Object.entries(s.elide ?? {})) {
        if (!text.includes(key)) continue;
        used.add("e:" + key);
        const a1 = text.indexOf(el[0]);
        const b1 = text.indexOf(el[1], a1 + el[0].length);
        if (a1 < 0 || b1 < 0) problems.push(`${id}: elide ${JSON.stringify(el)} not on ${s.file}:${n}`);
        else text = text.slice(0, a1 + el[0].length) + "…" + text.slice(b1);
      }
      const l = { n, text: text.replace(/\t/g, "    ") };
      picked.push(l);
      out.push(l);
    }
  });
  for (const k of Object.keys(s.trimAfter ?? {})) if (!used.has("t:" + k)) problems.push(`${id}: trimAfter key "${k}" matched no line`);
  for (const k of Object.keys(s.elide ?? {})) if (!used.has("e:" + k)) problems.push(`${id}: elide key "${k}" matched no line`);
  const indent = Math.min(...picked.filter((l) => l.text.trim()).map((l) => l.text.match(/^ */)![0].length));
  for (const l of out) if ("n" in l) l.text = l.text.slice(indent);
  const joined = picked.map((l) => l.text).join("\n");
  for (const m of s.marks ?? []) if (!joined.includes(m)) problems.push(`${id}: mark "${m}" not found in ${s.file}`);
  const maxLen = Math.max(...picked.map((l) => l.text.length));
  if (maxLen > 104) problems.push(`${id}: longest line is ${maxLen} chars (max 96 for 28px code)`);
  if (picked.length > 12) problems.push(`${id}: ${picked.length} lines (max 12 per shot)`);
  snippets[id] = { file: s.file, lines: out, maxLen };
}

// ---------------------------------------------------------------- identifiers
for (const { id, where } of IDENTIFIERS) if (!read(where).includes(id)) problems.push(`identifier "${id}" not found in ${where}`);

// ---------------------------------------------------------------- counts
const lib = read("programs/thesis_desk/src/lib.rs");
const progBody = lib.slice(lib.indexOf("#[program]"), lib.indexOf("// ==================================================================== helpers"));
const instructions = [...progBody.matchAll(/^    pub fn (\w+)/gm)].map((m) => m[1]);

const errSrc = read("programs/thesis_desk/src/errors.rs");
const errBody = errSrc.slice(errSrc.indexOf("pub enum DeskError"));
const errors: { name: string; code: number; msg: string }[] = [];
let lastMsg = "";
for (const line of errBody.split("\n")) {
  const m = line.match(/#\[msg\("(.*)"\)\]/);
  if (m) { lastMsg = m[1]; continue; }
  const v = line.match(/^\s*([A-Z][A-Za-z0-9]*),/);
  if (v) { errors.push({ name: v[1], code: 6000 + errors.length, msg: lastMsg }); lastMsg = ""; }
}

const mainnet = read("docs/MAINNET.md");
const auditRows = mainnet.slice(mainnet.indexOf("## 1. Audit status"), mainnet.indexOf("## 2.")).split("\n")
  .filter((l) => /^\| \d+ \|/.test(l))
  .map((l) => l.split("|").map((c) => c.trim()).filter(Boolean))
  .map(([n, severity, issue, fix]) => ({ n: Number(n), severity, issue, fix }));

const programId = lib.match(/declare_id!\("(\w+)"\)/)![1];
const pmAmmId = read("programs/thesis_desk/src/pm_amm.rs").match(/PM_AMM_ID: Pubkey = pubkey!\("(\w+)"\)/)![1];
const repoUrl = (() => {
  try { return execSync("git remote get-url origin", { cwd: REPO }).toString().trim().replace(/\.git$/, ""); } catch { return ""; }
})();

// ---------------------------------------------------------------- tests (real run)
const cache = join(OUT, "test-output.txt");
let tap = "";
if (process.env.SKIP_TESTS && existsSync(cache)) tap = readFileSync(cache, "utf8");
else {
  console.log("running `pnpm test` in the repo…");
  try {
    tap = execSync("pnpm test", { cwd: REPO, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 }).toString();
  } catch (e) {
    tap = String((e as { stdout?: Buffer }).stdout ?? "");
    if (!process.env.ALLOW_TEST_FAIL) problems.push("pnpm test exited non-zero");
  }
  writeFileSync(cache, tap);
}
const okLines = tap.split("\n").filter((l) => /^(not )?ok \d+ - /.test(l));
const num = (k: string) => Number(tap.match(new RegExp(`^# ${k} (\\d+)`, "m"))?.[1] ?? NaN);
const tests = { total: num("tests"), pass: num("pass"), fail: num("fail"), lines: okLines, durationMs: num("duration_ms") };
const programTests = read("tests/thesis_desk.test.ts").match(/^test\(/gm)?.length ?? 0;

const data = {
  generatedAt: new Date().toISOString(),
  program: { id: programId, instructions: instructions.length, instructionNames: instructions, errors: errors.length },
  errors: Object.fromEntries(errors.map((e) => [e.name, e])),
  audit: { fixes: auditRows.length, rows: auditRows },
  pmAmmId,
  repoUrl,
  tests: { ...tests, program: programTests, unit: tests.total - programTests },
};

writeFileSync(join(OUT, "snippets.json"), JSON.stringify(snippets, null, 2));
writeFileSync(join(OUT, "data.json"), JSON.stringify(data, null, 2));

// ---------------------------------------------------------------- consistency with docs
if (instructions.length !== 20) console.warn(`note: README says 20 instructions, program has ${instructions.length}`);
if (!Number.isFinite(tests.total) || (tests.fail !== 0 && !process.env.ALLOW_TEST_FAIL)) problems.push(`tests: total=${tests.total} fail=${tests.fail}`);

console.log(`instructions=${instructions.length} errors=${errors.length} auditFixes=${auditRows.length} tests=${tests.pass}/${tests.total} (program ${programTests}, unit ${tests.total - programTests})`);
console.log(`snippets: ${Object.entries(snippets).map(([k, v]) => `${k}(${v.maxLen})`).join(" ")}`);
if (problems.length) {
  console.error("\nPREPARE FAILED:\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log("prepare: OK, every snippet mark and on-screen identifier matches the source");
