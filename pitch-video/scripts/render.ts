/**
 * Final exports: main + teaser in 16:9 and 9:16, H.264 at 24 Mbps, plus the cover PNG.
 *   npx tsx scripts/render.ts [Main-16x9,...]
 */
import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const ids = process.argv[2]?.split(",") ?? ["Main-16x9", "Main-9x16", "Teaser-16x9", "Teaser-9x16"];
const NAME: Record<string, string> = {
  "Main-16x9": "brier-pitch-1920x1080.mp4",
  "Main-9x16": "brier-pitch-1080x1920.mp4",
  "Teaser-16x9": "brier-teaser-1920x1080.mp4",
  "Teaser-9x16": "brier-teaser-1080x1920.mp4",
};

(async () => {
  fs.mkdirSync("out", { recursive: true });
  const browserExecutable = process.env.BROWSER ?? "/Users/uba/.cache/puppeteer/chrome-headless-shell/mac_arm-131.0.6778.204/chrome-headless-shell-mac-arm64/chrome-headless-shell";
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
  for (const id of ids) {
    const composition = await selectComposition({ serveUrl, id, browserExecutable });
    if (id.startsWith("Main")) {
      const png = `out/brier-cover-${composition.width}x${composition.height}.png`;
      await renderStill({ serveUrl, browserExecutable, composition, frame: 0, output: png, imageFormat: "png" });
      console.log("cover", png);
    }
    let last = -1;
    await renderMedia({
      serveUrl, browserExecutable, composition, codec: "h264", outputLocation: `out/${NAME[id]}`,
      videoBitrate: "24M", x264Preset: "slow", audioBitrate: "320k", audioCodec: "aac", pixelFormat: "yuv420p",
      concurrency: 8,
      onProgress: ({ progress }) => {
        const p = Math.floor(progress * 10);
        if (p !== last) { last = p; console.log(id, `${p * 10}%`); }
      },
    });
    console.log("done", NAME[id]);
  }
})();
