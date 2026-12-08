import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import type { VideoProps } from "./types";

// Minimal props so `npm run studio` opens without a generated story.
// Real renders receive their props from scripts/lib/render.ts.
const defaultProps: VideoProps = {
  title: "Preview",
  hookText: "KYUN HOTA HAI?", hookSmall: "HICHKI", badgeText: "SACH YA MYTH?", handle: "@your.channel",
  ctaText: "Follow karo",
  characters: [
    { id: "A", name: "Pinky", skin: "#e8b48a", hair: "#2b1b17", hairStyle: "long", shirt: "#ff7aa8", pants: "#3f4a8a", outfit: "kurta", accessory: "bindi", voice: "female" },
  ],
  scenes: [
    {
      bg: "park", tint: "none", camera: "zoom_in", transition: "fade", speaker: "A", tag: "",
      startSec: 0, endSec: 4,
      words: [
        { rom: "Namaste", start: 0.2, end: 0.8 }, { rom: "dosto!", start: 0.9, end: 1.4 },
        { rom: "Aaj", start: 1.6, end: 1.9 }, { rom: "ek", start: 2.0, end: 2.2 }, { rom: "kahani", start: 2.3, end: 2.9 },
      ],
      characters: [{ id: "A", slot: "center", emotion: "happy", action: "wave", speaking: true }],
      props: [{ icon: "star", wordIndex: 2, slot: "center" }],
      sfx: [],
    },
  ],
  durationInFrames: 150,
  fps: 30,
  voiceFile: "voice.mp3",
  musicFile: "music.wav",
  sfx: [],
  speechIntervals: [[0.2, 2.9]],
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Short"
    component={Video}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={150}
    defaultProps={defaultProps}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.durationInFrames,
      fps: props.fps,
    })}
  />
);
