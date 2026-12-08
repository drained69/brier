import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Background, Drift, Subtitles } from "./components/core";
import { SCENE_COMPONENTS } from "./scenes/Scenes";
import { tokens } from "./theme";
import { MAIN_VO, TIMELINE, type TimedScene } from "./timeline";

const SceneShell: React.FC<{ sc: TimedScene }> = ({ sc }) => {
  const f = useCurrentFrame();
  const C = SCENE_COMPONENTS[sc.id];
  const fadeIn = interpolate(f, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background t={tokens(sc.mode)} dark={sc.mode === "dark"} />
      <AbsoluteFill style={{ opacity: fadeIn }}>
        <Drift dur={sc.dur} amount={0.012}>
          <C sc={sc} />
        </Drift>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Video: React.FC<{ audio?: string | false; subs?: boolean }> = ({ audio, subs }) => (
  <AbsoluteFill style={{ background: "#0c0c0c" }}>
    {TIMELINE.map((sc) => (
      <Sequence key={sc.id} from={sc.from} durationInFrames={sc.dur}>
        <SceneShell sc={sc} />
      </Sequence>
    ))}
    {subs && <Subtitles cues={MAIN_VO} />}
    {audio && <Audio src={staticFile(audio)} />}
  </AbsoluteFill>
);
