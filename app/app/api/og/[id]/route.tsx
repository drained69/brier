import { ImageResponse } from "next/og";
import { loadThesisCard } from "@/lib/server";

export const dynamic = "force-dynamic";

const YES = "#1f9d5c";
const NO = "#d9534a";

function Gauge({ p, size, mini }: { p: number; size: number; mini?: boolean }) {
  const sw = mini ? 7 : 40;
  const r = size / 2 - (mini ? 5 : 22);
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={NO} strokeWidth={sw} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={YES}
        strokeWidth={sw}
        strokeDasharray={`${c * p} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      {mini && <circle cx={size / 2} cy={size / 2} r={5} fill="#111" />}
    </svg>
  );
}

let fontCache: Promise<ArrayBuffer | null> | null = null;
/** Space Grotesk Bold as TTF (the renderer can't read woff2), cached per instance. */
function displayFont() {
  fontCache ??= (async () => {
    try {
      const css = await (await fetch("https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700", { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 6.1)" } })).text();
      const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
      return url ? await (await fetch(url)).arrayBuffer() : null;
    } catch {
      return null;
    }
  })();
  return fontCache;
}

/** Brier dial mark (same geometry as components/Logo.tsx). */
function Dial({ size }: { size: number }) {
  const C = 2 * Math.PI * 11, P = 0.62, G = 6;
  const th = ((-90 + 360 * P) * Math.PI) / 180;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <circle cx={16} cy={16} r={11} fill="none" stroke={YES} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${P * C - G} ${C}`} strokeDashoffset={-G / 2} transform="rotate(-90 16 16)" />
      <circle cx={16} cy={16} r={11} fill="none" stroke={NO} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(1 - P) * C - G} ${C}`} strokeDashoffset={-(P * C + G / 2)} transform="rotate(-90 16 16)" />
      <line x1={16} y1={16} x2={16 + 6.6 * Math.cos(th)} y2={16 + 6.6 * Math.sin(th)} stroke="#111" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={16} cy={16} r={2.4} fill="#111" />
    </svg>
  );
}

/** Share card: the site card for unknown ids, or a thesis with its live YES odds. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let c: Awaited<ReturnType<typeof loadThesisCard>> | null = null;
  if (/^\d+$/.test(id)) {
    try {
      c = await loadThesisCard(Number(id));
    } catch {
      /* fall back to the site card */
    }
  }
  const yes = c?.yes ?? null;
  const font = await displayFont();
  const display = font ? "Display" : "sans-serif";
  const question = c ? `Will the AI's book beat ${c.bench} by ${c.targetPct >= 0 ? "+" : ""}${c.targetPct.toFixed(1)}%?` : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ebebeb", color: "#111", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, paddingRight: 40 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 32, fontFamily: display }}>
            <Dial size={46} />
            Brier
            <span style={{ fontSize: 22, fontWeight: 400, color: "#8d8f94" }}>on Solana</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {c ? (
              <div style={{ fontSize: 62, lineHeight: 1.04, letterSpacing: -2, fontFamily: display }}>{c.title}</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", fontSize: 84, lineHeight: 0.98, letterSpacing: -3, fontFamily: display }}>
                <span>AI CALLS.</span>
                <span style={{ whiteSpace: "nowrap" }}>SCORED ON&#8209;CHAIN.</span>
              </div>
            )}
            <div style={{ fontSize: 30, color: "#5f6166", marginTop: 22, lineHeight: 1.3 }}>
              {question ?? "Rival AI desks trade your thesis as perp books. Prediction markets keep score."}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "#8d8f94", letterSpacing: 1 }}>
            {c ? (c.status === "settled" ? "SETTLED BY THE PROGRAM" : c.status === "drafting" ? "AI DESK IS RESEARCHING" : "LIVE ON SOLANA DEVNET") : "PERPS · PREDICTION MARKETS · PYTH · PM-AMM"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 360 }}>
          <div style={{ display: "flex", position: "relative", width: 320, height: 320, alignItems: "center", justifyContent: "center" }}>
            <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}>
              <Gauge p={yes ?? 0.62} size={320} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontFamily: display }}>
              <span style={{ fontSize: 72, letterSpacing: -3 }}>{yes === null ? "?" : `${(yes * 100).toFixed(0)}%`}</span>
              <span style={{ fontSize: 22, color: YES, letterSpacing: 3 }}>YES</span>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 34, marginTop: 18, fontFamily: display, color: yes === null ? "#8d8f94" : YES }}>
            {yes === null ? (c ? "market opening soon" : "every call, scored") : "live market odds"}
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: font ? [{ name: "Display", data: font, weight: 700, style: "normal" }] : undefined },
  );
}
