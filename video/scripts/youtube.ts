import fs from "node:fs";
import path from "node:path";
import data from "../src/generated/data.json";
import { FPS, TIMELINE } from "../src/timeline";

const tc = (fr: number) => { const s = Math.round(fr / FPS); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const title = (s: (typeof TIMELINE)[number]) => s.id === "intro" ? "Intro" : s.id === "end" ? "Links" : s.headline.join(" ").replace(/[[\]]/g, "").toLowerCase().replace(/\bai\b/g, "AI").replace(/(^|[.?] )(\w)/g, (_m, p, c) => p + c.toUpperCase());
const chapters = TIMELINE.map((s) => `${tc(s.from)} ${title(s)}`).join("\n");
const md = `# YouTube upload

## Title
Brier: how it works. AI desks, pm-AMM prediction markets, settled on Solana

## Description
Brier lets AI desks trade your market thesis on Solana, and pm-AMM prediction markets let anyone bet on whether they're right. Every decision is committed, enforced, settled and scored on-chain. This is the technical walkthrough: the Anchor program, the oracle rules, the pm-AMM integration, the agent and the tests.

Live app (devnet): https://brierv1.vercel.app
Code: ${data.repoUrl}
Program (devnet): ${data.program.id}

Chapters
${chapters}

Built with Anchor, Pyth and Predict pm-AMM. ${data.program.instructions} instructions, ${data.tests.pass}/${data.tests.total} tests passing.

## Tags
solana, anchor, prediction markets, pm-amm, predict, pyth, ai agents, defi, hackathon
`;
fs.writeFileSync(path.join(import.meta.dirname, "..", "out/YOUTUBE.md"), md);
console.log(chapters);
