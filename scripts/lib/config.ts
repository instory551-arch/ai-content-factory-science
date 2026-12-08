import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");

export interface Config {
  channelName: string;
  utcOffsetMinutes: number;
  branding: { handle: string };
  slots: string[];
  story: {
    minSeconds: number; maxSeconds: number; hardMinSeconds: number; hardMaxSeconds: number;
    wordsPerSecond: number; minScenes: number; maxScenes: number; categories: Record<string, number>;
  };
  gemini: { models: string[]; embeddingModel: string; temperature: number; maxAttempts: number };
  trends: { enabled: boolean; geo: string; maxSignals: number };
  tts: {
    model: string; fallbackModel: string; mode: "narrator" | "dialogue"; outputFormat: string;
    stability: number; defaultVoiceId: string; languageCode: string;
  };
  video: { fps: number; crf: number; tailSeconds: number; concurrency: number | null };
  youtube: { categoryId: string; madeForKids: boolean; containsSyntheticMedia: boolean; language: string };
  instagram: { graphVersion: string; shareToFeed: boolean; uploadMethod: "resumable" | "public_url"; fallbackToPublicUrl: boolean };
  dedupe: { jaccardThreshold: number; embeddingThreshold: number; historyWindow: number; recordPreviews: boolean };
  publishing: { requireSuccessfulPreviews: number; waitForSlot: boolean; maxWaitMinutes: number };
}

export function loadEnvFile(): void {
  // Tiny .env loader for local runs (GitHub Actions injects real env vars from Secrets).
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    const v = m[2].replace(/^["']|["']$/g, "");
    if (process.env[m[1]] === undefined && v !== "") process.env[m[1]] = v;
  }
}

export function loadConfig(): Config {
  loadEnvFile();
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "config.json"), "utf8")) as Config;
  if (process.env.TTS_MODE === "dialogue" || process.env.TTS_MODE === "narrator") cfg.tts.mode = process.env.TTS_MODE;
  if (process.env.GEMINI_MODEL) cfg.gemini.models = [process.env.GEMINI_MODEL, ...cfg.gemini.models];
  return cfg;
}

export function env(name: string, required = true): string {
  const v = process.env[name]?.trim();
  if (!v && required) throw new Error(`Missing environment variable / GitHub Secret: ${name}`);
  return v ?? "";
}

export const SECRET_ENV_NAMES = [
  "GEMINI_API_KEY", "ELEVENLABS_API_KEY", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN",
  "YOUTUBE_API_KEY", "INSTAGRAM_ACCESS_TOKEN", "META_APP_SECRET",
];
