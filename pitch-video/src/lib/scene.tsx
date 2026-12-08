import React, { createContext, useContext } from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BEAT, type SceneDef, type SceneId, sceneDef } from "../timeline";
import { light, type Theme } from "../tokens";

export type Orientation = "land" | "port";

type Ctx = { def: SceneDef; k: number; dur: number; theme: Theme };
const SceneCtx = createContext<Ctx | null>(null);

export const SceneProvider: React.FC<{ id: SceneId; k: number; dur: number; theme?: Theme; children: React.ReactNode }> = ({
  id, k, dur, theme = light, children,
}) => <SceneCtx.Provider value={{ def: sceneDef(id), k, dur, theme }}>{children}</SceneCtx.Provider>;

export const useScene = () => {
  const c = useContext(SceneCtx);
  if (!c) throw new Error("useScene outside SceneProvider");
  return c;
};

export const useOrientation = (): Orientation => {
  const { width, height } = useVideoConfig();
  return height > width ? "port" : "land";
};

/** Frame of a named cue (or a raw beat count), scaled for shortened cuts. */
export const useCue = () => {
  const { def, k } = useScene();
  return (c: string | number) => {
    const beats = typeof c === "number" ? c : def.cues[c];
    if (beats === undefined) throw new Error(`unknown cue ${c} in ${def.id}`);
    return beats * BEAT * k;
  };
};

/** Camera state from the timeline keyframes: zoom and focus point in screen px. */
export const useCamera = (W: number, H: number) => {
  const frame = useCurrentFrame();
  const { def, k } = useScene();
  const keys = def.cam.map((c) => ({ f: c.at * BEAT * k, z: c.z, fx: c.fx ?? W / 2, fy: c.fy ?? H / 2 }));
  if (keys.length === 1) return clampCam(keys[0].z, keys[0].fx, keys[0].fy, W, H);
  const fs = keys.map((x) => x.f);
  const opt = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const, easing: Easing.bezier(0.45, 0, 0.2, 1) };
  // Interpolate segment by segment so every move gets its own ease.
  let i = keys.findIndex((x, j) => j < keys.length - 1 && frame >= x.f && frame < keys[j + 1].f);
  if (i < 0) i = frame < fs[0] ? 0 : keys.length - 2;
  const a = keys[i];
  const b = keys[i + 1];
  const t = interpolate(frame, [a.f, b.f], [0, 1], opt);
  return clampCam(a.z + (b.z - a.z) * t, a.fx + (b.fx - a.fx) * t, a.fy + (b.fy - a.fy) * t, W, H);
};

const clampCam = (z: number, fx: number, fy: number, W: number, H: number) => {
  const hw = W / (2 * z);
  const hh = H / (2 * z);
  return { z, fx: Math.min(Math.max(fx, hw), W - hw), fy: Math.min(Math.max(fy, hh), H - hh) };
};

/** Frames remaining in the scene (for exit animations). */
export const useExit = (len = 8) => {
  const frame = useCurrentFrame();
  const { dur } = useScene();
  return interpolate(frame, [dur - len, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};
