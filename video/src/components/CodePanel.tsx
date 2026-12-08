import React from "react";
import { useCurrentFrame } from "remotion";
import snippetsJson from "../generated/snippets.json";
import { mono, sans } from "../fonts";
import { RADIUS, syntax, type Tokens } from "../theme";
import type { SnippetId } from "../snippets.spec";
import { ease, lerp } from "./core";

type Line = { n: number; text: string } | { gap: true };
const SNIPS = snippetsJson as unknown as Record<string, { file: string; lines: Line[]; maxLen: number }>;
export const snippet = (id: SnippetId) => SNIPS[id];

// ------------------------------------------------------------------ syntax highlighting
const KW = new Set([
  "pub", "fn", "let", "mut", "if", "else", "for", "in", "match", "return", "struct", "impl", "use", "const", "async", "await", "while", "new", "true",
  "false", "None", "Some", "Ok", "Err", "self", "Self", "as", "type", "export", "class", "private", "throw", "try", "catch", "break", "continue", "of",
  "function", "import", "from", "derive",
]);
type Span = { text: string; color: string };
export function highlight(text: string, t: Tokens): Span[] {
  const s = syntax(t);
  const out: Span[] = [];
  const re = /(\/\/.*$)|(b?"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/[^/\s][^/]*\/[gimsuy]*(?=[),;]))|(\b\d[\d_]*(?:\.\d+)?(?:e\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*!?)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const [all, com, str, num, word, ws] = m;
    let color = s.punct;
    if (com) color = s.comment;
    else if (str) color = s.string;
    else if (num) color = s.number;
    else if (word) {
      if (word.endsWith("!")) color = s.macro;
      else if (KW.has(word)) color = s.keyword;
      else if (/^[A-Z]/.test(word)) color = s.type;
      else color = s.ident;
    } else if (ws) color = s.ident;
    if (all === "…") color = t.faint;
    out.push({ text: all, color });
  }
  return out;
}

// ------------------------------------------------------------------ panel
export type Focus = { at: number; lines: number[] | null; zoom?: number };
export type Callout = { at: number; until?: number; line: number; token: string; label: string; tone?: "accent" | "yes" | "no" | "warn"; below?: boolean; nth?: number };

export const CodePanel: React.FC<{
  id: SnippetId; t: Tokens; x: number; y: number; w: number; h?: number; appear: number; reveal?: "type" | "fade"; revealDur?: number;
  focus?: Focus[]; callouts?: Callout[]; maxFs?: number; minFs?: number; exit?: number;
}> = ({ id, t, x, y, w, h, appear, reveal = "fade", revealDur = 36, focus = [], callouts = [], maxFs = 31, minFs = 28, exit }) => {
  const f = useCurrentFrame();
  const sn = snippet(id);
  const padX = 34;
  const gutterChars = 4;
  const fs = Math.max(minFs, Math.min(maxFs, (w - padX * 2 - 22) / ((sn.maxLen + gutterChars) * 0.6)));
  const cw = fs * 0.6;
  const lh = Math.round(fs * 1.6);
  const gutterW = gutterChars * cw + 22;
  const tabH = 60;
  const padY = 26;

  // row layout
  let yy = 0;
  const rows = sn.lines.map((l) => {
    const r = { l, y: yy, h: "gap" in l ? Math.round(lh * 0.55) : lh };
    yy += r.h;
    return r;
  });
  const bodyH = yy + padY * 2;
  const panelH = tabH + bodyH;
  const top = h ? y + Math.max(0, (h - panelH) / 2) : y;

  // appearance
  const a = ease(f, appear, 14);
  const out = exit === undefined ? 0 : ease(f, exit, 12);
  if (a <= 0 || out >= 1) return null;
  const totalChars = sn.lines.reduce((n, l) => n + ("gap" in l ? 0 : l.text.length), 0);
  const typed = reveal === "type" ? Math.floor(totalChars * Math.min(1, Math.max(0, (f - appear - 6) / revealDur))) : Infinity;

  // focus: blend between the previous and the current focus state
  const fi = focus.filter((x) => x.at <= f).length - 1;
  const cur = fi >= 0 ? focus[fi] : null;
  const prev = fi >= 1 ? focus[fi - 1] : null;
  const k = cur ? ease(f, cur.at, 14) : 0;
  const opOf = (st: Focus | null, n: number) => (!st || !st.lines ? 1 : st.lines.includes(n) ? 1 : 0.3);
  const centerOf = (st: Focus | null) => {
    if (!st || !st.lines) return bodyH / 2;
    const rs = rows.filter((r) => "n" in r.l && st.lines!.includes((r.l as { n: number }).n));
    if (!rs.length) return bodyH / 2;
    return padY + (rs[0].y + rs[rs.length - 1].y + rs[rs.length - 1].h) / 2;
  };
  const zoom = lerp(prev?.zoom ?? 1, cur?.zoom ?? 1, k);
  const originY = lerp(centerOf(prev), centerOf(cur), k);

  let charsLeft = typed;
  const fileName = sn.file.split("/").pop()!;
  const dir = sn.file.slice(0, sn.file.length - fileName.length);

  return (
    <div style={{ position: "absolute", left: x, top, width: w, height: panelH, borderRadius: RADIUS, background: t.panel, border: `1px solid ${t.lineStrong}`,
      boxShadow: "0 30px 80px rgba(0,0,0,0.45)", overflow: "hidden", opacity: a * (1 - out), transform: `translateY(${(1 - a) * 24}px)` }}>
      {/* tab bar */}
      <div style={{ height: tabH, display: "flex", alignItems: "center", gap: 18, padding: "0 22px", borderBottom: `1px solid ${t.line}`, background: t.panel2 }}>
        <div style={{ display: "flex", gap: 9 }}>
          {["#ff5f57", "#febc2e", "#28c840"].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 13, background: c, opacity: 0.85 }} />)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 18px", borderRadius: 10, background: t.panel, border: `1px solid ${t.line}` }}>
          <span style={{ fontFamily: mono, fontSize: 22, color: t.ink }}>{fileName}</span>
        </div>
        <span style={{ fontFamily: mono, fontSize: 19, color: t.faint }}>{dir}</span>
      </div>
      {/* code body with camera */}
      <div style={{ position: "relative", height: bodyH, transform: `scale(${zoom})`, transformOrigin: `50% ${originY}px` }}>
        {rows.map((r, i) => {
          if ("gap" in r.l) {
            return <div key={i} style={{ position: "absolute", left: padX, right: padX, top: padY + r.y + r.h / 2, borderTop: `1px dashed ${t.lineStrong}` }} />;
          }
          const l = r.l;
          const op = lerp(opOf(prev, l.n), opOf(cur, l.n), k);
          const hi = lerp(prev?.lines?.includes(l.n) ? 1 : 0, cur?.lines?.includes(l.n) ? 1 : 0, k);
          const spans = highlight(l.text, t);
          const visible = Math.max(0, Math.min(l.text.length, charsLeft));
          charsLeft -= l.text.length;
          let used = 0;
          return (
            <div key={i} style={{ position: "absolute", left: 0, right: 0, top: padY + r.y, height: lh, display: "flex", alignItems: "center" }}>
              <div style={{ position: "absolute", inset: 0, background: t.accent, opacity: 0.1 * hi }} />
              <div style={{ position: "absolute", left: 0, top: 4, bottom: 4, width: 4, background: t.accent, opacity: hi }} />
              <span style={{ width: gutterW + padX, paddingLeft: padX, fontFamily: mono, fontSize: fs * 0.82, color: t.faint, opacity: 0.55 + 0.45 * hi, flex: "none" }}>
                {l.n}
              </span>
              <span style={{ fontFamily: mono, fontSize: fs, whiteSpace: "pre", opacity: op }}>
                {spans.map((sp, j) => {
                  const take = Math.max(0, Math.min(sp.text.length, visible - used));
                  used += sp.text.length;
                  return take > 0 ? <span key={j} style={{ color: sp.color }}>{sp.text.slice(0, take)}</span> : null;
                })}
                {reveal === "type" && visible > 0 && visible < l.text.length && (
                  <span style={{ display: "inline-block", width: cw * 0.55, height: fs * 1.05, background: t.accent, verticalAlign: "middle" }} />
                )}
              </span>
            </div>
          );
        })}
        {/* callouts point at exact tokens (monospace: column * char width) */}
        {callouts.map((c, i) => {
          const r = rows.find((rr) => "n" in rr.l && rr.l.n === c.line);
          if (!r || "gap" in r.l) return null;
          let col = -1;
          for (let n = 0; n <= (c.nth ?? 0); n++) col = r.l.text.indexOf(c.token, col + 1);
          if (col < 0) throw new Error(`callout token "${c.token}" not on line ${c.line} of ${id}`);
          const vis = Math.min(ease(f, c.at, 10), c.until === undefined ? 1 : 1 - ease(f, c.until, 8));
          if (vis <= 0) return null;
          const tx = padX + gutterW + col * cw;
          const tw = c.token.length * cw;
          const ty = padY + r.y;
          const tone = t[c.tone ?? "accent"];
          const draw = ease(f, c.at, 12);
          const lineEnd = padX + gutterW + r.l.text.length * cw;
          const side = lineEnd + 26 + c.label.length * 12.5 + 40 < w - 12;
          return (
            <React.Fragment key={i}>
              <div style={{ position: "absolute", left: tx - 4, top: ty + 4, width: tw + 8, height: lh - 8, borderRadius: 8, border: `2px solid ${tone}`,
                opacity: vis, clipPath: `inset(0 ${(1 - draw) * 100}% 0 0)` }} />
              <div style={{ position: "absolute", ...(side ? { left: lineEnd + 26, top: ty + (lh - 44) / 2 } : { left: Math.max(8, Math.min(tx, w - 520)), top: c.below ? ty + lh + 8 : ty - 52 }), opacity: vis,
                transform: side ? `translateX(${(1 - vis) * -10}px)` : `translateY(${(1 - vis) * (c.below ? -8 : 8)}px)` }}>
                <span style={{ display: "inline-block", padding: "7px 16px", borderRadius: 999, background: tone, color: "#0c0c0c", fontFamily: sans, fontWeight: 600,
                  fontSize: 22, whiteSpace: "nowrap", boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }}>
                  {c.label}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/** Height a panel will take for a snippet at a given width (for layout). */
export function panelHeight(id: SnippetId, w: number, maxFs = 31, minFs = 28) {
  const sn = snippet(id);
  const fs = Math.max(minFs, Math.min(maxFs, (w - 34 * 2 - 22) / ((sn.maxLen + 4) * 0.6)));
  const lh = Math.round(fs * 1.6);
  const rows = sn.lines.reduce((n, l) => n + ("gap" in l ? Math.round(lh * 0.55) : lh), 0);
  return 60 + rows + 52;
}
