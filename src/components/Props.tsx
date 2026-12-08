import React from "react";
import { interpolate, spring } from "remotion";
import type { PropIcon } from "../types";

// Every icon is drawn inside a ~160x160 box centred on (0,0).
export const Icon: React.FC<{ name: PropIcon; t: number }> = ({ name, t }) => {
  const ol = { stroke: "#2b1b17", strokeWidth: 7, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (name) {
    case "cup": return <g {...ol}><path d="M-54,-43 L-40,55 Q0,75 40,55 L54,-43" fill="#f5e9d2"/><ellipse cy={-43} rx={49} ry={13} fill="#98531d"/><path d="M53,-30 Q101,-38 87,9 Q77,28 44,20" fill="none"/><path d="M-15,-70 Q-35,-92 -8,-112 M18,-70 Q38,-92 15,-115" stroke="#fff" opacity={.6+Math.sin(t*.1)*.2} fill="none"/></g>;
    case "door": return <g {...ol}><rect x={-58} y={-88} width={116} height={176} rx={4} fill="#87553e"/><path d="M-44,-72 H42 V76 H-44Z" fill="#b77b52"/><circle cx={27} cy={3} r={8} fill="#ffd75e"/></g>;
    case "box": return <g {...ol}><path d="M-78,-40 L0,-77 L78,-40 V48 L0,83 L-78,48Z" fill="#c59559"/><path d="M-78,-40 L0,-3 L78,-40 M0,-3 V83" fill="none"/><path d="M-35,-59 L43,-21" stroke="#f6d49b" strokeWidth={17}/></g>;
    case "bag": return <g {...ol}><path d="M-62,-25 H62 L72,77 H-72Z" fill="#e9b347"/><path d="M-30,-25 V-48 Q0,-86 30,-48 V-25" fill="none"/></g>;
    case "apple": return <g {...ol}><path d="M0,-35 Q-70,-80 -76,-5 Q-72,80 -25,72 Q0,57 25,72 Q72,80 76,-5 Q70,-80 0,-35Z" fill="#e94d4c"/><path d="M0,-35 Q-5,-64 8,-78" fill="none"/><ellipse cx={29} cy={-64} rx={25} ry={12} fill="#60bc61" transform="rotate(-25 29 -64)"/></g>;
    case "coin": return <g {...ol}><circle r={74} fill="#f6bc3e"/><circle r={57} fill="#ffe17b"/><text x={0} y={24} textAnchor="middle" fontSize={70} fontWeight={900} fill="#965b16" stroke="none">₹</text></g>;
    case "envelope": return <g {...ol}><rect x={-83} y={-55} width={166} height={110} rx={9} fill="#f4e7c3"/><path d="M-80,-51 L0,10 L80,-51 M-80,50 L-24,-10 M80,50 L24,-10" fill="none"/></g>;
    case "water": return <g {...ol}><path d="M-55,-70 H55 L38,73 H-38Z" fill="#dff8ff"/><path d="M-48,-9 Q-20,-18 0,-9 T48,-9 L38,66 H-38Z" fill="#53c5ef" stroke="none"/></g>;
    case "ball": return <g {...ol}><circle r={72} fill="#ef8754"/><path d="M-72,0 H72 M0,-72 V72 M-52,-50 Q15,0 -52,50 M52,-50 Q-15,0 52,50" fill="none"/></g>;
    case "battery": return <g {...ol}><rect x={-38} y={-80} width={76} height={160} rx={10} fill="#263b4b"/><rect x={-18} y={-94} width={36} height={14} fill="#bac8ce"/><rect x={-27} y={-12} width={54} height={80} rx={4} fill="#73e5a2"/><path d="M8,-56 L-13,-22 H4 L-8,6 L20,-31 H3Z" fill="#ffe368" stroke="none"/></g>;

    case "money":
      return (
        <g {...ol}>
          <path d="M-46,-30 Q-70,-80 -30,-76 L30,-76 Q70,-80 46,-30 Q90,10 70,56 Q50,80 0,80 Q-50,80 -70,56 Q-90,10 -46,-30Z" fill="#f4c84a" />
          <path d="M-30,-76 L30,-76 L20,-50 L-20,-50Z" fill="#d9a82c" />
          <text x={0} y={46} textAnchor="middle" fontSize={84} fontWeight={900} fontFamily="Arial, sans-serif" fill="#2b1b17" stroke="none">₹</text>
        </g>
      );
    case "bulb":
      return (
        <g {...ol}>
          <path d="M0,-80 Q-58,-80 -58,-22 Q-58,12 -30,36 L-30,56 L30,56 L30,36 Q58,12 58,-22 Q58,-80 0,-80Z" fill="#ffe66d" />
          <rect x={-28} y={56} width={56} height={14} rx={5} fill="#aab" />
          <rect x={-20} y={70} width={40} height={12} rx={5} fill="#889" />
          {[-60, -30, 0, 30, 60].map((a) => (<line key={a} x1={Math.sin((a * Math.PI) / 180) * 98} y1={-30 - Math.cos((a * Math.PI) / 180) * 78} x2={Math.sin((a * Math.PI) / 180) * 124} y2={-30 - Math.cos((a * Math.PI) / 180) * 100} stroke="#ffcf33" opacity={0.6 + 0.4 * Math.sin(t * 0.4)} />))}
        </g>
      );
    case "brain":
      return (
        <g {...ol}>
          <path d="M0,-66 Q-30,-84 -56,-60 Q-90,-52 -78,-14 Q-92,16 -64,40 Q-52,76 -12,64 Q0,72 12,64 Q52,76 64,40 Q92,16 78,-14 Q90,-52 56,-60 Q30,-84 0,-66Z" fill="#ff9fb8" />
          <path d="M0,-64 L0,62 M-40,-30 Q-18,-20 -30,4 M40,-30 Q18,-20 30,4 M-50,22 Q-28,28 -20,44 M50,22 Q28,28 20,44" fill="none" />
        </g>
      );
    case "rocket":
      return (
        <g {...ol} transform={`rotate(${-35 + Math.sin(t * 0.3) * 4})`}>
          <path d="M0,-86 Q40,-50 36,24 L-36,24 Q-40,-50 0,-86Z" fill="#f2f2f7" />
          <path d="M-36,0 L-70,40 L-36,34Z M36,0 L70,40 L36,34Z" fill="#e5483f" />
          <circle cx={0} cy={-28} r={16} fill="#5bb8ff" />
          <path d={`M-18,28 Q0,${80 + Math.sin(t * 0.8) * 14} 18,28Z`} fill="#ff9d2e" />
        </g>
      );
    case "clock":
      return (
        <g {...ol}>
          <circle cx={0} cy={0} r={70} fill="#fff" />
          <circle cx={0} cy={-80} r={14} fill="#e5483f" /><circle cx={-60} cy={-52} r={14} fill="#e5483f" /><circle cx={60} cy={-52} r={14} fill="#e5483f" />
          <line x1={0} y1={0} x2={0} y2={-46} transform={`rotate(${t * 6})`} />
          <line x1={0} y1={0} x2={30} y2={0} transform={`rotate(${t * 0.5})`} />
        </g>
      );
    case "phone":
      return (
        <g {...ol}>
          <rect x={-42} y={-80} width={84} height={160} rx={16} fill="#2f3447" />
          <rect x={-33} y={-62} width={66} height={116} rx={6} fill="#74c0ff" />
          <circle cx={0} cy={66} r={6} fill="#9aa" />
          <circle cx={-6} cy={-30} r={14 + Math.sin(t * 0.4) * 3} fill="#fff" stroke="none" opacity={0.8} />
        </g>
      );
    case "heart":
      return (
        <g {...ol} transform={`scale(${1 + Math.abs(Math.sin(t * 0.25)) * 0.12})`}>
          <path d="M0,70 Q-96,0 -70,-42 Q-40,-80 0,-36 Q40,-80 70,-42 Q96,0 0,70Z" fill="#ff4d6d" />
          <path d="M-46,-30 Q-34,-48 -18,-42" stroke="#fff" fill="none" opacity={0.7} />
        </g>
      );
    case "question":
      return (
        <g {...ol}>
          <text x={0} y={52} textAnchor="middle" fontSize={190} fontWeight={900} fontFamily="Arial Black, Arial, sans-serif" fill="#7c5cff" stroke="#2b1b17" strokeWidth={9} paintOrder="stroke">?</text>
        </g>
      );
    case "exclaim":
      return (
        <g {...ol}>
          <text x={0} y={52} textAnchor="middle" fontSize={190} fontWeight={900} fontFamily="Arial Black, Arial, sans-serif" fill="#ff4d4d" stroke="#2b1b17" strokeWidth={9} paintOrder="stroke">!</text>
        </g>
      );
    case "key":
      return (
        <g {...ol} transform="rotate(-30)">
          <circle cx={-44} cy={0} r={34} fill="#f4c84a" /><circle cx={-44} cy={0} r={13} fill="#fff" />
          <rect x={-12} y={-10} width={96} height={20} rx={6} fill="#f4c84a" />
          <rect x={52} y={10} width={14} height={28} fill="#f4c84a" /><rect x={74} y={10} width={14} height={20} fill="#f4c84a" />
        </g>
      );
    case "magnifier":
      return (
        <g {...ol} transform={`rotate(${Math.sin(t * 0.15) * 8})`}>
          <circle cx={-14} cy={-14} r={52} fill="#bfe9ff" fillOpacity={0.7} />
          <line x1={24} y1={24} x2={72} y2={72} strokeWidth={18} />
        </g>
      );
    case "book":
      return (
        <g {...ol}>
          <path d="M0,-56 Q-44,-76 -84,-58 L-84,56 Q-44,38 0,58Z" fill="#5b8def" />
          <path d="M0,-56 Q44,-76 84,-58 L84,56 Q44,38 0,58Z" fill="#7aa5ff" />
          <path d="M-60,-30 L-18,-22 M-60,-6 L-18,2 M18,-22 L60,-30 M18,2 L60,-6" fill="none" stroke="#fff" />
        </g>
      );
    case "flask":
      return (
        <g {...ol}>
          <path d="M-22,-76 L22,-76 L22,-26 L72,56 Q80,78 56,78 L-56,78 Q-80,78 -72,56 L-22,-26Z" fill="#dff7ff" />
          <path d="M-52,38 L52,38 L72,56 Q80,78 56,78 L-56,78 Q-80,78 -72,56Z" fill="#7cf29c" />
          <rect x={-30} y={-88} width={60} height={14} rx={6} fill="#aab" />
          <circle cx={-10 + Math.sin(t * 0.3) * 6} cy={20 - ((t * 2) % 40)} r={7} fill="#fff" stroke="none" opacity={0.8} />
        </g>
      );
    case "star":
      return (
        <g {...ol} transform={`rotate(${t * 2})`}>
          <path d="M0,-82 L24,-26 L84,-24 L36,14 L52,74 L0,40 L-52,74 L-36,14 L-84,-24 L-24,-26Z" fill="#ffd23f" />
        </g>
      );
    case "laptop":
      return (
        <g {...ol}>
          <rect x={-70} y={-62} width={140} height={90} rx={8} fill="#2f3447" />
          <rect x={-60} y={-52} width={120} height={70} rx={4} fill="#5fffd8" />
          <path d="M-90,32 L90,32 L76,56 L-76,56Z" fill="#aab" />
          <path d="M-48,-30 L-32,-20 L-48,-10 M-18,-8 L10,-8" stroke="#10333a" fill="none" />
        </g>
      );
    case "pizza":
      return (
        <g {...ol} transform="rotate(-18)">
          <path d="M0,86 L-70,-52 Q0,-82 70,-52Z" fill="#ffc857" />
          <path d="M-70,-52 Q0,-82 70,-52 L66,-38 Q0,-66 -66,-38Z" fill="#d98f3a" />
          <circle cx={-18} cy={-18} r={13} fill="#e5483f" /><circle cx={22} cy={-4} r={13} fill="#e5483f" /><circle cx={-2} cy={32} r={11} fill="#e5483f" />
        </g>
      );
    case "ghost":
      return (
        <g {...ol} transform={`translate(0,${Math.sin(t * 0.2) * 8})`}>
          <path d="M-60,70 L-60,-10 Q-60,-76 0,-76 Q60,-76 60,-10 L60,70 L36,50 L12,70 L-12,50 L-36,70Z" fill="#f4f4ff" />
          <circle cx={-20} cy={-16} r={9} fill="#2b1b17" /><circle cx={20} cy={-16} r={9} fill="#2b1b17" />
          <ellipse cx={0} cy={18} rx={12} ry={16} fill="#2b1b17" />
        </g>
      );
    case "trophy":
      return (
        <g {...ol}>
          <path d="M-46,-70 L46,-70 L40,0 Q30,30 0,34 Q-30,30 -40,0Z" fill="#ffd23f" />
          <path d="M-46,-56 Q-84,-56 -72,-18 Q-62,0 -40,0 M46,-56 Q84,-56 72,-18 Q62,0 40,0" fill="none" />
          <rect x={-10} y={34} width={20} height={26} fill="#e0a82a" /><rect x={-40} y={60} width={80} height={18} rx={6} fill="#a8734b" />
        </g>
      );
  }
};

export const PropPopup: React.FC<{
  name: PropIcon; frame: number; fps: number; duration: number; x: number; y: number; flip?: boolean;
}> = ({ name, frame, fps, duration, x, y }) => {
  const appear = spring({ frame, fps, config: { damping: 7, stiffness: 190, mass: 0.6 } });
  const leave = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const s = appear * leave * 1.45;
  const float = Math.sin(frame * 0.1) * 12;
  const wob = Math.sin(frame * 0.18) * 5 * appear;
  return (
    <g transform={`translate(${x},${y + float}) rotate(${wob}) scale(${Math.max(s, 0.001)})`}>
      <circle r={120} fill="#fff" opacity={0.28 * leave} />
      <circle r={96} fill="#fff" opacity={0.3 * leave} />
      <Icon name={name} t={frame} />
    </g>
  );
};
