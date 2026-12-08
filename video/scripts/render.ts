/** Render stills (STILLS=frame,frame,...) or the full YouTube cut. */
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const root = path.join(import.meta.dirname, "..");
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const id = process.env.COMP ?? "Technical";
const comp = await selectComposition({ serveUrl, id });
if (process.env.STILLS) {
  for (const fr of process.env.STILLS.split(",").map(Number)) {
    await renderStill({ composition: comp, serveUrl, frame: fr, output: path.join(root, "out/stills", `f${fr}.png`), scale: 0.5 });
  }
  console.log("stills done");
} else {
  const out = path.join(root, "out", process.env.OUT ?? "brier-technical-1920x1080.mp4");
  let last = -1;
  await renderMedia({
    composition: comp, serveUrl, codec: "h264", outputLocation: out, crf: 16, audioBitrate: "320k", concurrency: 8, x264Preset: "slow",
    onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; console.log(`${p * 10}%`); } },
  });
  console.log("done", out);
}
