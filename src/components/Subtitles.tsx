import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { TimedWord } from "../types";

// Fonts are shipped with the project (npm @fontsource packages, copied into the render's public dir),
// so rendering never depends on Google Fonts being reachable.
const poppins = '"PoppinsLocal", "Poppins", "Arial Black", Arial, sans-serif';
const bangers = '"BangersLocal", "Bangers", Impact, "Arial Black", sans-serif';
export const FONT_BODY = poppins;
export const FONT_DISPLAY = bangers;

interface Chunk {
  words: TimedWord[];
  start: number;
  end: number;
}

// Group words into short, readable lines: max 4 words, break after punctuation.
export function buildChunks(words: TimedWord[], maxWords = 4, maxChars = 24): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: TimedWord[] = [];
  const flush = () => {
    if (cur.length) {
      chunks.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
      cur = [];
    }
  };
  for (const w of words) {
    const chars = cur.reduce((n, x) => n + x.rom.length + 1, 0) + w.rom.length;
    if (cur.length >= maxWords || chars > maxChars) flush();
    cur.push(w);
    if (/[.,!?;:…]$/.test(w.rom)) flush();
  }
  flush();
  // Each chunk stays visible until the next one starts (no flicker in pauses).
  for (let i = 0; i < chunks.length; i++) {
    const next = chunks[i + 1];
    chunks[i].end = next ? Math.max(chunks[i].end, next.start - 0.001) : chunks[i].end + 0.5;
  }
  return chunks;
}

const COLORS = ["#ffe600", "#7dffb2", "#ff9de2", "#8fe3ff"];

export const Subtitles: React.FC<{ words: TimedWord[]; yCenter?: number }> = ({ words, yCenter = 1470 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chunks = React.useMemo(() => buildChunks(words), [words]);
  const t = frame / fps;
  const chunkIdx = chunks.findIndex((c) => t >= c.start - 0.04 && t < c.end);
  if (chunkIdx < 0) return null;
  const chunk = chunks[chunkIdx];
  const chunkIn = spring({ frame: frame - Math.round(chunk.start * fps), fps, config: { damping: 14, stiffness: 220, mass: 0.5 } });

  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: yCenter - 150,
        height: 300,
        display: "flex",
        flexWrap: "wrap",
        alignContent: "center",
        justifyContent: "center",
        gap: "8px 40px",
        transform: `scale(${0.9 + 0.1 * Math.min(chunkIn, 1.2)})`,
      }}
    >
      {chunk.words.map((w, i) => {
        const active = t >= w.start - 0.02 && t < w.end + 0.06;
        const past = t >= w.end + 0.06;
        const pop = spring({ frame: frame - Math.round(w.start * fps), fps, config: { damping: 9, stiffness: 260, mass: 0.45 } });
        const color = active ? COLORS[(chunkIdx + i) % COLORS.length] : "#ffffff";
        const scale = active ? 1 + 0.1 * Math.min(pop, 1.3) : 1;
        return (
          <span
            key={`${chunkIdx}-${i}`}
            style={{
              fontFamily: poppins,
              fontWeight: 800,
              fontSize: 76,
              lineHeight: 1.05,
              textTransform: "uppercase",
              color,
              opacity: past || active ? 1 : 0.55,
              WebkitTextStroke: "14px #101018",
              paintOrder: "stroke fill",
              textShadow: "0 8px 0 rgba(0,0,0,0.55)",
              transform: `scale(${scale}) translateY(${active ? -6 * Math.min(pop, 1) : 0}px) rotate(${active ? (i % 2 ? 1.5 : -1.5) : 0}deg)`,
              display: "inline-block",
              letterSpacing: 1,
            }}
          >
            {w.rom}
          </span>
        );
      })}
    </div>
  );
};

export const HookTitle: React.FC<{ small: string; big: string }> = ({ small, big }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const inS = spring({ frame, fps, config: { damping: 11, stiffness: 140, mass: 0.7 } });
  if ((!big && !small) || frame >= 4 * fps) return null;
  const fade = Math.min(1, Math.max(0,(4*fps-frame)/(fps*.5)));
  const stroke = { WebkitTextStroke: "12px #101018", paintOrder: "stroke fill" as const, textShadow: "0 7px 0 rgba(0,0,0,0.45)" };
  return (
    <div style={{ position: "absolute", left: 40, right: 40, top: 110, opacity: fade, textAlign: "center", transform: `scale(${inS}) translateY(${Math.sin(frame * 0.05) * 3}px)`, fontFamily: poppins, fontWeight: 800, textTransform: "uppercase", lineHeight: 1.08 }}>
      {small && <div style={{ fontSize: 58, color: "#fff", ...stroke }}>{small}</div>}
      <div style={{ fontSize: 92, color: "#ffd21f", ...stroke }}>{big}</div>
    </div>
  );
};

/** Pill at the bottom (e.g. "SACH YA MYTH?"); switches to the follow call-to-action in the last seconds. */
export const BadgePill: React.FC<{ text: string; cta: string; ctaFromSec: number }> = ({ text, cta, ctaFromSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const showCta = frame / fps >= ctaFromSec && !!cta;
  const label = showCta ? cta : text;
  if (!label) return null;
  const start = showCta ? Math.round(ctaFromSec * fps) : 6;
  const s = spring({ frame: frame - start, fps, config: { damping: 10, stiffness: 170 } });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 1690, display: "flex", justifyContent: "center", transform: `scale(${Math.min(s, 1.1)})` }}>
      <div style={{ fontFamily: poppins, fontWeight: 800, fontSize: 46, color: "#1b1b2f", background: showCta ? "linear-gradient(90deg,#ffd21f,#ff9d2e)" : "#ffd21f", border: "6px solid #1b1b2f", padding: "14px 44px", borderRadius: 60, boxShadow: "0 8px 0 rgba(0,0,0,0.35)", textTransform: "uppercase" }}>
        {label}
      </div>
    </div>
  );
};

/** Persistent, compact brand watermark, clear of the centered opening hook. */
export const BrandLogo: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", top: 34, left: 42, height: 62, display: "flex", alignItems: "center", gap: 13, padding: "0 20px 0 10px", borderRadius: 18, background: "rgba(16,16,24,0.76)", border: "2px solid rgba(255,255,255,0.24)", boxShadow: "0 3px 14px rgba(0,0,0,0.25)", pointerEvents: "none" }}>
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#ffd21f" />
      <path d="M15 10 L30 20 L15 30 Z" fill="#101018" />
    </svg>
    <span style={{ fontFamily: poppins, fontWeight: 800, fontSize: 32, lineHeight: 1, letterSpacing: -0.5, color: "#ffffff", whiteSpace: "nowrap" }}>{text || "In-story"}</span>
  </div>
);
