import { ImageResponse } from "next/og";
import { loadThesisCard } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Share card for a thesis: title, question and live YES odds. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let c: Awaited<ReturnType<typeof loadThesisCard>> | null = null;
  try {
    c = await loadThesisCard(Number(id));
  } catch {
    /* render a generic card */
  }
  const yes = c?.yes ?? null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0f1013", color: "#ecebe6", padding: 56, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 28, color: "#7c93ff" }}>THESIS DESK</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 60, fontWeight: 700, lineHeight: 1.05 }}>{c?.title ?? "Thesis Desk"}</div>
          <div style={{ fontSize: 30, color: "#9497a0", marginTop: 16 }}>
            {c ? `Will the AI's book beat ${c.bench} by ${c.targetPct >= 0 ? "+" : ""}${c.targetPct.toFixed(1)}%?` : "Type a belief. An agent trades it. The market scores it."}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {yes !== null ? (
            <>
              <div style={{ display: "flex", fontSize: 72, fontWeight: 700, color: "#4cc38a" }}>{`${(yes * 100).toFixed(0)}% YES`}</div>
              <div style={{ display: "flex", width: 420, height: 18, borderRadius: 9, background: "#ff7a5c", overflow: "hidden" }}>
                <div style={{ width: `${yes * 100}%`, background: "#4cc38a" }} />
              </div>
            </>
          ) : (
            <div style={{ display: "flex", fontSize: 36, color: "#9497a0" }}>{c?.status === "drafting" ? "Agent is researching…" : "Market opening soon"}</div>
          )}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
