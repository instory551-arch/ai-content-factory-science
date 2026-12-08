import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./config";
import type { Config } from "./config";

export type PlatformStatus = {
  status: "skipped" | "pending" | "uploaded" | "failed";
  id?: string;
  url?: string;
  privacy?: string;
  error?: string;
  at?: string;
};

export interface HistoryEntry {
  id: string; // run id
  createdAt: string;
  mode: "preview" | "private" | "publish";
  mock: boolean;
  slot?: string;
  topicKey: string;
  title: string;
  category: string;
  summary: string;
  tokens: string[];
  embedding?: number[];
  rendered: boolean;
  previewOk: boolean; // render + all quality checks passed
  youtube: PlatformStatus;
  instagram: PlatformStatus;
}

export interface History {
  version: 1;
  entries: HistoryEntry[];
}

const FILE = path.join(ROOT, "data", "history.json");

export function loadHistory(): History {
  try {
    const h = JSON.parse(fs.readFileSync(FILE, "utf8")) as History;
    if (!Array.isArray(h.entries)) throw new Error("bad");
    return h;
  } catch {
    return { version: 1, entries: [] };
  }
}

export function saveHistory(h: History, cfg: Config): void {
  // keep file small: drop embeddings of old entries, cap length
  const w = cfg.dedupe.historyWindow;
  h.entries.forEach((e, i) => { if (i < h.entries.length - w) delete e.embedding; });
  if (h.entries.length > 1500) h.entries = h.entries.slice(-1500);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(h, null, 1));
  fs.renameSync(tmp, FILE);
}

const STOP = new Set(["the", "a", "an", "of", "and", "to", "in", "is", "ka", "ki", "ke", "ek", "hai", "ya", "se", "ko", "me", "mein", "aur", "ye", "wo", "kya", "kyun", "ne", "par", "bhi"]);

export function tokenize(s: string): string[] {
  return Array.from(
    new Set(
      s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)),
    ),
  );
}

export function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const sb = new Set(b);
  let inter = 0;
  for (const x of a) if (sb.has(x)) inter++;
  return inter / (a.length + b.length - inter);
}

export function cosine(a: number[], b: number[]): number {
  let d = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

export interface Candidate { topicKey: string; title: string; summary: string; }

/** Returns a reason string when the candidate is too similar to something already made. */
export function findDuplicate(
  c: Candidate, h: History, cfg: Config, embedding?: number[],
): string | null {
  const recent = h.entries.slice(-cfg.dedupe.historyWindow);
  const toks = tokenize(`${c.title} ${c.summary} ${c.topicKey.replace(/-/g, " ")}`);
  for (const e of recent) {
    if (e.topicKey === c.topicKey) return `same topic key as "${e.title}"`;
    const j = jaccard(toks, e.tokens ?? []);
    if (j >= cfg.dedupe.jaccardThreshold) return `very similar wording to "${e.title}" (${j.toFixed(2)})`;
    if (embedding && e.embedding) {
      const cs = cosine(embedding, e.embedding);
      if (cs >= cfg.dedupe.embeddingThreshold) return `semantically close to "${e.title}" (cos ${cs.toFixed(2)})`;
    }
  }
  return null;
}

export function successfulPreviewCount(h: History): number {
  return h.entries.filter((e) => !e.mock && e.previewOk).length;
}
