import React from "react";
import { interpolate, spring } from "remotion";
import { Icon } from "./Props";
import type { Action, CharacterDef, Emotion, PropIcon } from "../types";

// Origin (0,0) = feet centre. Character faces RIGHT; the parent mirrors it to face left.
// Head centre is about (0,-360), shoulders at (±62,-270).

type Pt = { x: number; y: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (c: number) => clamp(Math.round(c + amt * 255), 0, 255);
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// Two-bone inverse kinematics: returns elbow and hand positions.
function ik(S: Pt, T: Pt, l1: number, l2: number, bend: number): { E: Pt; H: Pt } {
  const dx = T.x - S.x, dy = T.y - S.y;
  const d = clamp(Math.hypot(dx, dy), 8, l1 + l2 - 1);
  const base = Math.atan2(dy, dx);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const a = base + bend * A;
  const E = { x: S.x + l1 * Math.cos(a), y: S.y + l1 * Math.sin(a) };
  const H = { x: S.x + d * Math.cos(base), y: S.y + d * Math.sin(base) };
  return { E, H };
}

interface ArmTargets { front: Pt; back: Pt; }

function armTargets(action: Action, emotion: Emotion, t: number, enter: number): ArmTargets {
  const s = Math.sin;
  const idleFront = { x: 84, y: -150 + s(t * 0.08) * 4 };
  const idleBack = { x: -84, y: -150 + s(t * 0.08 + 1) * 4 };
  let front = idleFront, back = idleBack;
  switch (action) {
    case "wave":
      front = { x: 118 + s(t * 0.45) * 26, y: -452 + s(t * 0.9) * 8 };
      break;
    case "point":
      front = { x: 215, y: -292 + s(t * 0.12) * 5 };
      break;
    case "facepalm":
      front = { x: 34, y: -330 + s(t * 0.1) * 3 };
      back = { x: -90, y: -158 };
      break;
    case "shrug":
      front = { x: 118, y: -225 - Math.abs(s(t * 0.18)) * 20 };
      back = { x: -118, y: -225 - Math.abs(s(t * 0.18)) * 20 };
      break;
    case "celebrate":
      front = { x: 112, y: -470 + s(t * 0.5) * 24 };
      back = { x: -112, y: -470 + s(t * 0.5 + 1.6) * 24 };
      break;
    case "jump":
      front = { x: 118, y: -380 };
      back = { x: -118, y: -380 };
      break;
    case "run":
      front = { x: 95 + s(t * 0.48) * 85, y: -250 + s(t * 0.48) * 50 };
      back = { x: -95 - s(t * 0.48) * 85, y: -250 - s(t * 0.48) * 50 }; break;
    case "reach": front = { x: 210, y: -235 + s(t * 0.09) * 15 }; break;
    case "hold": front = { x: 115, y: -235 }; back = { x: -10, y: -210 }; break;
    case "inspect": front = { x: 115, y: -350 }; back = { x: -35, y: -225 }; break;
    case "duck": front = { x: 70, y: -360 }; back = { x: -70, y: -360 }; break;
    case "stumble": front = { x: 180, y: -330 }; back = { x: -180, y: -330 }; break;
    case "dance": front = { x: 115 + s(t * .2) * 45, y: -330 + s(t * .2) * 100 }; back = { x: -115, y: -330 - s(t * .2) * 100 }; break;
    case "think": front = { x: 30, y: -320 }; break;
    case "listen": front = { x: 75, y: -360 }; break;
    case "sit": front = { x: 85, y: -165 }; back = { x: -85, y: -165 }; break;
    case "walk":
      front = { x: 60 + s(t * 0.3) * 38, y: -165 };
      back = { x: -60 - s(t * 0.3) * 38, y: -165 };
      break;
    default:
      if (emotion === "thinking") front = { x: 30, y: -316 + s(t * 0.08) * 2 };
      if (emotion === "scared") {
        front = { x: 40, y: -300 };
        back = { x: -40, y: -300 };
      }
      if (emotion === "angry") {
        front = { x: 70, y: -190 };
        back = { x: -70, y: -190 };
      }
      if (emotion === "excited") {
        front = { x: 105, y: -330 + s(t * 0.4) * 14 };
        back = { x: -105, y: -330 + s(t * 0.4 + 1) * 14 };
      }
  }
  // Arms swing in from the sides at scene start.
  const k = clamp(enter, 0, 1);
  const lerp = (a: Pt, b: Pt): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  return { front: lerp(idleFront, front), back: lerp(idleBack, back) };
}

function Arm({
  side, target, sleeve, skin, longSleeve,
}: { side: 1 | -1; target: Pt; sleeve: string; skin: string; longSleeve: boolean }) {
  const S = { x: side * 62, y: -272 };
  const { E, H } = ik(S, target, 78, 70, side === 1 ? -1 : 1);
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <line x1={S.x} y1={S.y} x2={E.x} y2={E.y} stroke={sleeve} strokeWidth={34} />
      <line x1={E.x} y1={E.y} x2={H.x} y2={H.y} stroke={longSleeve ? sleeve : skin} strokeWidth={longSleeve ? 30 : 26} />
      <circle cx={H.x} cy={H.y} r={17} fill={skin} />
    </g>
  );
}

function Hair({ style, color, part }: { style: CharacterDef["hairStyle"]; color: string; part: "back" | "front" }) {
  const dark = shade(color, -0.12);
  if (part === "back") {
    if (style === "long")
      return <path d="M-92,-370 Q-100,-250 -70,-232 L70,-232 Q100,-250 92,-370 Q90,-455 0,-455 Q-90,-455 -92,-370Z" fill={color} />;
    if (style === "curly")
      return (
        <g fill={color}>
          {[-70, -40, 0, 40, 70].map((x, i) => (
            <circle key={i} cx={x} cy={-430 + Math.abs(x) * 0.25} r={40} />
          ))}
          <circle cx={-86} cy={-380} r={30} />
          <circle cx={86} cy={-380} r={30} />
        </g>
      );
    if (style === "bun") return <circle cx={0} cy={-462} r={36} fill={color} />;
    if (style === "short" || style === "spiky") return <ellipse cx={0} cy={-378} rx={84} ry={86} fill={color} />;
    return null;
  }
  switch (style) {
    case "short":
      return <path d="M-80,-372 Q-72,-452 0,-452 Q72,-452 80,-372 Q44,-408 0,-398 Q-44,-408 -80,-372Z" fill={color} />;
    case "long":
    case "bun":
      return <path d="M-82,-366 Q-76,-454 0,-454 Q76,-454 82,-366 Q50,-412 0,-400 Q-50,-412 -82,-366Z" fill={color} />;
    case "spiky":
      return (
        <path
          d="M-80,-376 L-70,-448 L-44,-410 L-30,-470 L-8,-414 L10,-478 L28,-414 L52,-466 L62,-410 L84,-440 L80,-376 Q44,-410 0,-400 Q-44,-410 -80,-376Z"
          fill={color}
        />
      );
    case "cap":
      return (
        <g>
          <path d="M-84,-384 Q-80,-470 0,-470 Q80,-470 84,-384Z" fill={color} />
          <path d="M20,-392 Q110,-396 124,-376 Q60,-378 20,-376Z" fill={dark} />
        </g>
      );
    case "curly":
      return (
        <g fill={color}>
          {[-52, -18, 18, 52].map((x, i) => (
            <circle key={i} cx={x} cy={-412 + Math.abs(x) * 0.15} r={26} />
          ))}
        </g>
      );
    default:
      return <ellipse cx={-26} cy={-418} rx={16} ry={7} fill="#ffffff" opacity={0.35} />;
  }
}

function Eye({
  x, emotion, blink, look, t,
}: { x: number; emotion: Emotion; blink: number; look: Pt; t: number }) {
  const big = emotion === "shocked" || emotion === "scared" ? 1.28 : emotion === "excited" ? 1.12 : 1;
  const squint = emotion === "smug" ? 0.5 : emotion === "angry" ? 0.78 : emotion === "laughing" ? 0.15 : 1;
  const ry = 21 * big * squint * (1 - blink * 0.92);
  const rx = 17 * (emotion === "shocked" ? 1.1 : 1);
  const pr = emotion === "shocked" || emotion === "scared" ? 5.5 : 9;
  const px = clamp(look.x, -6, 6), py = clamp(look.y, -6, 6);
  return (
    <g transform={`translate(${x},-366)`}>
      {emotion === "laughing" ? (
        <path d="M-17,3 Q0,-20 17,3" stroke="#2b1b17" strokeWidth={7} fill="none" strokeLinecap="round" />
      ) : (
        <>
          <ellipse cx={0} cy={0} rx={rx} ry={Math.max(ry, 1.5)} fill="#fff" stroke="#2b1b17" strokeWidth={3} />
          {ry > 4 && (
            emotion === "excited" ? (
              <path
                transform={`translate(${px},${py}) rotate(${t * 3})`}
                d="M0,-10 L3,-3 L10,-3 L4,2 L6,9 L0,5 L-6,9 L-4,2 L-10,-3 L-3,-3Z"
                fill="#ffb300"
              />
            ) : (
              <>
                <circle cx={px} cy={py} r={pr} fill="#2b1b17" />
                <circle cx={px + 3} cy={py - 3} r={2.6} fill="#fff" />
              </>
            )
          )}
        </>
      )}
    </g>
  );
}

function Brows({ emotion, t }: { emotion: Emotion; t: number }) {
  const bob = Math.sin(t * 0.1) * 1.5;
  let l = "M-50,-404 Q-30,-412 -10,-404";
  let r = "M10,-404 Q30,-412 50,-404";
  switch (emotion) {
    case "angry":
      l = "M-52,-414 L-8,-396"; r = "M8,-396 L52,-414"; break;
    case "sad":
      l = "M-50,-396 L-10,-410"; r = "M10,-410 L50,-396"; break;
    case "shocked":
    case "scared":
      l = "M-50,-424 Q-30,-436 -10,-424"; r = "M10,-424 Q30,-436 50,-424"; break;
    case "confused":
      l = "M-50,-404 Q-30,-410 -10,-402"; r = "M10,-420 Q30,-430 50,-414"; break;
    case "thinking":
      l = "M-50,-410 L-10,-406"; r = "M10,-420 Q30,-430 50,-414"; break;
    case "smug":
      l = "M-50,-402 L-10,-408"; r = "M10,-414 Q30,-422 50,-408"; break;
    case "excited":
    case "happy":
    case "laughing":
      l = "M-50,-410 Q-30,-420 -10,-410"; r = "M10,-410 Q30,-420 50,-410"; break;
  }
  return (
    <g transform={`translate(0,${bob})`} stroke="#2b1b17" strokeWidth={7} fill="none" strokeLinecap="round">
      <path d={l} />
      <path d={r} />
    </g>
  );
}

function Mouth({ emotion, open }: { emotion: Emotion; open: number }) {
  // `open` is 0..1 and only > 0 while this character is speaking.
  if (open > 0.05) {
    const h = 8 + open * 30;
    const w = 24 + open * 8;
    return (
      <g transform="translate(0,-316)">
        <ellipse cx={0} cy={0} rx={w} ry={h * 0.62} fill="#5a1a1a" stroke="#2b1b17" strokeWidth={4} />
        <ellipse cx={0} cy={h * 0.34} rx={w * 0.6} ry={h * 0.26} fill="#e8707a" />
        {open > 0.45 && <rect x={-w * 0.6} y={-h * 0.62} width={w * 1.2} height={7} rx={3} fill="#fff" />}
      </g>
    );
  }
  const stroke = { stroke: "#2b1b17", strokeWidth: 6, fill: "none", strokeLinecap: "round" as const };
  switch (emotion) {
    case "sad":
      return <path d="M-22,-306 Q0,-326 22,-306" {...stroke} />;
    case "angry":
      return <path d="M-24,-308 Q0,-324 24,-308" {...stroke} />;
    case "shocked":
    case "scared":
      return <ellipse cx={0} cy={-312} rx={15} ry={22} fill="#5a1a1a" stroke="#2b1b17" strokeWidth={5} />;
    case "laughing":
    case "excited":
      return (
        <g transform="translate(0,-322)">
          <path d="M-34,0 Q0,52 34,0Z" fill="#5a1a1a" stroke="#2b1b17" strokeWidth={5} strokeLinejoin="round" />
          <path d="M-20,22 Q0,36 20,22 Q0,14 -20,22Z" fill="#e8707a" />
        </g>
      );
    case "smug":
      return <path d="M-22,-314 Q8,-306 28,-326" {...stroke} />;
    case "confused":
      return <path d="M-22,-312 Q-8,-322 4,-312 Q16,-302 26,-314" {...stroke} />;
    case "thinking":
      return <path d="M-14,-312 L16,-314" {...stroke} />;
    default:
      return <path d="M-28,-322 Q0,-296 28,-322" {...stroke} />;
  }
}

export interface CharacterProps {
  def: CharacterDef;
  emotion: Emotion;
  action: Action;
  frame: number; // frame since the scene started
  fps: number;
  heldProp?: PropIcon;
  mouthOpen: number; // 0..1
  lookTarget?: -1 | 0 | 1; // -1 look left, 1 look right
}

export const Character: React.FC<CharacterProps> = ({
  def, emotion, action, frame, fps, mouthOpen, heldProp, lookTarget = 0,
}) => {
  const t = frame;
  const enter = spring({ frame, fps, config: { damping: 11, stiffness: 140, mass: 0.7 } });
  const armEnter = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });

  // Body motion
  const breathe = Math.sin(t * 0.12) * 4;
  let lift = 0;
  if (action === "jump") lift = Math.abs(Math.sin(t * 0.22)) * 90;
  if (action === "celebrate") lift = Math.abs(Math.sin(t * 0.3)) * 46;
  if (action === "walk") lift = Math.abs(Math.sin(t * 0.3)) * 12;
  if (action === "run") lift = Math.abs(Math.sin(t * .48)) * 42;
  if (action === "dance") lift = Math.abs(Math.sin(t * .2)) * 30;
  const crouch = action === "sit" ? 85 : action === "duck" ? 65 : 0;
  const lean = action === "run" ? 9 : action === "stumble" ? Math.sin(t * .15) * 14 : action === "inspect" ? 5 : action === "dance" ? Math.sin(t*.2)*7 : 0;
  const squash = 1 + (1 - enter) * -0.12 + (lift > 1 ? (lift / 90) * 0.04 : 0);
  const shake = emotion === "angry" ? Math.sin(t * 2.2) * 3 : emotion === "scared" ? Math.sin(t * 3.1) * 2.5 : 0;
  const headTilt =
    (emotion === "thinking" ? -7 : emotion === "confused" ? 8 : emotion === "sad" ? 4 : 0) + Math.sin(t * 0.09) * 2;

  // Blink every ~2.8 s
  const period = Math.round(fps * 2.8);
  const bf = (t + def.id.charCodeAt(0) * 7) % period;
  const blink = bf < 5 ? Math.sin((bf / 5) * Math.PI) : 0;

  const look = { x: lookTarget * 5 + Math.sin(t * 0.05) * 1.5, y: Math.cos(t * 0.04) * 1.5 };
  const arms = armTargets(action, emotion, t, armEnter);
  const skin = def.skin, skinDark = shade(skin, -0.08);
  const longSleeve = def.outfit === "hoodie" || def.outfit === "kurta";
  const sleeve = def.shirt;

  // Legs
  const walkSwing = action === "run" ? Math.sin(t * .48) * 62 : action === "walk" ? Math.sin(t * .3) * 40 : action === "dance" ? Math.sin(t*.2)*35 : 0;
  const legTop = def.outfit === "dress" ? -150 : -138;
  const shoe = "#2d2d3a";

  return (
    <g
      transform={`translate(${shake},${-lift + crouch}) rotate(${lean}) scale(1,${squash * (crouch ? .83 : 1)})`}
      style={{ transformBox: "fill-box" as any }}
    >
      {/* ground shadow */}
      <ellipse cx={0} cy={4} rx={86 - lift * 0.3} ry={14} fill="#000" opacity={0.22 - lift * 0.0012} transform={`translate(0,${lift})`} />

      {/* back arm */}
      <Arm side={-1} target={arms.back} sleeve={shade(sleeve, -0.06)} skin={skinDark} longSleeve={longSleeve} />

      {/* legs */}
      {action === "sit" && <g><rect x={-82} y={-155} width={130} height={18} rx={5} fill="#8b5539"/><path d="M-65,-137 L-65,-15 M28,-137 L28,-15" stroke="#66432e" strokeWidth={15}/></g>}
      {action === "sit" ? <g strokeLinecap="round" strokeLinejoin="round" fill="none" stroke={def.pants} strokeWidth={37}>
        <path d={`M-24,${legTop} L35,-105 L35,-13`}/><path d={`M24,${legTop} L92,-105 L92,-13`}/><path d="M28,-8 H54 M85,-8 H111" stroke={shoe} strokeWidth={24}/>
      </g> : <g strokeLinecap="round">
        <line x1={-24} y1={legTop} x2={-24 - walkSwing} y2={-14} stroke={def.pants} strokeWidth={40} />
        <line x1={24} y1={legTop} x2={24 + walkSwing} y2={-14} stroke={def.pants} strokeWidth={40} />
        <ellipse cx={-24 - walkSwing + 8} cy={-6} rx={32} ry={15} fill={shoe} />
        <ellipse cx={24 + walkSwing + 8} cy={-6} rx={32} ry={15} fill={shoe} />
      </g>}

      {/* torso */}
      <g transform={`translate(0,${breathe * 0.4})`}>
        {def.outfit === "dress" ? (
          <path d="M-60,-296 Q-66,-250 -86,-120 L86,-120 Q66,-250 60,-296Z" fill={def.shirt} />
        ) : def.outfit === "kurta" ? (
          <g>
            <path d="M-66,-296 Q-72,-200 -72,-100 L72,-100 Q72,-200 66,-296Z" fill={def.shirt} />
            <line x1={0} y1={-296} x2={0} y2={-210} stroke={shade(def.shirt, -0.18)} strokeWidth={5} />
            {[-250, -226].map((y) => (
              <circle key={y} cx={0} cy={y} r={4} fill={shade(def.shirt, -0.25)} />
            ))}
          </g>
        ) : (
          <rect x={-66} y={-300} width={132} height={172} rx={34} fill={def.shirt} />
        )}
        {def.outfit === "hoodie" && (
          <g>
            <path d="M-50,-296 Q0,-250 50,-296" stroke={shade(def.shirt, -0.2)} strokeWidth={14} fill="none" strokeLinecap="round" />
            <rect x={-38} y={-200} width={76} height={36} rx={10} fill={shade(def.shirt, -0.1)} />
          </g>
        )}
        {def.accessory === "tie" && (
          <path d="M-9,-296 L9,-296 L14,-232 L0,-208 L-14,-232Z" fill="#d12e3c" />
        )}
        {/* neck */}
        <rect x={-18} y={-318} width={36} height={32} fill={skinDark} />
      </g>

      {/* head */}
      <g transform={`translate(0,${breathe * 0.6}) rotate(${headTilt},0,-300)`}>
        <Hair style={def.hairStyle} color={def.hair} part="back" />
        <ellipse cx={-80} cy={-360} rx={13} ry={20} fill={skin} />
        <ellipse cx={80} cy={-360} rx={13} ry={20} fill={skin} />
        <ellipse cx={0} cy={-360} rx={78} ry={82} fill={skin} />
        <Hair style={def.hairStyle} color={def.hair} part="front" />

        {/* cheeks */}
        {(emotion === "happy" || emotion === "excited" || emotion === "laughing" || emotion === "smug") && (
          <g fill="#ff7a8a" opacity={0.35}>
            <ellipse cx={-50} cy={-334} rx={16} ry={9} />
            <ellipse cx={50} cy={-334} rx={16} ry={9} />
          </g>
        )}
        <Eye x={-30} emotion={emotion} blink={blink} look={look} t={t} />
        <Eye x={30} emotion={emotion} blink={blink} look={look} t={t} />
        <Brows emotion={emotion} t={t} />
        {/* nose */}
        <path d="M-5,-346 Q0,-336 6,-346" stroke={shade(skin, -0.22)} strokeWidth={4} fill="none" strokeLinecap="round" />
        <Mouth emotion={emotion} open={mouthOpen} />

        {/* accessories */}
        {def.accessory === "glasses" && (
          <g stroke="#1f1f2a" strokeWidth={5} fill="rgba(255,255,255,0.15)">
            <circle cx={-30} cy={-366} r={27} />
            <circle cx={30} cy={-366} r={27} />
            <line x1={-3} y1={-368} x2={3} y2={-368} />
          </g>
        )}
        {def.accessory === "mustache" && (
          <path d="M-30,-330 Q-14,-346 0,-334 Q14,-346 30,-330 Q14,-326 0,-326 Q-14,-326 -30,-330Z" fill={shade(def.hair, -0.05)} />
        )}
        {def.accessory === "bindi" && <circle cx={0} cy={-396} r={5} fill="#d12e3c" />}
        {def.accessory === "headband" && (
          <path d="M-80,-390 Q0,-440 80,-390" stroke="#f0436b" strokeWidth={13} fill="none" strokeLinecap="round" />
        )}

        {/* emotion extras */}
        {emotion === "scared" && (
          <path
            transform={`translate(0,${(t % 24) * 1.2})`}
            d="M70,-420 Q82,-398 70,-390 Q58,-398 70,-420Z"
            fill="#7fd0ff"
            opacity={1 - (t % 24) / 30}
          />
        )}
        {emotion === "sad" && (
          <path
            transform={`translate(0,${(t % 30) * 1.4})`}
            d="M-44,-346 Q-36,-328 -44,-322 Q-52,-328 -44,-346Z"
            fill="#7fd0ff"
            opacity={1 - (t % 30) / 34}
          />
        )}
        {emotion === "angry" && (
          <g transform={`translate(62,-432) scale(${1 + Math.sin(t * 0.5) * 0.08})`} stroke="#e02424" strokeWidth={6} fill="none" strokeLinecap="round">
            <path d="M-12,-8 Q-4,-4 -4,-12 M12,-8 Q4,-4 4,-12 M-12,8 Q-4,4 -4,12 M12,8 Q4,4 4,12" />
          </g>
        )}
      </g>

      {/* front arm drawn last so it can cross the face */}
      <Arm side={1} target={arms.front} sleeve={sleeve} skin={skin} longSleeve={longSleeve} />
      {heldProp && ["hold", "inspect", "reach", "walk", "run"].includes(action) && (() => {
        const {H} = ik({x:62,y:-272}, arms.front, 78, 70, -1);
        return <g transform={`translate(${H.x+12},${H.y-22}) scale(.38)`}><Icon name={heldProp} t={t}/></g>;
      })()}
    </g>
  );
};
