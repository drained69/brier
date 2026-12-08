/**
 * Review stills: start / mid / end of every scene, both aspects.
 *   npx tsx scripts/stills.ts [sceneId,...] [--aspect=16x9|9x16] [--cut=main|teaser]
 */
import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { MAIN, TEASER, layout } from "../src/timeline";

const args = process.argv.slice(2);
const only = args.find((a) => !a.startsWith("--"))?.split(",");
const aspects = (args.find((a) => a.startsWith("--aspect="))?.split("=")[1] ?? "16x9,9x16").split(",");
const cutName = args.find((a) => a.startsWith("--cut="))?.split("=")[1] ?? "main";
const extra = args.find((a) => a.startsWith("--at="))?.split("=")[1]; // fractions e.g. 0.3,0.7

(async () => {
  const browserExecutable = process.env.BROWSER ?? "/Users/uba/.cache/puppeteer/chrome-headless-shell/mac_arm-131.0.6778.204/chrome-headless-shell-mac-arm64/chrome-headless-shell";
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
  const puppeteerInstance = await openBrowser("chrome", { browserExecutable });
  const cut = cutName === "teaser" ? TEASER : MAIN;
  const comp = cutName === "teaser" ? "Teaser" : "Main";
  for (const a of aspects) {
    const composition = await selectComposition({ serveUrl, id: `${comp}-${a}`, puppeteerInstance });
    const dir = `out/stills/${cutName}-${a}`;
    fs.mkdirSync(dir, { recursive: true });
    for (const p of layout(cut)) {
      if (only && !only.includes(p.id)) continue;
      const fr = extra ? extra.split(",").map(Number) : [0.08, 0.5, 0.94];
      for (const f of fr) {
        const frame = p.from + Math.min(p.dur - 1, Math.round(p.dur * f));
        const out = `${dir}/${p.id}-${String(Math.round(f * 100)).padStart(2, "0")}.jpg`;
        await renderStill({ serveUrl, puppeteerInstance, composition, frame, output: out, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5 });
        console.log(out, frame);
      }
    }
  }
  await puppeteerInstance.close({ silent: true });
})();
