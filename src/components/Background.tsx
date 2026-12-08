import React from "react";
import type { Background as Bg } from "../types";

export const GROUND_Y = 1200; // characters stand here; floor fills below
const W = 1080;
const H = 1920;

const useUid = () => React.useId().replace(/[^a-zA-Z0-9]/g, "");

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const Cloud: React.FC<{ x: number; y: number; s?: number; c?: string }> = ({ x, y, s = 1, c = "#fff" }) => (
  <g transform={`translate(${x},${y}) scale(${s})`} fill={c} opacity={0.92}>
    <ellipse cx={0} cy={0} rx={90} ry={34} />
    <ellipse cx={-50} cy={-18} rx={50} ry={34} />
    <ellipse cx={30} cy={-28} rx={58} ry={40} />
  </g>
);

const Clouds: React.FC<{ f: number; y?: number; c?: string; n?: number }> = ({ f, y = 200, c, n = 4 }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const speed = 0.35 + rnd(i) * 0.5;
      const x = ((rnd(i + 9) * (W + 500) + f * speed) % (W + 500)) - 250;
      return <Cloud key={i} x={x} y={y + rnd(i + 3) * 260} s={0.8 + rnd(i + 5) * 0.8} c={c} />;
    })}
  </g>
);

const Stars: React.FC<{ f: number; n?: number; maxY?: number }> = ({ f, n = 70, maxY = 1000 }) => (
  <g fill="#fff">
    {Array.from({ length: n }, (_, i) => (
      <circle
        key={i}
        cx={rnd(i) * W}
        cy={rnd(i + 50) * maxY}
        r={1.2 + rnd(i + 7) * 2.6}
        opacity={0.35 + 0.65 * Math.abs(Math.sin(f * 0.05 + i))}
      />
    ))}
  </g>
);

const Floor: React.FC<{ c1: string; c2: string; lines?: boolean }> = ({ c1, c2, lines = true }) => {
  const u = useUid();
  return (
  <g>
    <defs>
      <linearGradient id={`fl${u}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={c1} />
        <stop offset="1" stopColor={c2} />
      </linearGradient>
    </defs>
    <rect x={-300} y={GROUND_Y} width={W + 600} height={H - GROUND_Y + 300} fill={`url(#fl${u})`} />
    {lines &&
      [0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={-300} x2={W + 300} y1={GROUND_Y + 40 + i * i * 22 + i * 20} y2={GROUND_Y + 40 + i * i * 22 + i * 20} stroke="#000" opacity={0.07} strokeWidth={4} />
      ))}
    <rect x={-300} y={GROUND_Y - 6} width={W + 600} height={10} fill="#000" opacity={0.12} />
  </g>
  );
};

const Wall: React.FC<{ c1: string; c2: string }> = ({ c1, c2 }) => {
  const u = useUid();
  return (
  <g>
    <defs>
      <linearGradient id={`wl${u}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={c1} />
        <stop offset="1" stopColor={c2} />
      </linearGradient>
    </defs>
    <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill={`url(#wl${u})`} />
  </g>
  );
};

const Dust: React.FC<{ f: number; n?: number; c?: string }> = ({ f, n = 26, c = "#fff" }) => (
  <g fill={c}>
    {Array.from({ length: n }, (_, i) => {
      const x = (rnd(i) * W + Math.sin(f * 0.02 + i) * 30) % W;
      const y = (H - ((rnd(i + 20) * H + f * (0.6 + rnd(i + 2) * 1.2)) % H));
      return <circle key={i} cx={x} cy={y} r={2 + rnd(i + 4) * 3} opacity={0.18 + 0.2 * rnd(i + 8)} />;
    })}
  </g>
);

const Window: React.FC<{ x: number; y: number; w: number; h: number; f: number; sky?: string; night?: boolean }> = ({ x, y, w, h, f, sky = "#8fd3ff", night }) => {
  const u = useUid();
  return (
  <g>
    <rect x={x - 12} y={y - 12} width={w + 24} height={h + 24} rx={8} fill="#f5f0e6" />
    <clipPath id={`wc${u}`}><rect x={x} y={y} width={w} height={h} /></clipPath>
    <g clipPath={`url(#wc${u})`}>
      <rect x={x} y={y} width={w} height={h} fill={night ? "#10183a" : sky} />
      {night ? <g transform={`translate(${x},${y}) scale(${w / W})`}><Stars f={f} n={14} maxY={H * 0.6} /></g> : (
        <g transform={`translate(${x - 200 + ((f * 0.4) % 400)},${y + 60})`}><Cloud x={120} y={40} s={0.7} /></g>
      )}
    </g>
    <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#f5f0e6" strokeWidth={10} />
    <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#f5f0e6" strokeWidth={10} />
  </g>
  );
};

const Skyline: React.FC<{ f: number; base: number; night?: boolean; seed?: number; c?: string }> = ({ f, base, night, seed = 0, c = "#3c4a7a" }) => (
  <g>
    {Array.from({ length: 9 }, (_, i) => {
      const w = 110 + rnd(i + seed) * 80;
      const h = 260 + rnd(i + seed + 11) * 420;
      const x = i * 130 - 40;
      const cols = Math.floor(w / 28);
      const rows = Math.floor(h / 44);
      return (
        <g key={i}>
          <rect x={x} y={base - h} width={w} height={h} fill={c} />
          {Array.from({ length: rows * cols }, (_, k) => {
            const cx = x + 12 + (k % cols) * 28;
            const cy = base - h + 16 + Math.floor(k / cols) * 44;
            const on = night ? rnd(k + i * 40 + Math.floor(f / 40) * (rnd(k) > 0.93 ? 1 : 0)) > 0.45 : rnd(k + i * 13) > 0.6;
            return <rect key={k} x={cx} y={cy} width={14} height={22} fill={on ? (night ? "#ffd86b" : "#cfe9ff") : "#00000033"} opacity={on ? 0.95 : 0.5} />;
          })}
        </g>
      );
    })}
  </g>
);

const Tree: React.FC<{ x: number; s?: number; f: number; i: number }> = ({ x, s = 1, f, i }) => (
  <g transform={`translate(${x},${GROUND_Y}) scale(${s})`}>
    <rect x={-18} y={-250} width={36} height={250} fill="#7a4a2b" />
    <g transform={`rotate(${Math.sin(f * 0.03 + i) * 1.4},0,-250)`}>
      <circle cx={0} cy={-320} r={110} fill="#3fa65b" />
      <circle cx={-70} cy={-270} r={74} fill="#47b565" />
      <circle cx={72} cy={-278} r={80} fill="#38975a" />
    </g>
  </g>
);

const Bubble: React.FC<{ f: number; x: number; y: number; i: number; c: string }> = ({ f, x, y, i, c }) => {
  const p = ((f * 1.4 + i * 37) % 120) / 120;
  return <circle cx={x + Math.sin(f * 0.1 + i) * 8} cy={y - p * 110} r={5 + (1 - p) * 6} fill={c} opacity={1 - p} />;
};

// ---------------------------------------------------------------- scenes

const Bedroom: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#ffd9e6" c2="#ffc2d6" />
    <Window x={640} y={300} w={300} h={330} f={f} />
    {/* poster */}
    <rect x={110} y={330} width={190} height={250} rx={10} fill="#fff" stroke="#e8a1b8" strokeWidth={8} />
    <circle cx={205} cy={430} r={42} fill="#ffb347" />
    <path d="M130,540 L205,470 L280,540Z" fill="#6ec1ff" />
    {/* bed */}
    <rect x={-40} y={880} width={460} height={320} rx={26} fill="#7a5ad6" />
    <rect x={-40} y={800} width={80} height={400} rx={20} fill="#5f43b8" />
    <rect x={30} y={900} width={380} height={110} rx={40} fill="#fff" />
    <rect x={30} y={1010} width={400} height={190} fill="#9a7ff0" />
    {/* lamp */}
    <rect x={910} y={900} width={150} height={300} rx={10} fill="#a8734b" />
    <path d="M940,900 L1030,900 L1010,820 L960,820Z" fill="#ffe27a" />
    <rect x={982} y={900} width={16} height={30} fill="#555" />
    <Floor c1="#d9b38c" c2="#b98f66" />
    <ellipse cx={540} cy={1420} rx={330} ry={64} fill="#ff8fb1" opacity={0.7} />
    <Dust f={f} n={14} />
  </g>
);

const Office: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#dfe8f5" c2="#c3d1e8" />
    <rect x={60} y={260} width={960} height={520} rx={12} fill="#9ec9ff" />
    <g clipPath="url(#offwin)">
      <clipPath id="offwin"><rect x={60} y={260} width={960} height={520} rx={12} /></clipPath>
      <g transform="translate(0,0)"><Skyline f={f} base={780} seed={4} c="#6d86b3" /></g>
      <g transform={`translate(${((f * 0.5) % 1300) - 200},300)`}><Cloud x={0} y={0} /></g>
    </g>
    <rect x={60} y={260} width={960} height={520} rx={12} fill="none" stroke="#f4f7ff" strokeWidth={16} />
    <line x1={540} y1={260} x2={540} y2={780} stroke="#f4f7ff" strokeWidth={12} />
    {/* wall clock */}
    <circle cx={900} cy={150} r={62} fill="#fff" stroke="#34405f" strokeWidth={9} />
    <line x1={900} y1={150} x2={900} y2={108} stroke="#34405f" strokeWidth={6} strokeLinecap="round" transform={`rotate(${f * 0.5},900,150)`} />
    <line x1={900} y1={150} x2={930} y2={150} stroke="#34405f" strokeWidth={6} strokeLinecap="round" transform={`rotate(${f * 0.04},900,150)`} />
    {/* desk + monitor */}
    <rect x={-40} y={1010} width={1160} height={34} rx={8} fill="#8a5a3a" />
    <rect x={-20} y={1044} width={40} height={156} fill="#6e4528" />
    <rect x={1020} y={1044} width={40} height={156} fill="#6e4528" />
    <rect x={720} y={800} width={250} height={170} rx={12} fill="#1d2433" />
    <rect x={732} y={812} width={226} height={140} rx={6} fill="#4ea3ff" />
    {[0, 1, 2, 3].map((i) => (<rect key={i} x={745} y={826 + i * 28} width={60 + ((f * 2 + i * 31) % 120)} height={10} fill="#fff" opacity={0.7} />))}
    <rect x={830} y={970} width={30} height={40} fill="#1d2433" />
    {/* plant */}
    <rect x={90} y={930} width={70} height={80} rx={10} fill="#c4673f" />
    {[-30, 0, 30].map((dx, i) => (<ellipse key={i} cx={125 + dx} cy={890 - Math.abs(dx)} rx={20} ry={54} fill="#3fa65b" transform={`rotate(${dx * 1.2 + Math.sin(f * 0.05 + i) * 3},${125 + dx},930)`} />))}
    <Floor c1="#8c97ad" c2="#667089" />
  </g>
);

const Street: React.FC<{ f: number }> = ({ f }) => {
  const carX = ((f * 7) % 1700) - 300;
  return (
    <g>
      <defs>
        <linearGradient id="stsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6ec6ff" /><stop offset="1" stopColor="#d9f1ff" /></linearGradient>
      </defs>
      <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill="url(#stsky)" />
      <circle cx={880} cy={220} r={70} fill="#fff3a0" />
      <Clouds f={f} y={120} />
      <Skyline f={f} base={GROUND_Y - 120} seed={2} c="#7b8fb8" />
      <rect x={-300} y={GROUND_Y - 130} width={W + 600} height={140} fill="#c9ccd6" />
      <Floor c1="#4a4e5c" c2="#2f323d" lines={false} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (<rect key={i} x={((i * 220 - f * 5) % 1500) - 200} y={GROUND_Y + 230} width={120} height={16} fill="#f6e46b" />))}
      {/* lamppost */}
      <rect x={118} y={700} width={16} height={500} fill="#3b3f4d" />
      <circle cx={126} cy={690} r={26} fill="#ffe27a" />
      {/* car */}
      <g transform={`translate(${carX},${GROUND_Y + 110})`}>
        <rect x={0} y={20} width={260} height={74} rx={20} fill="#e5483f" />
        <path d="M50,22 L90,-30 L190,-30 L226,22Z" fill="#e5483f" />
        <path d="M70,18 L98,-18 L140,-18 L140,18Z M150,18 L150,-18 L184,-18 L208,18Z" fill="#bfe9ff" />
        <circle cx={62} cy={96} r={26} fill="#222" /><circle cx={198} cy={96} r={26} fill="#222" />
        <circle cx={62} cy={96} r={10} fill="#bbb" /><circle cx={198} cy={96} r={10} fill="#bbb" />
      </g>
    </g>
  );
};

const Kitchen: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#fff4d6" c2="#ffe7a8" />
    {Array.from({ length: 12 }, (_, r) => Array.from({ length: 10 }, (_, c) => (<rect key={`${r}${c}`} x={c * 110 - 20} y={r * 90 + 520} width={104} height={84} fill={(r + c) % 2 ? "#fff" : "#fff9e8"} opacity={0.55} />)))}
    <rect x={-40} y={150} width={460} height={270} rx={14} fill="#c4673f" />
    <rect x={430} y={150} width={460} height={270} rx={14} fill="#b85a35" />
    {[60, 240, 470, 690].map((x) => (<circle key={x} cx={x + 70} cy={290} r={10} fill="#ffe0b0" />))}
    <Window x={720} y={470} w={230} h={230} f={f} />
    <rect x={-40} y={880} width={1160} height={330} rx={0} fill="#d4a373" />
    <rect x={-40} y={860} width={1160} height={34} fill="#f4e4cc" />
    <rect x={130} y={720} width={260} height={140} rx={14} fill="#5d6678" />
    {[0, 1].map((i) => (<ellipse key={i} cx={200 + i * 120} cy={720} rx={46} ry={12} fill="#2d3340" />))}
    {[0, 1, 2].map((i) => (<ellipse key={i} cx={210 + Math.sin(f * 0.08 + i * 2) * 10} cy={680 - ((f * 1.2 + i * 40) % 120)} rx={16 + ((f + i * 40) % 120) * 0.12} ry={12} fill="#fff" opacity={0.5 - ((f * 1.2 + i * 40) % 120) / 260} />))}
    <Floor c1="#b9824e" c2="#8a5c33" />
  </g>
);

const Classroom: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#f6efd9" c2="#e8dcb8" />
    <rect x={90} y={230} width={820} height={440} rx={12} fill="#2f6b4f" stroke="#a6753f" strokeWidth={18} />
    <g stroke="#fff" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.85}>
      <path d="M170,330 L420,330 M170,400 Q300,370 430,410 M170,480 L330,480 M560,320 L840,320" />
      <circle cx={700} cy={520} r={60} />
      <path d={`M560,${560 + Math.sin(f * 0.05) * 6} Q600,470 650,560`} />
    </g>
    <rect x={90} y={676} width={820} height={18} fill="#a6753f" />
    <circle cx={965} cy={170} r={54} fill="#fff" stroke="#6a4a2a" strokeWidth={8} />
    <line x1={965} y1={170} x2={965} y2={132} stroke="#6a4a2a" strokeWidth={5} strokeLinecap="round" transform={`rotate(${f * 0.6},965,170)`} />
    <line x1={965} y1={170} x2={990} y2={170} stroke="#6a4a2a" strokeWidth={5} strokeLinecap="round" />
    {[100, 600].map((x) => (<g key={x}><rect x={x} y={980} width={300} height={34} rx={6} fill="#c28b52" /><rect x={x + 20} y={1014} width={20} height={186} fill="#8a5c33" /><rect x={x + 260} y={1014} width={20} height={186} fill="#8a5c33" /></g>))}
    <Floor c1="#d2a46d" c2="#a77a45" />
  </g>
);

const Lab: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#16394a" c2="#0e2633" />
    {[0, 1, 2].map((i) => (<rect key={i} x={70 + i * 330} y={220} width={280} height={190} rx={10} fill="#0a1a24" stroke="#38c6c0" strokeWidth={6} />))}
    {[0, 1, 2].map((i) => (
      <polyline key={i} fill="none" stroke="#5fffd8" strokeWidth={5} points={Array.from({ length: 14 }, (_, k) => `${90 + i * 330 + k * 19},${320 + Math.sin(k * 0.8 + f * 0.12 + i * 2) * 50 * (0.5 + 0.5 * Math.sin(i + 1))}`).join(" ")} />
    ))}
    <rect x={-40} y={880} width={1160} height={30} fill="#9fb4c2" />
    <rect x={-40} y={910} width={1160} height={290} fill="#2d4a5c" />
    {[{ x: 120, c: "#ff6b9d" }, { x: 330, c: "#7cf29c" }, { x: 760, c: "#ffd45c" }].map((fl, i) => (
      <g key={i}>
        <path d={`M${fl.x},800 L${fl.x + 20},800 L${fl.x + 20},840 L${fl.x + 70},880 L${fl.x - 50},880 L${fl.x},840Z`} fill={fl.c} opacity={0.9} />
        <Bubble f={f} x={fl.x + 10} y={850} i={i} c="#fff" />
        <Bubble f={f} x={fl.x + 10} y={850} i={i + 5} c="#fff" />
      </g>
    ))}
    <Floor c1="#274a5e" c2="#152a37" />
    <Dust f={f} n={16} c="#8ff" />
  </g>
);

const Space: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <defs><radialGradient id="spg" cx="0.5" cy="0.3" r="1"><stop offset="0" stopColor="#3a2a7a" /><stop offset="1" stopColor="#090a1f" /></radialGradient></defs>
    <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill="url(#spg)" />
    <Stars f={f} n={110} maxY={1200} />
    <g transform={`translate(${200 + Math.sin(f * 0.01) * 10},330)`}>
      <circle r={120} fill="#ff9a56" /><ellipse rx={190} ry={36} fill="none" stroke="#ffe0b8" strokeWidth={10} transform="rotate(-18)" />
      <circle cx={-40} cy={-30} r={20} fill="#e6783a" /><circle cx={40} cy={36} r={28} fill="#e6783a" />
    </g>
    <circle cx={860} cy={520} r={56} fill="#7fc8ff" /><circle cx={845} cy={505} r={22} fill="#5aa6e6" />
    <g transform={`translate(${((f * 2.4) % 1500) - 200},${760 + Math.sin(f * 0.04) * 20}) rotate(${f})`}>
      <path d="M-34,-10 L-6,-34 L30,-18 L36,16 L8,34 L-30,22Z" fill="#8a8aa6" />
    </g>
    <Floor c1="#5b5a7a" c2="#2c2b45" lines={false} />
    {[200, 620, 900].map((x, i) => (<ellipse key={i} cx={x} cy={1320 + i * 90} rx={90 - i * 14} ry={18} fill="#000" opacity={0.2} />))}
  </g>
);

const NightCity: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <defs><linearGradient id="ncsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1033" /><stop offset="1" stopColor="#3a2a6e" /></linearGradient></defs>
    <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill="url(#ncsky)" />
    <Stars f={f} n={60} maxY={700} />
    <circle cx={820} cy={240} r={80} fill="#fff6c9" /><circle cx={845} cy={225} r={72} fill="#0b1033" opacity={0.0} />
    <Skyline f={f} base={GROUND_Y - 40} night seed={7} c="#1c2250" />
    <Floor c1="#262a4d" c2="#11122b" lines={false} />
    {[0, 1, 2, 3, 4].map((i) => (<rect key={i} x={i * 240 - 60} y={GROUND_Y + 40} width={150} height={150} fill={["#ff6bcb", "#6bd9ff", "#ffd86b"][i % 3]} opacity={0.12 + 0.05 * Math.sin(f * 0.1 + i)} />))}
  </g>
);

const Market: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <defs><linearGradient id="mksky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd98a" /><stop offset="1" stopColor="#ffb4a2" /></linearGradient></defs>
    <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill="url(#mksky)" />
    <Skyline f={f} base={GROUND_Y - 200} seed={5} c="#d9826b" />
    {/* bunting */}
    <path d="M-20,150 Q540,330 1100,150" stroke="#6b3a2a" strokeWidth={5} fill="none" />
    {Array.from({ length: 14 }, (_, i) => {
      const x = i * 80 + 20;
      const y = 150 + Math.sin((x / W) * Math.PI) * 148 * 0.98;
      return <path key={i} transform={`rotate(${Math.sin(f * 0.1 + i) * 6},${x},${y})`} d={`M${x},${y} L${x + 50},${y} L${x + 25},${y + 64}Z`} fill={["#ff4d6d", "#ffd23f", "#3bceac", "#5b8def"][i % 4]} />;
    })}
    {[{ x: -20, c1: "#e5483f" }, { x: 560, c1: "#2f80ed" }].map((s, i) => (
      <g key={i}>
        <path d={`M${s.x},520 L${s.x + 520},520 L${s.x + 560},640 L${s.x - 40},640Z`} fill={s.c1} />
        {Array.from({ length: 6 }, (_, k) => (<path key={k} d={`M${s.x - 40 + k * 100},640 q50,50 100,0Z`} fill={k % 2 ? "#fff" : s.c1} />))}
        <rect x={s.x + 10} y={900} width={500} height={300} fill="#8a5c33" />
        {Array.from({ length: 12 }, (_, k) => (<circle key={k} cx={s.x + 50 + (k % 6) * 80} cy={900 + (k < 6 ? 0 : -50)} r={30} fill={["#ff7a3d", "#ffd23f", "#6fcf5b", "#e5483f"][(k + i) % 4]} />))}
      </g>
    ))}
    <Floor c1="#b88a5e" c2="#8a6240" />
  </g>
);

const Park: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <defs><linearGradient id="pksky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5ec3ff" /><stop offset="1" stopColor="#c9f0ff" /></linearGradient></defs>
    <rect x={-300} y={-300} width={W + 600} height={GROUND_Y + 300} fill="url(#pksky)" />
    <g transform="translate(860,230)"><circle r={70} fill="#fff3a0" />{Array.from({ length: 12 }, (_, i) => (<line key={i} x1={0} y1={-90} x2={0} y2={-120} stroke="#ffe066" strokeWidth={9} strokeLinecap="round" transform={`rotate(${i * 30 + f * 0.4})`} />))}</g>
    <Clouds f={f} y={110} n={5} />
    <ellipse cx={200} cy={GROUND_Y + 60} rx={620} ry={260} fill="#7bd36b" />
    <ellipse cx={900} cy={GROUND_Y + 80} rx={560} ry={230} fill="#5fbd5c" />
    <Tree x={150} f={f} i={1} s={1.1} /><Tree x={900} f={f} i={2} s={0.95} />
    <rect x={380} y={1040} width={300} height={30} rx={6} fill="#a8734b" /><rect x={390} y={1070} width={20} height={130} fill="#6b4630" /><rect x={650} y={1070} width={20} height={130} fill="#6b4630" /><rect x={380} y={960} width={300} height={24} rx={6} fill="#a8734b" />
    <Floor c1="#6fcb62" c2="#47a04a" lines={false} />
  </g>
);

const Vault: React.FC<{ f: number }> = ({ f }) => (
  <g>
    <Wall c1="#1b1d28" c2="#0c0d14" />
    <g transform="translate(540,640)">
      <circle r={330} fill="#3a3f52" stroke="#6b7390" strokeWidth={20} />
      <circle r={250} fill="#2b2f40" stroke="#555d7a" strokeWidth={10} />
      <g transform={`rotate(${f * 0.6})`}>
        <circle r={60} fill="#9aa3c4" />
        {[0, 60, 120, 180, 240, 300].map((a) => (<g key={a} transform={`rotate(${a})`}><rect x={-10} y={-210} width={20} height={150} rx={8} fill="#9aa3c4" /><circle cy={-220} r={22} fill="#c7cde6" /></g>))}
      </g>
      {Array.from({ length: 12 }, (_, i) => (<circle key={i} cx={Math.cos((i / 12) * Math.PI * 2) * 295} cy={Math.sin((i / 12) * Math.PI * 2) * 295} r={9} fill="#9aa3c4" />))}
    </g>
    <path d="M540,-80 L220,1200 L860,1200Z" fill="#fff6c9" opacity={0.08 + 0.03 * Math.sin(f * 0.08)} />
    {[0, 1].map((i) => (<line key={i} x1={-50} y1={760 + i * 90} x2={1130} y2={760 + i * 90 - 40} stroke="#ff3b3b" strokeWidth={3} opacity={0.35 + 0.3 * Math.sin(f * 0.3 + i)} />))}
    <Floor c1="#2a2d3d" c2="#12131c" />
    <Dust f={f} n={30} c="#ffe9a8" />
  </g>
);

const GRADS: Record<string, [string, string, string]> = {
  grad_navy: ["#0b1033", "#1b2a6b", "#6a7cff"],
  grad_purple: ["#c0298f", "#7a1fa2", "#ff7ad9"],
  grad_tan: ["#e9c79a", "#b98a5a", "#fff1d6"],
  grad_teal: ["#0f5257", "#0a2e3a", "#4ff0d0"],
  grad_green: ["#7fc66a", "#3f8f4a", "#d9ffb8"],
  grad_pink: ["#ffb3c7", "#ff6f9c", "#fff0f5"],
};

const Grad: React.FC<{ f: number; kind: string }> = ({ f, kind }) => {
  const u = useUid();
  const [a, b, glow] = GRADS[kind] ?? GRADS.grad_navy;
  return (
    <g>
      <defs>
        <linearGradient id={`gr${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <radialGradient id={`gl${u}`}><stop offset="0" stopColor={glow} stopOpacity="0.55" /><stop offset="1" stopColor={glow} stopOpacity="0" /></radialGradient>
      </defs>
      <rect x={-300} y={-300} width={W + 600} height={H + 600} fill={`url(#gr${u})`} />
      <circle cx={540} cy={760 + Math.sin(f * 0.03) * 14} r={560} fill={`url(#gl${u})`} />
      <g fill="#fff">
        {Array.from({ length: 22 }, (_, i) => {
          const p = ((rnd(i + 3) * H + f * (0.4 + rnd(i) * 0.9)) % H);
          return <circle key={i} cx={rnd(i + 30) * W} cy={H - p} r={3 + rnd(i + 9) * 7} opacity={0.08 + 0.12 * rnd(i + 5)} />;
        })}
      </g>
      <ellipse cx={540} cy={GROUND_Y + 14} rx={420} ry={34} fill="#000" opacity={0.18} />
    </g>
  );
};

export const BackgroundView: React.FC<{ bg: Bg; frame: number }> = ({ bg, frame }) => {
  switch (bg) {
    case "bedroom": return <Bedroom f={frame} />;
    case "office": return <Office f={frame} />;
    case "street": return <Street f={frame} />;
    case "kitchen": return <Kitchen f={frame} />;
    case "classroom": return <Classroom f={frame} />;
    case "lab": return <Lab f={frame} />;
    case "space": return <Space f={frame} />;
    case "night_city": return <NightCity f={frame} />;
    case "market": return <Market f={frame} />;
    case "park": return <Park f={frame} />;
    case "vault": return <Vault f={frame} />;
    case "grad_navy": case "grad_purple": case "grad_tan": case "grad_teal": case "grad_green": case "grad_pink":
      return <Grad f={frame} kind={bg} />;
    default: return <Park f={frame} />;
  }
};
