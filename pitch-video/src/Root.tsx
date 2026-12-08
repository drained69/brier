import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import { FPS, MAIN, TEASER, totalFrames } from "./timeline";

const withAudio = true;

export const Root: React.FC = () => (
  <>
    <Composition id="Main-16x9" component={Video} width={1920} height={1080} fps={FPS} durationInFrames={totalFrames(MAIN)} defaultProps={{ cut: MAIN, audio: withAudio && "audio/main.wav" }} />
    <Composition id="Main-9x16" component={Video} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(MAIN)} defaultProps={{ cut: MAIN, audio: withAudio && "audio/main.wav" }} />
    <Composition id="Teaser-16x9" component={Video} width={1920} height={1080} fps={FPS} durationInFrames={totalFrames(TEASER)} defaultProps={{ cut: TEASER, audio: withAudio && "audio/teaser.wav" }} />
    <Composition id="Teaser-9x16" component={Video} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(TEASER)} defaultProps={{ cut: TEASER, audio: withAudio && "audio/teaser.wav" }} />
  </>
);
