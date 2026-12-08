import fs from "node:fs";
import path from "node:path";
import type { Story, VoiceKind } from "../../src/types";
import { env } from "./config";
import type { Config } from "./config";
import { HttpError, retry } from "./retry";
import { errMsg, log } from "./logger";
import { synthMockVoice, writeWav } from "./audio";
import { SR } from "./audio";

export interface WordTime { start: number; end: number }
export interface TtsResult {
  audioFile: string; // absolute path (mp3 or wav)
  durationSec: number;
  times: WordTime[][]; // [scene][word]
  source: "elevenlabs-alignment" | "elevenlabs-estimated" | "mock";
  model: string;
}

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

interface Tok { text: string; kind: "tag" | "word"; scene: number; word: number }

const EL = "https://api.elevenlabs.io";

function voiceIdFor(kind: VoiceKind, cfg: Config): string {
  const narrator = process.env.ELEVENLABS_VOICE_ID?.trim() || cfg.tts.defaultVoiceId;
  const map: Partial<Record<VoiceKind, string | undefined>> = {
    narrator,
    male: process.env.ELEVENLABS_VOICE_MALE,
    female: process.env.ELEVENLABS_VOICE_FEMALE,
    child: process.env.ELEVENLABS_VOICE_CHILD,
    elder: process.env.ELEVENLABS_VOICE_ELDER,
  };
  return map[kind]?.trim() || narrator;
}

function buildTokens(story: Story): Tok[] {
  const toks: Tok[] = [];
  story.scenes.forEach((s, si) => {
    if (s.tag) toks.push({ text: `[${s.tag}]`, kind: "tag", scene: si, word: -1 });
    s.words.forEach((w, wi) => toks.push({ text: w.hi, kind: "word", scene: si, word: wi }));
  });
  return toks;
}

const nonSpace = (s: string) => Array.from(s).filter((c) => !/\s/.test(c));

function mapAlignment(toks: Tok[], al: Alignment, story: Story): WordTime[][] | null {
  const chars = al.characters ?? [];
  const idx: number[] = [];
  chars.forEach((c, i) => { if (!/^\s*$/.test(c)) idx.push(i); });
  const n = idx.length;
  if (!n) return null;

  const lenAll = toks.reduce((a, t) => a + nonSpace(t.text).length, 0);
  const lenWords = toks.filter((t) => t.kind === "word").reduce((a, t) => a + nonSpace(t.text).length, 0);
  const useTags = Math.abs(n - lenAll) <= Math.abs(n - lenWords);
  const expected = useTags ? lenAll : lenWords;
  if (Math.abs(n - expected) / expected > 0.2) return null;

  const times: WordTime[][] = story.scenes.map((s) => s.words.map(() => ({ start: 0, end: 0 })));
  let cursor = 0;
  const scale = expected > 1 ? (n - 1) / (expected - 1) : 1;
  const at = (k: number) => idx[Math.min(n - 1, Math.max(0, Math.round(k * scale)))];
  for (const t of toks) {
    const len = nonSpace(t.text).length;
    if (t.kind === "tag" && !useTags) continue;
    if (t.kind === "word") {
      const a = at(cursor), b = at(cursor + Math.max(0, len - 1));
      times[t.scene][t.word] = { start: al.character_start_times_seconds[a], end: al.character_end_times_seconds[b] };
    }
    cursor += len;
  }
  return times;
}

function estimateTimes(story: Story, durationSec: number): WordTime[][] {
  const all: Array<{ s: number; w: number; weight: number }> = [];
  story.scenes.forEach((sc, si) => sc.words.forEach((w, wi) => all.push({ s: si, w: wi, weight: w.hi.length + 2 + (/[.,!?।]$/.test(w.rom) ? 3 : 0) })));
  const total = all.reduce((a, x) => a + x.weight, 0);
  const lead = 0.2, usable = Math.max(1, durationSec - lead - 0.3);
  let t = lead;
  const times: WordTime[][] = story.scenes.map((s) => s.words.map(() => ({ start: 0, end: 0 })));
  for (const x of all) {
    const d = (x.weight / total) * usable;
    times[x.s][x.w] = { start: t, end: t + d * 0.88 };
    t += d;
  }
  return times;
}

function repairTimes(times: WordTime[][], duration: number): WordTime[][] {
  let prevEnd = 0;
  for (const scene of times) {
    for (const w of scene) {
      if (!Number.isFinite(w.start)) w.start = prevEnd;
      if (!Number.isFinite(w.end) || w.end <= w.start) w.end = w.start + 0.12;
      if (w.start < prevEnd) w.start = prevEnd;
      if (w.end <= w.start) w.end = w.start + 0.1;
      w.end = Math.min(w.end, duration);
      prevEnd = w.end;
    }
  }
  return times;
}

function bitrateKbps(format: string): number {
  const m = /_(\d+)$/.exec(format);
  return m ? Number(m[1]) : 128;
}

async function elevenFetch(url: string, body: unknown): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": env("ELEVENLABS_API_KEY"), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180000),
  });
  const text = await res.text();
  if (!res.ok) {
    const ra = Number(res.headers.get("retry-after"));
    throw new HttpError(res.status, `ElevenLabs HTTP ${res.status}: ${text.slice(0, 400)}`, text, ra ? ra * 1000 : undefined);
  }
  return JSON.parse(text);
}

async function requestSpeech(story: Story, toks: Tok[], cfg: Config, mode: "narrator" | "dialogue", model: string, withLang: boolean): Promise<any> {
  const fmt = cfg.tts.outputFormat;
  const settings = { stability: cfg.tts.stability, similarity_boost: 0.8, use_speaker_boost: true };
  if (mode === "dialogue") {
    const inputs = story.scenes.map((s) => {
      const kind: VoiceKind = s.speaker === "narrator" ? "narrator" : story.characters.find((c) => c.id === s.speaker)?.voice ?? "narrator";
      const text = (s.tag ? `[${s.tag}] ` : "") + s.words.map((w) => w.hi).join(" ");
      return { text, voice_id: voiceIdFor(kind, cfg) };
    });
    return elevenFetch(`${EL}/v1/text-to-dialogue/with-timestamps?output_format=${fmt}`, {
      inputs, model_id: model, settings: { stability: cfg.tts.stability },
      ...(withLang ? { language_code: cfg.tts.languageCode } : {}),
    });
  }
  // narrator: one continuous take keeps the voice consistent and the pacing natural
  const text = toks.map((t) => t.text).join(" ");
  const voice = voiceIdFor("narrator", cfg);
  return elevenFetch(`${EL}/v1/text-to-speech/${voice}/with-timestamps?output_format=${fmt}`, {
    text, model_id: model, voice_settings: settings,
    ...(withLang ? { language_code: cfg.tts.languageCode } : {}),
  });
}

export async function synthesizeNarration(story: Story, cfg: Config, workDir: string): Promise<TtsResult> {
  const toks = buildTokens(story);
  const chars = toks.reduce((n, t) => n + t.text.length + 1, 0);
  log.info(`ElevenLabs: ${chars} characters, mode=${cfg.tts.mode}, model=${cfg.tts.model}`);

  const variants: Array<{ mode: "narrator" | "dialogue"; model: string; lang: boolean }> = [];
  const modes: Array<"narrator" | "dialogue"> = cfg.tts.mode === "dialogue" ? ["dialogue", "narrator"] : ["narrator"];
  for (const mode of modes) {
    variants.push({ mode, model: cfg.tts.model, lang: true });
    variants.push({ mode, model: cfg.tts.model, lang: false });
    if (cfg.tts.fallbackModel) variants.push({ mode, model: cfg.tts.fallbackModel, lang: true });
  }

  let data: any = null;
  let used = variants[0];
  let lastErr: unknown;
  for (const v of variants) {
    try {
      data = await retry(() => requestSpeech(story, toks, cfg, v.mode, v.model, v.lang), {
        label: `elevenlabs:${v.mode}:${v.model}`,
        attempts: 3,
        baseMs: 4000,
        shouldRetry: (e) => e instanceof HttpError && (e.status === 429 || e.status >= 500) && !/quota|credit/i.test(e.body ?? ""),
      });
      used = v;
      break;
    } catch (e) {
      lastErr = e;
      if (e instanceof HttpError && (e.status === 401 || e.status === 402 || /quota_exceeded|insufficient|credits/i.test(e.body ?? ""))) {
        throw new Error(`ElevenLabs refused the request: ${errMsg(e)}. Check your API key and remaining credits.`);
      }
      log.warn(`ElevenLabs variant (${v.mode}, ${v.model}, language_code=${v.lang}) failed: ${errMsg(e).slice(0, 240)}`);
    }
  }
  if (!data) throw new Error(`ElevenLabs narration failed for every variant: ${errMsg(lastErr)}`);
  if (used.model !== cfg.tts.model) log.warn(`Using fallback voice model ${used.model} (v3 request failed)`);

  const b64: string | undefined = data.audio_base64 ?? data.audio_base64_data;
  if (!b64) throw new Error("ElevenLabs response had no audio_base64");
  const audio = Buffer.from(b64, "base64");
  const audioFile = path.join(workDir, "voice.mp3");
  fs.writeFileSync(audioFile, audio);

  const kbps = bitrateKbps(cfg.tts.outputFormat);
  const bytesDur = (audio.length * 8) / (kbps * 1000);
  const al: Alignment | undefined = data.alignment ?? data.normalized_alignment;
  const lastEnd = al?.character_end_times_seconds?.length ? Math.max(...al.character_end_times_seconds) : 0;
  const durationSec = Math.abs(bytesDur - lastEnd) > 2.5 && bytesDur > 1 ? bytesDur : Math.max(bytesDur, lastEnd + 0.2);

  let times: WordTime[][] | null = null;
  let source: TtsResult["source"] = "elevenlabs-alignment";
  const tryAligns = [data.alignment, data.normalized_alignment].filter(Boolean) as Alignment[];
  for (const a of tryAligns) {
    times = mapAlignment(toks, a, story);
    if (times) break;
  }
  if (!times) {
    log.warn("Could not map ElevenLabs timestamps to words — falling back to estimated word timing");
    times = estimateTimes(story, durationSec);
    source = "elevenlabs-estimated";
  }
  return { audioFile, durationSec, times: repairTimes(times, durationSec), source, model: used.model };
}

/** Offline stand-in used by `--mock` runs: no API calls, no credits. */
export function mockNarration(story: Story, workDir: string): TtsResult {
  const { samples, timings, duration } = synthMockVoice(story.scenes.map((s) => s.words));
  const audioFile = path.join(workDir, "voice.wav");
  writeWav(audioFile, samples, SR);
  const times: WordTime[][] = story.scenes.map((s) => s.words.map(() => ({ start: 0, end: 0 })));
  for (const t of timings) times[t.sceneIdx][t.wordIdx] = { start: t.start, end: t.end };
  return { audioFile, durationSec: duration, times, source: "mock", model: "mock" };
}
