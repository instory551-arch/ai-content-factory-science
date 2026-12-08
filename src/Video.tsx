import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, interpolate, staticFile, useVideoConfig } from "remotion";
import type { VideoProps } from "./types";
import { SceneView } from "./components/SceneView";
import { BadgePill, Handle, HookTitle, Subtitles } from "./components/Subtitles";

const TRANSITION_FRAMES = 14;

function useLocalFonts() {
  const [handle] = useState(() => delayRender("Loading bundled fonts"));
  useEffect(() => {
    const load = (family: string, file: string, weight: string) =>
      new FontFace(family, `url(${staticFile(file)})`, { weight }).load().then((f) => { (document.fonts as any).add(f); });
    Promise.all([
      load("PoppinsLocal", "fonts/poppins-800.woff2", "800"),
      load("BangersLocal", "fonts/bangers-400.woff2", "400"),
    ])
      .catch(() => undefined) // falls back to system fonts
      .finally(() => continueRender(handle));
  }, [handle]);
}

export const Video: React.FC<VideoProps> = (props) => {
  useLocalFonts();
  const { fps, durationInFrames } = useVideoConfig();
  const { scenes, characters, speechIntervals } = props;

  // Frame ranges. Scene i starts (narration-wise) at startSec; the Sequence starts a little earlier
  // so the transition animation finishes right as the first word of the scene begins.
  const ranges = scenes.map((s, i) => {
    const startF = i === 0 ? 0 : Math.round(s.startSec * fps);
    const endF = i === scenes.length - 1 ? durationInFrames : Math.round(scenes[i + 1].startSec * fps);
    const tf = i === 0 ? 0 : TRANSITION_FRAMES;
    const from = Math.max(0, startF - tf);
    return { from, frames: Math.max(8, endF - from), tf: startF - from };
  });

  const allWords = scenes.flatMap((s) => s.words);

  const musicVolume = (f: number) => {
    const t = f / fps;
    let duck = 1;
    for (const [a, b] of speechIntervals) {
      if (t >= a - 0.12 && t <= b + 0.25) { duck = 0; break; }
    }
    // smooth-ish: look at distance to nearest speech boundary
    let near = 99;
    for (const [a, b] of speechIntervals) {
      if (t < a) near = Math.min(near, a - t);
      else if (t > b) near = Math.min(near, t - b);
      else near = 0;
    }
    const gap = duck === 1 ? Math.min(1, near / 0.5) : 0;
    const base = 0.1 + 0.16 * gap;
    const fadeIn = interpolate(f, [0, fps * 0.8], [0, 1], { extrapolateRight: "clamp" });
    const fadeOut = interpolate(f, [durationInFrames - fps * 1.6, durationInFrames], [1, 0], { extrapolateLeft: "clamp" });
    return base * fadeIn * fadeOut;
  };

  const ctaFrom = Math.max(0, durationInFrames / fps - 2.6);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* scenes */}
      {scenes.map((s, i) => (
        <Sequence key={i} from={ranges[i].from} durationInFrames={ranges[i].frames} layout="none">
          <SceneView
            scene={s}
            characters={characters}
            fps={fps}
            seqFromFrame={ranges[i].from}
            seqFrames={ranges[i].frames}
            transitionFrames={ranges[i].tf}
          />
        </Sequence>
      ))}

      {/* cinematic overlays */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.42) 100%)",
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background: "linear-gradient(to bottom, rgba(0,0,0,0) 62%, rgba(0,0,0,0.38) 100%)",
        }}
      />

      <HookTitle small={props.hookSmall} big={props.hookText} />
      <Subtitles words={allWords} />
      <BadgePill text={props.badgeText} cta={props.ctaText} ctaFromSec={ctaFrom} />
      <Handle text={props.handle} />

      {/* audio */}
      <Audio src={staticFile(props.voiceFile)} volume={1} />
      <Audio src={staticFile(props.musicFile)} volume={musicVolume} loop />
      {props.sfx.map((c, i) => {
        const from = Math.max(0, Math.round(c.atSec * fps));
        return (
          <Sequence key={`${c.name}-${i}`} from={from} durationInFrames={Math.max(1, durationInFrames - from)} layout="none">
            <Audio src={staticFile(`sfx/${c.name}.wav`)} volume={c.volume} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
