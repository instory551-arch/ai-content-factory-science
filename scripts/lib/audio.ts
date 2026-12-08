import fs from "node:fs";
import path from "node:path";
import type { MusicMood, SfxName } from "../../src/types";
import { SFX } from "../../src/types";

// Everything here is synthesized from scratch with maths (sine/triangle waves + noise), so there are
// no copyright or licensing issues: the music and effects are original to this project.

export const SR = 44100;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Wave = "sine" | "tri" | "saw" | "square";
function osc(w: Wave, ph: number): number {
  switch (w) {
    case "tri": return (2 / Math.PI) * Math.asin(Math.sin(ph));
    case "saw": { const x = ph / TAU; return 2 * (x - Math.floor(x + 0.5)); }
    case "square": return Math.sin(ph) > 0 ? 0.6 : -0.6;
    default: return Math.sin(ph);
  }
}

function addTone(buf: Float32Array, startSec: number, dur: number, freq: number, amp: number, wave: Wave, attack = 0.01, release = 0.1, freqEnd?: number) {
  const s0 = Math.floor(startSec * SR);
  const n = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const f = freqEnd ? freq * Math.pow(freqEnd / freq, t / dur) : freq;
    phase += (TAU * f) / SR;
    const env = Math.min(1, t / attack) * (t > dur - release ? Math.max(0, (dur - t) / release) : 1);
    buf[idx] += osc(wave, phase) * amp * env;
  }
}

function addNoise(buf: Float32Array, startSec: number, dur: number, amp: number, r: () => number, hp = 0.0, decay = 6) {
  const s0 = Math.floor(startSec * SR);
  const n = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const x = r() * 2 - 1;
    const y = hp > 0 ? x - prev * hp : x;
    prev = x;
    buf[idx] += y * amp * Math.exp((-decay * i) / n);
  }
}

function normalize(buf: Float32Array, peak = 0.8) {
  let m = 0;
  for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
  if (m > 0) { const g = peak / m; for (let i = 0; i < buf.length; i++) buf[i] *= g; }
}

export function writeWav(file: string, samples: Float32Array, sr = SR) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write("WAVE", 8);
  data.write("fmt ", 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sr, 24); data.writeUInt32LE(sr * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

// ------------------------------------------------------------------ SFX

export function synthSfx(name: SfxName): Float32Array {
  const r = rng(name.length * 9973 + name.charCodeAt(0));
  const mk = (sec: number) => new Float32Array(Math.floor(sec * SR));
  let b: Float32Array;
  switch (name) {
    case "pop":
      b = mk(0.22); addTone(b, 0, 0.16, 720, 0.9, "sine", 0.002, 0.1, 160); addNoise(b, 0, 0.02, 0.2, r, 0.5, 8); break;
    case "whoosh": {
      b = mk(0.55);
      let lp = 0;
      for (let i = 0; i < b.length; i++) {
        const t = i / b.length;
        const k = 0.02 + 0.5 * Math.sin(Math.PI * t) ** 2;
        lp += k * ((r() * 2 - 1) - lp);
        b[i] = lp * 2.2 * Math.sin(Math.PI * t) ** 1.5;
      }
      break;
    }
    case "ding":
      b = mk(1.1); addTone(b, 0, 1.0, 1318, 0.5, "sine", 0.003, 0.9); addTone(b, 0, 0.8, 1976, 0.25, "sine", 0.003, 0.7); addTone(b, 0, 0.5, 2637, 0.1, "sine", 0.003, 0.4); break;
    case "boing":
      b = mk(0.6);
      for (let i = 0; i < b.length; i++) {
        const t = i / SR;
        const f = 180 + 260 * Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5) + Math.sin(t * 50) * 40 * Math.exp(-t * 4);
        b[i] = Math.sin(TAU * f * t) * 0.7 * Math.exp(-t * 5);
      }
      break;
    case "thud":
      b = mk(0.4); addTone(b, 0, 0.3, 110, 1.0, "sine", 0.002, 0.25, 40); addNoise(b, 0, 0.06, 0.4, r, 0, 12); break;
    case "sparkle":
      b = mk(0.8);
      for (let k = 0; k < 9; k++) addTone(b, k * 0.055, 0.28, 1500 + k * 260 + r() * 200, 0.22, "sine", 0.002, 0.24);
      break;
    case "scratch":
      b = mk(0.45); addTone(b, 0, 0.18, 1100, 0.5, "saw", 0.002, 0.04, 260); addTone(b, 0.18, 0.2, 300, 0.5, "saw", 0.002, 0.05, 1200); addNoise(b, 0, 0.4, 0.15, r, 0.7, 3); break;
    case "fail": {
      b = mk(1.5);
      const notes = [392, 370, 349, 311];
      notes.forEach((f, i) => addTone(b, i * 0.28, i === 3 ? 0.5 : 0.28, f, 0.45, "saw", 0.02, 0.1, i === 3 ? f * 0.78 : undefined));
      break;
    }
    case "sting":
      b = mk(1.4);
      [110, 116.5, 164.8, 233].forEach((f, i) => {
        const dur = 1.2;
        const s0 = 0;
        for (let k = 0; k < dur * SR; k++) {
          const t = k / SR;
          const env = Math.min(1, t / 0.5) * Math.exp(-Math.max(0, t - 0.45) * 2.6);
          b[s0 + k] += Math.sin(TAU * f * t) * 0.28 * env * (i === 3 ? 0.5 : 1);
        }
      });
      break;
    case "tick":
    default:
      b = mk(0.08); addNoise(b, 0, 0.03, 0.6, r, 0.6, 10); addTone(b, 0, 0.04, 1800, 0.3, "square", 0.001, 0.03); break;
  }
  normalize(b, 0.85);
  return b;
}

export function writeAllSfx(dir: string) {
  for (const n of SFX) writeWav(path.join(dir, `${n}.wav`), synthSfx(n));
}

// ------------------------------------------------------------------ MUSIC

interface MoodDef {
  bpm: number; root: number; chords: number[][]; arp: number[]; arpOct: number; arpWave: Wave;
  arpDensity: number; bass: number[]; kick: number[]; hat: number[]; clap: number[]; padAmp: number; swing?: number;
}

const MOODS: Record<MusicMood, MoodDef> = {
  funny: { bpm: 124, root: 60, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], arp: [0, 2, 1, 2, 0, 2, 1, 2], arpOct: 12, arpWave: "tri", arpDensity: 0.95, bass: [0, 3, 4, 7], kick: [0, 4], hat: [1, 3, 5, 7], clap: [2, 6], padAmp: 0.05 },
  mystery: { bpm: 80, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], arp: [0, 2, 1, 2], arpOct: 12, arpWave: "sine", arpDensity: 0.45, bass: [0], kick: [0, 3], hat: [], clap: [], padAmp: 0.1 },
  inspire: { bpm: 108, root: 60, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], arp: [0, 1, 2, 1, 0, 1, 2, 1], arpOct: 12, arpWave: "tri", arpDensity: 0.85, bass: [0, 4], kick: [0, 4], hat: [2, 6], clap: [2, 6], padAmp: 0.08 },
  science: { bpm: 100, root: 62, chords: [[0, 4, 7, 11], [2, 5, 9, 12], [4, 7, 11, 14], [-3, 0, 4, 7]], arp: [0, 3, 1, 2, 3, 1, 2, 0], arpOct: 24, arpWave: "square", arpDensity: 0.7, bass: [0, 5], kick: [0, 5], hat: [2, 4, 6], clap: [], padAmp: 0.06 },
  chill: { bpm: 84, root: 60, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], arp: [0, 2, 1, 3], arpOct: 12, arpWave: "sine", arpDensity: 0.6, bass: [0, 3], kick: [0, 5], hat: [2, 4, 6], clap: [4], padAmp: 0.09 },
};

export function synthMusic(mood: MusicMood, seconds: number, seed = 1): Float32Array {
  const m = MOODS[mood] ?? MOODS.funny;
  const r = rng(seed * 7919 + mood.length);
  const total = Math.ceil((seconds + 1) * SR);
  const buf = new Float32Array(total);
  const step = 60 / m.bpm / 2; // eighth note
  const steps = Math.ceil((seconds + 1) / step);

  for (let s = 0; s < steps; s++) {
    const t0 = s * step;
    const bar = Math.floor(s / 8);
    const chord = m.chords[bar % m.chords.length];
    const pos = s % 8;

    if (pos === 0) {
      for (const off of chord) addTone(buf, t0, step * 8, midi(m.root + off - 12), m.padAmp, "sine", 0.35, 0.5);
      if (mood === "mystery") addTone(buf, t0, step * 8, midi(m.root + chord[0] - 24) * 1.007, m.padAmp * 0.9, "tri", 0.6, 0.8);
    }
    if (m.bass.includes(pos)) addTone(buf, t0, step * 1.8, midi(m.root + chord[0] - 24), 0.2, "tri", 0.01, 0.12);
    if (r() < m.arpDensity) {
      const idx = m.arp[pos % m.arp.length] % chord.length;
      const swing = pos % 2 ? (m.swing ?? 0) * step : 0;
      addTone(buf, t0 + swing, step * 0.9, midi(m.root + chord[idx] + m.arpOct), 0.07, m.arpWave, 0.004, 0.14);
    }
    if (m.kick.includes(pos)) addTone(buf, t0, 0.2, 130, 0.5, "sine", 0.002, 0.16, 46);
    if (m.hat.includes(pos)) addNoise(buf, t0, 0.05, 0.09, r, 0.8, 9);
    if (m.clap.includes(pos)) addNoise(buf, t0, 0.14, 0.14, r, 0.5, 7);
  }

  // gentle one-pole low-pass to soften harshness
  let y = 0;
  for (let i = 0; i < buf.length; i++) { y += 0.35 * (buf[i] - y); buf[i] = y; }
  normalize(buf, 0.75);
  const out = buf.subarray(0, Math.ceil(seconds * SR));
  const fi = Math.floor(0.6 * SR), fo = Math.floor(1.6 * SR);
  for (let i = 0; i < fi && i < out.length; i++) out[i] *= i / fi;
  for (let i = 0; i < fo && i < out.length; i++) out[out.length - 1 - i] *= i / fo;
  return Float32Array.from(out);
}

// ------------------------------------------------------------------ MOCK VOICE (offline testing only)

export interface MockTiming { sceneIdx: number; wordIdx: number; start: number; end: number }

/** Synthetic "mumble" voice so the whole pipeline can be tested without any API credits. */
export function synthMockVoice(scenes: Array<Array<{ rom: string }>>): { samples: Float32Array; timings: MockTiming[]; duration: number } {
  const timings: MockTiming[] = [];
  let t = 0.25;
  for (let si = 0; si < scenes.length; si++) {
    for (let wi = 0; wi < scenes[si].length; wi++) {
      const w = scenes[si][wi].rom;
      const dur = 0.16 + 0.042 * w.length;
      timings.push({ sceneIdx: si, wordIdx: wi, start: t, end: t + dur });
      t += dur + (/[.,!?]$/.test(w) ? 0.28 : 0.05);
    }
    t += 0.12;
  }
  const duration = t + 0.3;
  const samples = new Float32Array(Math.ceil(duration * SR));
  const r = rng(42);
  for (const tm of timings) {
    const base = 120 + r() * 60;
    const n = Math.floor((tm.end - tm.start) * SR);
    const s0 = Math.floor(tm.start * SR);
    for (let i = 0; i < n; i++) {
      const tt = i / SR;
      const env = Math.sin((Math.PI * i) / n) ** 0.7 * (0.55 + 0.45 * Math.abs(Math.sin(tt * 22)));
      samples[s0 + i] += (Math.sin(TAU * base * tt) * 0.5 + Math.sin(TAU * base * 2.01 * tt) * 0.25 + Math.sin(TAU * base * 3.02 * tt) * 0.12) * env * 0.5;
    }
  }
  return { samples, timings, duration };
}
