import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import { FPS, TOTAL } from "./timeline";

export const Root: React.FC = () => (
  <>
    <Composition id="Technical" component={Video} width={1920} height={1080} fps={FPS} durationInFrames={TOTAL} defaultProps={{ audio: "audio/mix.wav", subs: false }} />
    <Composition id="TechnicalSubs" component={Video} width={1920} height={1080} fps={FPS} durationInFrames={TOTAL} defaultProps={{ audio: "audio/bed.wav", subs: true }} />
  </>
);
