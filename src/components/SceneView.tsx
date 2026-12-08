import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import type { CharacterDef, Slot, TimedScene } from "../types";
import { BackgroundView, GROUND_Y } from "./Background";
import { Character } from "./Character";
import { Icon, PropPopup } from "./Props";

const W = 1080;
const H = 1920;
const SLOT_X: Record<Slot, number> = { left: 300, center: 540, right: 790 };

const TINT: Record<string, string> = {
  none: "rgba(0,0,0,0)",
  warm: "rgba(255,140,50,0.17)",
  cool: "rgba(60,120,255,0.17)",
  dark: "rgba(0,0,25,0.36)",
  golden: "rgba(255,200,60,0.2)",
  green: "rgba(60,255,160,0.13)",
};

const ease = Easing.bezier(0.65, 0, 0.35, 1);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

interface Props {
  scene: TimedScene;
  characters: CharacterDef[];
  fps: number;
  seqFromFrame: number; // absolute frame at which this Sequence starts
  seqFrames: number; // length of the Sequence in frames
  transitionFrames: number; // 0 for the first scene
}

export const SceneView: React.FC<Props> = ({ scene, characters, fps, seqFromFrame, seqFrames, transitionFrames }) => {
  const frame = useCurrentFrame();
  const absSec = (seqFromFrame + frame) / fps;
  // Animation clock starts when the narration of the scene starts, so reactions land with the words.
  const sceneFrame = Math.max(0, frame - transitionFrames);

  const chars = scene.characters
    .map((sc) => ({ sc, def: characters.find((c) => c.id === sc.id) }))
    .filter((c): c is { sc: typeof c.sc; def: CharacterDef } => !!c.def)
    .slice(0, 2);

  // Never put two characters on the same spot
  if (chars.length === 2 && chars[0].sc.slot === chars[1].sc.slot) {
    chars[0].sc = { ...chars[0].sc, slot: "left" };
    chars[1].sc = { ...chars[1].sc, slot: "right" };
  }

  // ---------- lip-sync from real word timings ----------
  let wordIdx = -1;
  for (let i = 0; i < scene.words.length; i++) {
    const w = scene.words[i];
    if (absSec >= w.start - 0.02 && absSec < w.end + 0.03) { wordIdx = i; break; }
  }
  const talking = wordIdx >= 0;
  const mouthLevel = talking ? 0.12 + 0.37 * Math.abs(Math.sin(frame * 0.47 + wordIdx * 0.9)) : 0;

  // ---------- camera ----------
  const cp = clamp01(frame / Math.max(1, seqFrames));
  const focusX = chars.length ? chars.reduce((n, c) => n + SLOT_X[c.sc.slot], 0) / chars.length : 540;
  let tx = 0, ty = 0, rot = 0, scale = 1.04, ox = 540, oy = 900;
  switch (scene.camera) {
    case "zoom_in": scale = interpolate(cp, [0, 1], [1.0, 1.2]); ox = focusX; oy = 800; break;
    case "zoom_out": scale = interpolate(cp, [0, 1], [1.24, 1.0]); ox = focusX; oy = 800; break;
    case "pan_left": scale = 1.12; tx = interpolate(cp, [0, 1], [46, -46]); break;
    case "pan_right": scale = 1.12; tx = interpolate(cp, [0, 1], [-46, 46]); break;
    case "push_face": scale = interpolate(cp, [0, 1], [1.0, 1.5], { easing: Easing.inOut(Easing.quad) }); ox = focusX; oy = 700; break;
    case "shake": {
      const decay = 1 - cp * 0.6;
      scale = 1.06; tx = Math.sin(frame * 2.3) * 9 * decay; ty = Math.cos(frame * 2.9) * 9 * decay; break;
    }
    case "tilt": scale = 1.1; rot = interpolate(cp, [0, 1], [-2.6, 2.6]); break;
    default: scale = 1.03 + Math.sin(frame * 0.03) * 0.012;
  }

  // ---------- transition into this scene ----------
  let wrapStyle: React.CSSProperties = {};
  let flash = 0;
  if (transitionFrames > 0 && frame < transitionFrames) {
    const p = clamp01(frame / transitionFrames);
    const e = ease(p);
    switch (scene.transition) {
      case "slide_left": wrapStyle = { transform: `translateX(${(1 - e) * W}px)` }; break;
      case "slide_right": wrapStyle = { transform: `translateX(${-(1 - e) * W}px)` }; break;
      case "whip": wrapStyle = { transform: `translateX(${(1 - e) * 1300}px) skewX(${-(1 - e) * 14}deg)`, filter: `blur(${(1 - e) * 20}px)` }; break;
      case "wipe": wrapStyle = { clipPath: `inset(0 ${(1 - e) * 100}% 0 0)` }; break;
      case "iris": wrapStyle = { clipPath: `circle(${e * 85}% at 50% 55%)` }; break;
      case "zoom": wrapStyle = { transform: `scale(${1 + (1 - e) * 0.9})`, opacity: e, filter: `blur(${(1 - e) * 12}px)` }; break;
      case "flash": wrapStyle = { opacity: p > 0.45 ? 1 : 0 }; flash = Math.sin(p * Math.PI); break;
      default: wrapStyle = { opacity: e };
    }
  }

  const multi = chars.length > 1;
  const shot = scene.shot ?? (multi ? "two_shot" : "medium");
  const sc = shot === "wide" ? 1.03 : shot === "close" ? 2.1 : shot === "action" ? 1.25 : multi ? 1.36 : 1.5;
  const ground = shot === "close" ? GROUND_Y + 300 : GROUND_Y + 8;
  if (shot === "close") { ox = focusX; oy = 780; scale = Math.min(scale, 1.12); }
  if (shot === "wide" || shot === "action") { scale = Math.min(scale, 1.12); }
  if (shot === "insert") { scale = 1.02 + cp * .06; ox = 540; oy = 750; }


  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", ...wrapStyle }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: `${ox}px ${oy}px`,
          transform: `translate(${tx}px,${ty}px) rotate(${rot}deg) scale(${scale})`,
        }}
      >
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <BackgroundView bg={scene.bg} frame={frame} />
          {chars.map(({ sc: c, def }) => {
            const cue = c.actionWord === undefined ? undefined : scene.words[c.actionWord];
            const cueReached = !!cue && absSec >= cue.start;
            const action = cueReached && c.nextAction ? c.nextAction : c.action;
            const emotion = cueReached && c.nextEmotion ? c.nextEmotion : c.emotion;
            const localActionFrame = cueReached && cue ? Math.max(0, Math.round((absSec-cue.start)*fps)) : sceneFrame;
            const travel = (a: string, f: number) => a === "walk" || a === "run" ? Math.min(multi ? 125 : 245, Math.max(0,f)*(a === "run" ? 8 : 3.8)) : 0;
            const direction = c.slot === "right" ? -1 : 1;
            const baseTravel = travel(c.action, cueReached && cue ? Math.max(0, sceneFrame-localActionFrame) : sceneFrame);
            const extraTravel = cueReached ? travel(action, localActionFrame) : 0;
            const x = Math.max(170,Math.min(910,SLOT_X[c.slot] + direction*(baseTravel+extraTravel)));

            const faceLeft = c.slot === "right" || (multi && c.slot === "center" && false);
            return (
              <g key={def.id} transform={`translate(${x},${ground}) scale(${faceLeft ? -sc : sc},${sc})`}>
                <Character
                  def={def}
                  emotion={emotion}
                  action={action}
                  heldProp={c.heldProp}
                  frame={localActionFrame}
                  fps={fps}
                  mouthOpen={c.speaking && scene.speaker === c.id ? mouthLevel : 0}
                  lookTarget={multi ? 1 : 0}
                />
              </g>
            );
          })}
          {shot === "insert" && scene.props.length > 0 && (() => {
            const index = scene.props.reduce((a,p,i) => absSec >= (scene.words[p.wordIndex]?.start ?? Infinity) ? i : a,0);
            const hero = scene.props[index];
            return <g transform={`translate(540,780) rotate(${Math.sin(frame*.05)*5}) scale(${3.05+Math.sin(frame*.055)*.12})`}>
              <circle r={118} fill="#f9f0c9" opacity={.85}/><circle r={102} stroke="#fff" strokeWidth={3} fill="none" opacity={.8}/>
              <Icon name={hero.icon} t={frame}/>
            </g>;
          })()}
          {shot !== "insert" && scene.props.map((p, i) => {
            const w = scene.words[Math.min(p.wordIndex, scene.words.length - 1)];
            if (!w) return null;
            const startFrame = Math.round((w.start - seqFromFrame / fps) * fps);
            const local = frame - startFrame;
            if (local < 0) return null;
            const dur = Math.min(96, seqFrames - startFrame);
            if (local > dur) return null;
            const slot = p.slot;
            const px = SLOT_X[slot] + (chars.length === 1 && slot === "center" ? 250 : 0);
            return <PropPopup key={i} name={p.icon} frame={local} fps={fps} duration={dur} x={px} y={400} />;
          })}
        </svg>
      </div>
      <div style={{ position: "absolute", inset: 0, background: TINT[scene.tint] ?? TINT.none, mixBlendMode: "multiply" as const }} />
      {flash > 0 && <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: flash }} />}
    </div>
  );
};
