// Same families as the app (app/app/layout.tsx), served locally so renders never wait on Google Fonts.
import { continueRender, delayRender, staticFile } from "remotion";

export const display = "Space Grotesk";
export const sans = "Inter";
export const mono = "Geist Mono";

const files: [string, string, string][] = [
  [display, "500", "SpaceGrotesk-500"], [display, "700", "SpaceGrotesk-700"],
  [sans, "400", "Inter-400"], [sans, "500", "Inter-500"], [sans, "600", "Inter-600"],
  [mono, "400", "GeistMono-400"], [mono, "500", "GeistMono-500"],
];
if (typeof document !== "undefined") {
  const h = delayRender("local fonts");
  Promise.all(
    files.map(([fam, w, f]) => new FontFace(fam, `url(${staticFile(`fonts/${f}.woff2`)}) format("woff2")`, { weight: w }).load().then((ff) => document.fonts.add(ff))),
  ).then(() => continueRender(h), (e) => { console.error(e); continueRender(h); });
}
