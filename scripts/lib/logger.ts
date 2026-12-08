import fs from "node:fs";
import path from "node:path";
import { ROOT, SECRET_ENV_NAMES } from "./config";

const LOG_DIR = path.join(ROOT, "logs");
const UPLOAD_LOG = path.join(LOG_DIR, "upload-log.jsonl");
let runLogPath: string | null = null;

function redact(text: string): string {
  let out = text;
  for (const n of SECRET_ENV_NAMES) {
    const v = process.env[n];
    if (v && v.length > 6) out = out.split(v).join(`***${n}***`);
  }
  // access tokens in URLs
  return out.replace(/([?&](?:key|access_token)=)[^&\s"']+/g, "$1***");
}

export function initRunLog(runId: string): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  runLogPath = path.join(LOG_DIR, `run-${runId}.log`);
}

function write(level: string, msg: string): void {
  const line = redact(`${new Date().toISOString()} [${level}] ${msg}`);
  (level === "ERROR" ? console.error : console.log)(line);
  if (runLogPath) fs.appendFileSync(runLogPath, line + "\n");
}

export const log = {
  info: (m: string) => write("INFO", m),
  warn: (m: string) => write("WARN", m),
  error: (m: string) => write("ERROR", m),
  step: (m: string) => write("STEP", `━━ ${m}`),
};

/** Structured status events (upload results, failures) that are committed back to the repo. */
export function logEvent(event: Record<string, unknown>): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const line = redact(JSON.stringify({ at: new Date().toISOString(), ...event }));
  fs.appendFileSync(UPLOAD_LOG, line + "\n");
}

export function stepSummary(markdown: string): void {
  const p = process.env.GITHUB_STEP_SUMMARY;
  if (p) fs.appendFileSync(p, redact(markdown) + "\n");
}

export function errMsg(e: unknown): string {
  if (e instanceof Error) return redact(e.message);
  return redact(String(e));
}
