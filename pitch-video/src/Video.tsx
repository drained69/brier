import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { layout, type CutItem } from "./timeline";
import { SceneProvider } from "./lib/scene";
import { SCENE_COMPONENTS } from "./scenes/Scenes";
import { dark, light } from "./tokens";
import "./fonts";

export const Video: React.FC<{ cut: CutItem[]; audio?: string }> = ({ cut, audio }) => (
  <AbsoluteFill style={{ background: light.bg }}>
    {layout(cut).map((p, i) => {
      const C = SCENE_COMPONENTS[p.id];
      return (
        <Sequence key={i} from={p.from} durationInFrames={p.dur} name={`${p.id} (${p.bars} bars)`}>
          <SceneProvider id={p.id} k={p.k} dur={p.dur} theme={p.id === "hood" ? dark : light}>
            <C />
          </SceneProvider>
        </Sequence>
      );
    })}
    {audio && <Audio src={staticFile(audio)} />}
  </AbsoluteFill>
);
