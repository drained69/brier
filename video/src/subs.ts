/** Split VO cues into subtitle chunks of at most 2 lines (shared by the burn-in and the .srt). */
export type Chunk = { start: number; end: number; lines: string[] };

export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if (cur && (cur + " " + w).length > max) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  return out;
}

export function chunks(cues: { text: string; start: number; end: number }[], maxLine = 46): Chunk[] {
  const res: Chunk[] = [];
  for (const c of cues) {
    // Prefer sentence boundaries, then pack lines two at a time.
    const sentences = c.text.match(/[^.!?:]+[.!?:]?(\s|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [c.text];
    const groups: string[][] = [];
    for (const s of sentences) {
      const lines = wrap(s, maxLine);
      for (let i = 0; i < lines.length; i += 2) {
        const g = lines.slice(i, i + 2);
        const last = groups.at(-1);
        // merge a short sentence into the previous group if it still fits on 2 lines
        if (i === 0 && last && last.length === 1 && g.length === 1 && wrap(last[0] + " " + g[0], maxLine).length <= 2) {
          groups[groups.length - 1] = wrap(last[0] + " " + g[0], maxLine);
        } else groups.push(g);
      }
    }
    const total = groups.reduce((n, g) => n + g.join(" ").length, 0);
    let t = c.start;
    for (const g of groups) {
      const d = ((c.end - c.start) * g.join(" ").length) / total;
      res.push({ start: Math.round(t), end: Math.round(t + d), lines: g });
      t += d;
    }
  }
  return res;
}
