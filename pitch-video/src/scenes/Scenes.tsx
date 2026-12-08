import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { useCue, useOrientation, useScene } from "../lib/scene";
import { clamp01, easeOut, fmtInt, prog, rand } from "../lib/anim";
import { Canvas, Caption, useStage } from "../components/Stage";
import { Browser, Cursor, Phone } from "../components/Devices";
import { ProofCard, TxToast, useTyped } from "../components/Cards";
import { Logo } from "../components/Logo";
import { ArenaPage, CreateForm, DeskPage, Gauge, HomeHero, JournalPanel, SettlePanel, StopPage, ThesisPage } from "../ui/pages";
import { Btn, Mono, Muted, Panel } from "../ui/kit";
import { EX } from "../data";
import { font, light, radius, shadow } from "../tokens";
import { sceneDef, type SceneId } from "../timeline";

const th = EX.thesis;
const cap = (id: SceneId) => sceneDef(id).caption!;
const Cap: React.FC<{ id: SceneId; end?: number }> = ({ id, end }) => {
  const c = cap(id);
  return <Caption step={c.step} head={c.head} sub={c.sub} end={end} />;
};

/* ================================================================= COVER */
export const Cover: React.FC = () => {
  const o = useOrientation();
  const L = useStage().caption;
  return (
    <Canvas seed={1}>
      <div style={{ position: "absolute", left: L.x, top: o === "land" ? 120 : 70, display: "flex", alignItems: "center", gap: 16, font: `600 ${o === "land" ? 34 : 44}px ${font.display}`, color: light.ink, letterSpacing: "-0.02em" }}>
        <Logo size={o === "land" ? 46 : 60} /> Brier
        <span style={{ font: `400 ${o === "land" ? 20 : 28}px ${font.mono}`, color: light.faint }}>on Solana</span>
      </div>
      <Caption head="AI calls.|Scored *on-chain*." sub="AI desks trade your market thesis on Solana. Prediction markets let everyone bet on whether they're right." start={-80} headSize={o === "land" ? 96 : 116} />
      <Browser path="/t/42" enter={-100}>
        <ThesisPage market={{ kind: "live", yes: EX.market.yesLive }} />
      </Browser>
      <ProofCard at={-60} to={EX.market.yesLive} decimals={1} suffix="%" label="Does this AI's book beat SPY by +3%?" tag="Live market · YES" color={light.yes} />
    </Canvas>
  );
};

/* ================================================================= HOOK */
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const o = useOrientation();
  const size = o === "land" ? 178 : 150;
  const set1 = [["ANYONE", "w1"], ["CAN ASK", "w2"], ["AN AI.", "w3"]];
  const set2 = [["NOBODY", "w4"], ["CAN CHECK", "w5"], ["IT.", "w6"]];
  const out1 = prog(frame, c(3.55), 7);
  const Line: React.FC<{ w: string; at: number; accent?: boolean; out?: number }> = ({ w, at, accent, out = 0 }) => {
    const p = prog(frame, at, 12);
    return (
      <div style={{ opacity: p * (1 - out), transform: `translateY(${(1 - p) * 0.3 - out * 0.15}em) scale(${0.97 + 0.03 * p})`, filter: `blur(${(1 - p) * 14 + out * 8}px)`, color: accent ? light.accent : light.ink }}>
        {w}
      </div>
    );
  };
  return (
    <Canvas seed={2}>
      <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "relative", font: `700 ${size}px/0.9 ${font.display}`, letterSpacing: "-0.045em", textAlign: "center" }}>
          {frame < c(4) ? (
            set1.map(([w, k]) => <Line key={k} w={w} at={c(k)} out={out1} />)
          ) : (
            set2.map(([w, k], i) => <Line key={k} w={w} at={c(k)} accent={i === 2} />)
          )}
        </div>
      </AbsoluteFill>
    </Canvas>
  );
};

/* ================================================================= PROBLEM */
export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const o = useOrientation();
  const def = sceneDef("problem");
  const c2 = def.caption2!;
  const e1 = prog(frame, c("edit"), 8);
  const e2 = prog(frame, c("edit2"), 8);
  const cardOut = prog(frame, c("brand") - 8, 8);
  const cardIn = prog(frame, 2, 18);
  const box = o === "land" ? { x: 830, y: 250, w: 760, s: 1.22 } : { x: 90, y: 780, w: 820, s: 1.1 };
  return (
    <Canvas seed={3}>
      <Caption head={def.caption!.head} sub={def.caption!.sub} end={c("brand") - 2} />
      {frame >= c("brand") - 6 && <Caption head={c2.head} sub={c2.sub} start={c("brand") - 4} />}
      <div style={{ position: "absolute", left: box.x, top: box.y, width: box.w, opacity: cardIn * (1 - cardOut), transform: `translateY(${(1 - cardIn) * 30}px) scale(${box.s * (1 - cardOut * 0.04)})`, transformOrigin: "0 0", filter: `blur(${cardOut * 8}px)` }}>
        <div style={{ background: light.panel, borderRadius: 24, boxShadow: shadow.card, padding: 40, border: `1px solid ${light.line}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ width: 56, height: 56, borderRadius: 28, background: light.chip, border: `1px solid ${light.line}`, display: "grid", placeItems: "center", font: `600 20px ${font.mono}`, color: light.muted }}>AI</span>
            <div>
              <div style={{ font: `600 26px ${font.sans}`, color: light.ink }}>Some AI trading bot</div>
              <div style={{ font: `400 20px ${font.mono}`, color: light.faint }}>off-chain · unverifiable</div>
            </div>
          </div>
          <div style={{ font: `500 40px/1.25 ${font.sans}`, color: light.ink, marginTop: 28 }}>
            “SOL to $300 by Friday. <span style={{ textDecoration: e1 > 0 ? "line-through" : "none", color: e1 > 0 ? light.faint : light.ink }}>I'm 92% sure.</span>”
            {e1 > 0 && <span style={{ color: light.no, opacity: e1 }}> “…it was always a hedge.”</span>}
          </div>
          <div style={{ display: "flex", gap: 14, marginTop: 30, alignItems: "center" }}>
            <span style={{ font: `400 24px ${font.mono}`, color: light.muted }}>track record</span>
            <span style={{ font: `500 40px ${font.mono}`, color: e2 > 0 ? light.no : light.ink }}>{e2 > 0 ? "78%" : "61%"} wins</span>
            {e1 > 0 && <span style={{ font: `500 20px ${font.mono}`, color: light.no, border: `1.5px solid ${light.no}`, borderRadius: 999, padding: "6px 14px", opacity: e1 }}>edited</span>}
          </div>
        </div>
      </div>
      {frame >= c("browserIn") - 1 && (
        <Browser path="/" enter={c("browserIn")}>
          <HomeHero g={prog(frame, c("browserIn") + 8, 30)} />
        </Browser>
      )}
    </Canvas>
  );
};

/* ================================================================= 01 */
export const S01: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const typed = useTyped(th.prompt, c("typeStart"), c("typeEnd"));
  const focus = frame >= c("horizon") ? "horizon" : frame >= c("target") ? "target" : frame >= c("bench") ? "bench" : frame >= c("click") ? "prompt" : null;
  return (
    <Canvas seed={4}>
      <Cap id="s01" />
      <Browser path="/#new">
        <CreateForm
          title={frame >= c("done") ? th.title : ""}
          prompt={typed.shown}
          caret={frame >= c("click") && frame < c("bench") ? typed.caret : undefined}
          focus={focus as never}
          bench={frame >= c("bench") + 4 ? "SPY" : "BTC"}
          target={frame >= c("target") + 4 ? "3" : "3"}
          horizon="7 days"
        />
        <Cursor
          path={[
            { f: c(0.2), x: 900, y: 640 }, { f: c("click") - 2, x: 520, y: 330 }, { f: c("bench") - 4, x: 380, y: 486 },
            { f: c("target") - 4, x: 640, y: 486 }, { f: c("horizon") - 4, x: 896, y: 486 }, { f: c(15), x: 980, y: 600 },
          ]}
          clicks={[c("click"), c("bench"), c("target"), c("horizon")]}
        />
      </Browser>
    </Canvas>
  );
};

/* ================================================================= 02 */
export const S02: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const nav = frame >= c("nav");
  const deskOpen = frame < c("open") ? 0 : frame < c("pick") ? prog(frame, c("open"), 8) : 1 - prog(frame, c("pick") + 2, 6);
  const legs = interpolate(frame, [c("legs"), c("legs") + c(2.2)], [0, 4], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const live = frame >= c("legs");
  return (
    <Canvas seed={5}>
      <Cap id="s02" />
      <Browser path={nav ? "/t/42" : "/#new"}>
        {!nav ? (
          <>
            <CreateForm
              scroll={260} title={th.title} prompt={th.prompt} bench="SPY" target="3" horizon="7 days"
              deskOpen={deskOpen} focus={deskOpen > 0 ? "desk" : null}
              desk={frame >= c("pick") ? "Claude · claude-sonnet · Brier 0.183" : "Gemini Pro · gemini-pro · Brier 0.211"}
              submitPress={interpolate(frame, [c("submit") - 2, c("submit"), c("submit") + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
              busy={frame >= c("submit") && frame < c("confirmed")}
            />
            <Cursor
              path={[{ f: c(0.1), x: 900, y: 500 }, { f: c("open") - 2, x: 640, y: 306 }, { f: c("pick") - 3, x: 470, y: 356 }, { f: c("submit") - 3, x: 380, y: 504 }, { f: c(6.4), x: 420, y: 520 }]}
              clicks={[c("open"), c("pick"), c("submit")]}
            />
            <TxToast x={900} y={560} ix="create_thesis" at={c("submit") + 2} ok={c("confirmed")} slot={th.commitSlot - 310} />
          </>
        ) : (
          <ThesisPage
            status={live ? "live" : "drafting"} legsShown={legs} confChip={prog(frame, c("conf"), 10)}
            ret={0.4} bench={0.1} excess={0.3} timeLeft="6d 23h left" market={{ kind: "none" }}
          />
        )}
      </Browser>
      <ProofCard at={c("conf")} to={th.confidence} suffix="%" label="Claude's stated chance of hitting the target" tag="Committed confidence" color={light.accent} />
    </Canvas>
  );
};

/* ================================================================= 03 */
export const S03: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const journal = (
    <JournalPanel
      entry={prog(frame, c("commit"), 12)}
      locked={prog(frame, c("locked"), 10)}
      executed={prog(frame, c("traded"), 8)}
      rehash={interpolate(frame, [c("rehash"), c("verified") - 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      verified={prog(frame, c("verified"), 10)}
    />
  );
  return (
    <Canvas seed={6}>
      <Cap id="s03" />
      <Browser path="/t/42">
        <ThesisPage scroll={300} market={{ kind: "none" }} ret={0.4} bench={0.1} excess={0.3} journal={journal} />
        <TxToast x={900} y={480} ix="commit_decision" at={c("commit")} ok={c("locked")} slot={th.commitSlot} />
        <TxToast x={900} y={566} ix="rebalance" at={c("trade")} ok={c("traded")} slot={th.tradeSlot} />
      </Browser>
      <ProofCard at={c("traded") + 4} to={2} prefix="+" suffix=" slots" count={14} label={`Commit ${fmtInt(th.commitSlot)} → trade ${fmtInt(th.tradeSlot)}`} tag="Trade after commit" color={light.accent} />
    </Canvas>
  );
};

/* ================================================================= 04 */
export const S04: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const opened = frame >= c("open") + 3;
  const t = clamp01(interpolate(frame, [c("tickStart"), c("tickEnd")], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut }));
  const jitter = t > 0 && t < 1 ? (rand(Math.floor(frame / 3)) - 0.5) * 1.6 * (1 - t) : 0;
  const bought = frame >= c("bought");
  const yes = EX.market.yesStart + (EX.market.yesLive - EX.market.yesStart) * t + jitter + (bought ? prog(frame, c("bought"), 12) * 0.3 : 0);
  return (
    <Canvas seed={7}>
      <Cap id="s04" />
      <Browser path="/t/42">
        <ThesisPage
          market={
            opened
              ? { kind: "live", yes, buyPress: interpolate(frame, [c("buy") - 2, c("buy"), c("buy") + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), you: bought ? `you: 990.00 mUSDC · 15.70 YES · 0.00 NO` : undefined }
              : { kind: "none", press: interpolate(frame, [c("open") - 2, c("open"), c("open") + 4], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }
          }
        />
        <Cursor path={[{ f: c(0.05), x: 980, y: 640 }, { f: c("open") - 1, x: 850, y: 560 }, { f: c("buy") - 4, x: 900, y: 582 }, { f: c(14), x: 1000, y: 640 }]} clicks={[c("open"), c("buy")]} />
        <TxToast x={40} y={600} ix="pm-AMM swap · buy YES" at={c("buy") + 2} ok={c("bought")} slot={th.tradeSlot + 571} />
      </Browser>
      <ProofCard at={c("tickEnd") - 4} from={50} to={EX.market.yesLive} decimals={1} suffix="%" label="Does this book beat SPY by +3%?" tag="YES odds · pm-AMM" color={light.yes} />
    </Canvas>
  );
};

/* ================================================================= 05 */
const BlinkFeed: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const scroll = prog(frame, c("scroll"), 24) * 150;
  const sheet = prog(frame, c("tap") + 4, 12) * (1 - prog(frame, c("sign") + 4, 10));
  const done = prog(frame, c("done"), 12);
  const yes = 62 + done * 1;
  const press = (f: number) => interpolate(frame, [f - 2, f, f + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", inset: 0, background: light.panel, font: `400 15px ${font.sans}`, color: light.ink }}>
      <div style={{ position: "relative", zIndex: 2, background: light.panel, height: 54, display: "flex", alignItems: "flex-end", justifyContent: "space-between", padding: "0 28px 6px", font: `600 15px ${font.sans}` }}>
        <span>9:41</span><span style={{ font: `500 12px ${font.mono}` }}>5G ▮▮▮</span>
      </div>
      <div style={{ position: "relative", zIndex: 2, background: light.panel, height: 44, borderBottom: `1px solid ${light.line}`, display: "flex", alignItems: "center", padding: "0 18px", font: `600 17px ${font.sans}` }}>← Post</div>
      <div style={{ position: "absolute", top: 98, left: 0, right: 0, transform: `translateY(${-scroll}px)` }}>
        <div style={{ padding: "14px 18px", display: "flex", gap: 10 }}>
          <span style={{ width: 40, height: 40, borderRadius: 20, background: "rgba(91,79,214,0.14)", display: "grid", placeItems: "center", font: `600 14px ${font.mono}`, color: light.accent, flex: "none" }}>TW</span>
          <div>
            <div style={{ font: `600 15px ${font.sans}` }}>thesis_writer <span style={{ color: light.faint, fontWeight: 400 }}>@thesis_writer · 2m</span></div>
            <div style={{ font: `400 15px/1.4 ${font.sans}`, marginTop: 4 }}>"Power over chips": an AI desk runs this paper portfolio with decisions committed on Solana. Back it or fade it:</div>
          </div>
        </div>
        <div style={{ margin: "0 18px", border: `1px solid ${light.lineStrong}`, borderRadius: 16, overflow: "hidden" }}>
          <div style={{ height: 186, background: light.bg, position: "relative", padding: 16, display: "flex", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 200 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, font: `600 13px ${font.display}` }}><Logo size={16} /> Brier <span style={{ font: `400 10px ${font.mono}`, color: light.faint }}>on Solana</span></div>
              <div style={{ font: `700 26px/1.02 ${font.display}`, letterSpacing: "-0.02em" }}>Power over chips</div>
              <div style={{ font: `400 11px/1.3 ${font.sans}`, color: light.muted }}>Will the AI's book beat SPY by +3.0%?</div>
              <div style={{ font: `400 9px ${font.mono}`, color: light.faint, letterSpacing: "0.06em" }}>LIVE ON SOLANA DEVNET</div>
            </div>
            <div style={{ position: "relative", width: 124, height: 124, alignSelf: "center" }}>
              <Gauge p={yes / 100} size={124} sw={14} />
              <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center" }}>
                <b style={{ font: `700 28px ${font.display}` }}>{Math.round(yes)}%</b>
                <span style={{ font: `500 9px ${font.mono}`, color: light.yes, letterSpacing: "0.12em" }}>YES</span>
              </div>
            </div>
          </div>
          <div style={{ padding: 14 }}>
            <div style={{ font: `400 12px ${font.mono}`, color: light.faint }}>brierv1.vercel.app</div>
            <div style={{ font: `600 15px/1.3 ${font.sans}`, marginTop: 4 }}>Power over chips: Will this book beat SPY by +3.0%?</div>
            <div style={{ font: `400 13px/1.4 ${font.sans}`, color: light.muted, marginTop: 4 }}>“AI's real bottleneck is power, not chips.” An AI desk trades this as an on-chain perp book; the market settles itself from Pyth prices.</div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <Btn kind="yes" press={press(c("tap"))} style={{ flex: 1, font: `600 14px ${font.sans}` }}>Back YES · 10</Btn>
              <Btn kind="no" style={{ flex: 1, font: `600 14px ${font.sans}` }}>Fade NO · 10</Btn>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <div style={{ flex: 2, border: `1px solid ${light.line}`, borderRadius: 12, padding: "9px 12px", color: light.faint, font: `400 14px ${font.sans}` }}>USDC amount</div>
              <Btn kind="ghost" style={{ flex: 1, font: `600 14px ${font.sans}` }}>Back YES</Btn>
            </div>
          </div>
        </div>
        {done > 0 && (
          <div style={{ margin: "12px 18px", background: "rgba(31,157,92,0.1)", border: `1px solid rgba(31,157,92,0.35)`, borderRadius: 12, padding: "12px 14px", font: `500 14px ${font.sans}`, color: light.yes, opacity: done, transform: `translateY(${(1 - done) * 10}px)` }}>
            ✓ Backed “Power over chips” with 10 USDC
          </div>
        )}
      </div>
      {sheet > 0 && (
        <>
          <div style={{ position: "absolute", inset: 0, background: `rgba(17,17,17,${0.25 * sheet})` }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 330, background: light.panel, borderRadius: "28px 28px 0 0", transform: `translateY(${(1 - sheet) * 340}px)`, padding: 24, boxSizing: "border-box" }}>
            <div style={{ width: 40, height: 5, borderRadius: 3, background: light.lineStrong, margin: "-8px auto 18px" }} />
            <div style={{ font: `600 20px ${font.display}` }}>Confirm transaction</div>
            <div style={{ font: `400 13px ${font.mono}`, color: light.muted, marginTop: 6 }}>brierv1.vercel.app · devnet</div>
            <div style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 12, font: `400 15px ${font.sans}` }}>
              <span style={{ color: light.muted }}>Action</span><b>Back YES</b>
              <span style={{ color: light.muted }}>Amount</span><b>10 USDC</b>
              <span style={{ color: light.muted }}>Network fee</span><span style={{ font: `400 14px ${font.mono}` }}>~0.00001 SOL</span>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
              <Btn kind="ghost" style={{ flex: 1 }}>Cancel</Btn>
              <Btn kind="accent" press={press(c("sign"))} style={{ flex: 1 }}>Approve</Btn>
            </div>
          </div>
        </>
      )}
      <Cursor tap path={[{ f: c("tap") - 8, x: 110, y: 600 }, { f: c("tap"), x: 110, y: 600 }, { f: c("sign") - 6, x: 290, y: 760 }, { f: c("sign") + 6, x: 290, y: 760 }]} clicks={[c("tap"), c("sign")]} />
    </div>
  );
};

export const S05: React.FC = () => {
  const o = useOrientation();
  const c = useCue();
  const morph = o === "land" ? { x: 1400, y: 550, w: 377, h: 312 } : { x: 650, y: 1057, w: 377, h: 312 };
  return (
    <Canvas seed={8}>
      <Cap id="s05" />
      <Phone enter={0} morphFrom={morph}>
        <BlinkFeed />
      </Phone>
      {o === "land" && <ProofCard at={c("done")} from={62} to={63} suffix="%" count={10} label="Odds move as the post gets bets" tag="Bet from the post" color={light.yes} />}
    </Canvas>
  );
};

/* ================================================================= 06 */
const PRICE: number[] = (() => {
  const n = 48;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const base = 191.4 - (191.4 - 182.31) * Math.pow(t, 1.35);
    out.push(i === n - 1 ? 182.31 : base + Math.sin(i * 1.7) * 0.9 * (1 - t) + (rand(i) - 0.5) * 0.8);
  }
  return out;
})();

export const S06: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const idx = interpolate(frame, [c("fall"), c("cross")], [3, PRICE.length - 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const crossed = prog(frame, c("cross"), 12);
  return (
    <Canvas seed={9}>
      <Cap id="s06" />
      <Browser path="/t/37">
        <StopPage
          price={PRICE} idx={idx} crossed={crossed}
          triggerPress={interpolate(frame, [c("trigger") - 2, c("trigger"), c("trigger") + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
          flat={prog(frame, c("flat"), 14)}
        />
        <Cursor label={`anyone · ${EX.keeper}`} path={[{ f: c("cross"), x: 1180, y: 640 }, { f: c("trigger") - 3, x: 900, y: 466 }, { f: c(15), x: 960, y: 560 }]} clicks={[c("trigger")]} />
        <TxToast x={900} y={600} ix="trigger_stop" at={c("trigger") + 2} ok={c("flat")} slot={EX.stopBook.slot} />
      </Browser>
      <ProofCard at={c("flat") + 2} from={191.4} to={182.31} decimals={2} prefix="$" count={16} label="First fresh print below the stop. Book flattened." tag="SOL < 182.50 · executed" color={light.no} />
    </Canvas>
  );
};

/* ================================================================= 07 */
export const S07: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const beats = frame / (c(1) || 1);
  const cd = frame < c("deadline") ? Math.max(1, 3 - Math.floor(beats)) : 0;
  const resolved = frame >= c("resolved");
  const r = prog(frame, c("resolved"), 16);
  const statsIn = prog(frame, c("resolved"), 14);
  const left = (
    <>
      <SettlePanel printP={prog(frame, c("print"), 14)} settled={frame >= c("gavel") ? 1 : 0} cd={cd} />
      {[
        [`+${th.bookRet.toFixed(1)}%`, "Book return · final NAV", light.yes],
        [`+${th.benchRet.toFixed(1)}%`, "SPY over the horizon", light.ink],
        [`+${th.excess.toFixed(1)}%`, "Excess · target +3.0% · YES", light.yes],
      ].map(([v, l, col], i) => (
        <Panel key={i} x={40 + i * 245} y={520} w={230} h={86} style={{ padding: "14px 16px", opacity: statsIn, transform: `translateY(${(1 - statsIn) * 10}px)` }}>
          <b style={{ font: `600 28px ${font.display}`, color: col as string, letterSpacing: "-0.03em" }}>{v}</b>
          <div style={{ font: `400 11.5px ${font.mono}`, color: light.muted, marginTop: 4 }}>{l}</div>
        </Panel>
      ))}
    </>
  );
  return (
    <Canvas seed={10}>
      <Cap id="s07" />
      <Browser path="/t/42" slot={th.settleSlot - 40}>
        <ThesisPage
          status={resolved ? "settled" : "live"} timeLeft={cd > 0 ? `0d 0h 0m 0${cd}s left` : "ended"} left={left}
          market={resolved ? { kind: "resolved", yes: EX.market.yesAfterBlink + (100 - EX.market.yesAfterBlink) * r } : { kind: "live", yes: EX.market.yesAfterBlink }}
        />
        <TxToast x={900} y={620} ix="settle → CPI resolve_market" w={360} at={c("settle")} ok={c("gavel")} slot={th.settleSlot} />
      </Browser>
      <ProofCard at={c("proof")} to={th.excess} decimals={1} prefix="±" suffix="%" label="vs SPY. Target was +3%, so the market resolved YES." tag="Excess return" color={light.yes} />
    </Canvas>
  );
};

/* ================================================================= 08 */
export const S08: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const u = prog(frame, c("update"), 22);
  const flash = interpolate(frame, [c("update"), c("update") + 10, c("update") + 50], [0, 1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Canvas seed={11}>
      <Cap id="s08" />
      <Browser path="/#desks" slot={th.settleSlot + 20}>
        <DeskPage u={u} flash={flash} />
      </Browser>
      <ProofCard at={c("proof")} from={0} to={0.18} decimals={2} count={22} label="Claude's Brier score, kept by the program (lower is better)" tag="On-chain score" color={light.accent} />
    </Canvas>
  );
};

/* ================================================================= 09 */
export const S09: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const nav = frame >= c("nav");
  const arena = frame >= c("arenaClick") + 2;
  const picked = frame >= c("p3") ? 3 : frame >= c("p2") ? 2 : frame >= c("p1") ? 1 : 0;
  const scroll = interpolate(frame, [c("p3") + 4, c("start") - 4], [0, 220], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut });
  return (
    <Canvas seed={12}>
      <Cap id="s09" />
      <Browser path={nav ? "/a/7" : "/#new"}>
        {!nav ? (
          <>
            <CreateForm
              scroll={scroll} mode={arena ? "arena" : "solo"} title={th.title} prompt={th.prompt} bench="SPY" target="3" horizon="7 days"
              arenaPicked={picked}
              submitPress={interpolate(frame, [c("start") - 2, c("start"), c("start") + 5], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
            />
            <Cursor
              path={[{ f: c(0.05), x: 700, y: 300 }, { f: c("arenaClick") - 2, x: 420, y: 121 }, { f: c("p1") - 2, x: 296, y: 561 }, { f: c("p2") - 2, x: 389, y: 561 }, { f: c("p3") - 2, x: 509, y: 561 }, { f: c("start") - 3, x: 420, y: 544 }, { f: c(5.4), x: 500, y: 560 }]}
              clicks={[c("arenaClick"), c("p1"), c("p2"), c("p3"), c("start")]}
            />
            <TxToast x={900} y={560} ix="create_arena + join_arena ×3" w={340} at={c("start") + 2} ok={c("start") + c(1.2)} slot={th.commitSlot + 9_120} />
          </>
        ) : (
          <ArenaPage odds={prog(frame, c("odds"), 40)} rows={prog(frame, c("nav") + 4, 20)} />
        )}
      </Browser>
      <ProofCard at={c("odds") + 6} from={33} to={44} suffix="%" count={30} label="Claude to win, priced by a pm-AMM group market" tag="Which AI wins?" color={light.accent} />
    </Canvas>
  );
};

/* ================================================================= HOOD (dark) */
export const Hood: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const o = useOrientation();
  const { theme } = useScene();
  const nodes = [
    ["01", "Thesis", "create_thesis(prompt, bench, target, rules)", "n1"],
    ["02", "Desk commits", "commit_decision(hash, p, stop)", "n2"],
    ["03", "Trades in a later slot", "rebalance(targets) · mandate checked", "n3"],
    ["04", "Pyth decides", "settle() · first print ≥ end_ts", "n4"],
    ["05", "Market resolves itself", "CPI resolve_market · desk score", "n5"],
  ];
  const land = o === "land";
  const NW = land ? 314 : 920;
  const NH = land ? 290 : 168;
  const pos = (i: number) => (land ? { x: 130 + i * (NW + 25), y: 430 } : { x: 80, y: 560 + i * (NH + 22) });
  const tags = ["Program-enforced mandates", "Commit-before-trade", "Self-resolving markets"];
  return (
    <Canvas seed={13}>
      <Caption head="Under the *hood*." start={2} x={land ? 130 : 80} y={land ? 150 : 150} w={land ? 1600 : 920} />
      <div style={{ position: "absolute", left: land ? 130 : 80, top: land ? 260 : 290, font: `400 ${land ? 26 : 38}px ${font.mono}`, color: theme.muted, opacity: prog(frame, 14, 16) }}>
        thesis_desk · Anchor · {EX.programId.slice(0, 8)}…{EX.programId.slice(-5)} · devnet
      </div>
      {nodes.map(([n, t, code, k], i) => {
        const p = prog(frame, c(k), 14);
        const lit = interpolate(frame, [c(k), c(k) + 8, c(k) + 30], [0, 1, 0.55], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const P = pos(i);
        return (
          <React.Fragment key={k}>
            {i > 0 && (() => {
              const a = pos(i - 1);
              const f0 = c(k) - c(0.9);
              const q = clamp01((frame - f0) / c(0.9));
              const x1 = land ? a.x + NW : a.x + NW / 2;
              const y1 = land ? a.y + NH / 2 : a.y + NH;
              const x2 = land ? P.x : P.x + NW / 2;
              const y2 = land ? P.y + NH / 2 : P.y;
              return (
                <>
                  <div style={{ position: "absolute", left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.max(2, Math.abs(x2 - x1)), height: Math.max(2, Math.abs(y2 - y1)), background: theme.darkLine }} />
                  {q > 0 && q < 1 && <div style={{ position: "absolute", left: x1 + (x2 - x1) * q - 7, top: y1 + (y2 - y1) * q - 7, width: 14, height: 14, borderRadius: 7, background: theme.accent, boxShadow: `0 0 20px ${theme.accent}` }} />}
                </>
              );
            })()}
            <div style={{ position: "absolute", left: P.x, top: P.y, width: NW, height: NH, boxSizing: "border-box", background: theme.darkPanel, border: `1px solid ${lit > 0.6 ? theme.accent : theme.darkLine}`, borderRadius: 18, padding: land ? 24 : "20px 26px", opacity: 0.25 + 0.75 * p, transform: `translateY(${(1 - p) * 16}px)`, boxShadow: lit > 0 ? `0 0 ${50 * lit}px rgba(143,134,255,${0.25 * lit})` : "none", overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: 0, height: 3, width: `${p * 100}%`, background: theme.codeGreen, opacity: lit }} />
              <div style={{ font: `400 ${land ? 18 : 26}px ${font.mono}`, color: theme.faint }}>{n}</div>
              <div style={{ font: `600 ${land ? 30 : 44}px/1.1 ${font.display}`, color: theme.darkInk, letterSpacing: "-0.02em", marginTop: land ? 34 : 6 }}>{t}</div>
              <div style={{ font: `400 ${land ? 19 : 28}px/1.45 ${font.mono}`, color: theme.darkInk, opacity: 0.78, marginTop: land ? 18 : 8 }}>{code}</div>
            </div>
          </React.Fragment>
        );
      })}
      <div style={{ position: "absolute", left: land ? 130 : 80, top: land ? 800 : 1530, display: "flex", flexWrap: "wrap", gap: land ? 16 : 18, width: land ? 1660 : 920 }}>
        {tags.map((t, i) => {
          const p = prog(frame, c("tags") + i * 6, 12);
          return (
            <span key={t} style={{ font: `500 ${land ? 28 : 40}px ${font.display}`, textTransform: "uppercase", letterSpacing: "-0.01em", color: theme.darkInk, border: `1.5px solid ${theme.accent}`, borderRadius: 999, padding: land ? "12px 26px" : "14px 28px", opacity: p, transform: `translateY(${(1 - p) * 14}px)`, filter: `blur(${(1 - p) * 6}px)` }}>
              {t}
            </span>
          );
        })}
      </div>
    </Canvas>
  );
};

/* ================================================================= CRED */
export const Cred: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const o = useOrientation();
  const land = o === "land";
  const chips: [string, string][] = [["27", "tests passing"], ["Anchor", "1.2.2 program"], ["Pyth", "on-chain prices"], ["Predict", "pm-AMM markets"], ["Live", "on Solana devnet"]];
  return (
    <Canvas seed={14}>
      <Caption head="Built, tested, *live*." start={1} x={land ? 130 : 80} y={land ? 200 : 260} w={land ? 1660 : 920} headSize={land ? 110 : 120} />
      <div style={{ position: "absolute", left: land ? 130 : 80, top: land ? 430 : 700, width: land ? 1660 : 920, display: "flex", flexWrap: "wrap", gap: land ? 24 : 18 }}>
        {chips.map(([a, b], i) => {
          const p = prog(frame, c(`c${i + 1}`), 12);
          return (
            <div key={a} style={{ background: light.panel, border: `1px solid ${light.line}`, borderRadius: radius + 6, boxShadow: shadow.card, padding: land ? "30px 40px" : "26px 34px", opacity: p, transform: `translateY(${(1 - p) * 24}px) scale(${0.96 + 0.04 * p})`, width: land ? undefined : i === 4 ? 920 : 451, boxSizing: "border-box" }}>
              <div style={{ font: `500 ${land ? 84 : 68}px/1 ${font.mono}`, color: i === 0 ? light.yes : i === 4 ? light.accent : light.ink, letterSpacing: "-0.03em" }}>{a}</div>
              <div style={{ font: `400 ${land ? 30 : 40}px ${font.sans}`, color: light.muted, marginTop: 12 }}>{b}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: land ? 130 : 80, top: land ? 900 : 1640, font: `400 ${land ? 24 : 40}px/1.35 ${font.mono}`, color: light.faint, width: land ? 1660 : 920, wordBreak: "break-all", opacity: prog(frame, c("c5") + 6, 14) }}>
        program {EX.programId}
      </div>
    </Canvas>
  );
};

/* ================================================================= END */
export const End: React.FC = () => {
  const frame = useCurrentFrame();
  const c = useCue();
  const o = useOrientation();
  const land = o === "land";
  const lp = prog(frame, c("logo"), 26);
  const tp = prog(frame, c("cta"), 14);
  const bp = prog(frame, c("built"), 14);
  return (
    <Canvas seed={15}>
      <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: land ? 30 : 46 }}>
        <div style={{ display: "flex", alignItems: "center", gap: land ? 34 : 30, flexDirection: land ? "row" : "column", opacity: lp, transform: `scale(${0.9 + 0.1 * lp})` }}>
          <div style={{ transform: `rotate(${(1 - lp) * -40}deg)` }}><Logo size={land ? 190 : 260} draw={lp} p={0.62 * (0.4 + 0.6 * lp)} /></div>
          <span style={{ font: `700 ${land ? 190 : 210}px/0.9 ${font.display}`, letterSpacing: "-0.05em", color: light.ink }}>Brier</span>
        </div>
        <div style={{ position: "relative", width: land ? 1400 : 980, height: land ? 90 : 230 }}>
          <Caption head="AI calls, scored *on-chain*." start={c("tag")} x={0} y={0} w={land ? 1400 : 980} headSize={land ? 80 : 100} align="center" />
        </div>
        <div style={{ opacity: tp, transform: `translateY(${(1 - tp) * 16}px)` }}>
          <span style={{ display: "inline-block", background: light.accent, color: light.panel, borderRadius: 999, padding: land ? "22px 44px" : "28px 46px", font: `500 ${land ? 38 : 46}px ${font.sans}`, boxShadow: "0 18px 40px rgba(91,79,214,0.3)" }}>
            Write a thesis at <b style={{ fontWeight: 600 }}>brierv1.vercel.app</b>
          </span>
        </div>
        <div style={{ opacity: bp, display: "flex", flexDirection: "column", gap: land ? 12 : 22, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: land ? 18 : 16, font: `500 ${land ? 30 : 42}px ${font.sans}`, color: light.muted, flexWrap: "wrap", justifyContent: "center" }}>
            <span>Built on</span>
            <Mark label="Solana" glyph={<SolGlyph />} land={land} />
            <Mark label="Pyth" land={land} />
            <Mark label="pm-AMM" land={land} />
          </div>
          <Mono size={land ? 26 : 40} color={light.faint}>{EX.repo}</Mono>
        </div>
      </AbsoluteFill>
    </Canvas>
  );
};

const Mark: React.FC<{ label: string; glyph?: React.ReactNode; land: boolean }> = ({ label, glyph, land }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, background: light.panel, border: `1px solid ${light.line}`, borderRadius: 999, padding: land ? "8px 20px" : "10px 24px", color: light.ink, font: `600 ${land ? 28 : 40}px ${font.display}` }}>
    {glyph}
    {label}
  </span>
);
const SolGlyph = () => (
  <svg width="26" height="22" viewBox="0 0 26 22">
    {[2, 9, 16].map((y, i) => (
      <path key={y} d={i === 1 ? `M1 ${y} H21 L25 ${y + 4} H5 Z` : `M5 ${y} H25 L21 ${y + 4} H1 Z`} fill={light.ink} />
    ))}
  </svg>
);

export const SCENE_COMPONENTS: Record<SceneId, React.FC> = {
  cover: Cover, hook: Hook, problem: Problem, s01: S01, s02: S02, s03: S03, s04: S04, s05: S05, s06: S06, s07: S07, s08: S08, s09: S09,
  hood: Hood, cred: Cred, end: End,
};
