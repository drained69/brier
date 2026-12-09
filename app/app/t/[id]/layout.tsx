import type { Metadata } from "next";
import { loadThesisCard } from "@/lib/server";

/** Per-thesis link previews: the page itself is a client component, so its metadata lives here. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const image = `/api/og/${encodeURIComponent(id)}`;
  try {
    const c = await loadThesisCard(Number(id));
    const title = `${c.title} · Brier`;
    const description =
      c.status === "settled"
        ? `Settled from Pyth prices: the book finished ${c.excessPct >= 0 ? "+" : ""}${c.excessPct.toFixed(2)}% against ${c.bench}.`
        : `An AI desk trades this thesis on Solana. Back it, fade it or copy it: will the book beat ${c.bench} by +${c.targetPct.toFixed(1)}%?`;
    return {
      title,
      description,
      openGraph: { title, description, images: [image], type: "website" },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  } catch {
    return { title: `Thesis #${id} · Brier` };
  }
}

export default function ThesisLayout({ children }: { children: React.ReactNode }) {
  return children;
}
