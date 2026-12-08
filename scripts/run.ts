import fs from "node:fs";
import path from "node:path";
import { ROOT, loadConfig } from "./lib/config";
import type { Config } from "./lib/config";
import { errMsg, initRunLog, log, logEvent, stepSummary } from "./lib/logger";
import { loadHistory, saveHistory, tokenize, successfulPreviewCount } from "./lib/history";
import type { HistoryEntry, PlatformStatus } from "./lib/history";
import { fetchSignals } from "./lib/trends";
import { generateStory } from "./lib/gemini";
import { mockStory } from "./lib/mock";
import { mockNarration, synthesizeNarration } from "./lib/tts";
import { buildTimeline } from "./lib/timeline";
import { synthMusic, writeAllSfx, writeWav } from "./lib/audio";
import { renderVideo } from "./lib/render";
import { uploadToYouTube } from "./lib/youtube";
import { uploadToInstagram } from "./lib/instagram";
import { sleep } from "./lib/retry";
import type { Story } from "../src/types";

type Mode = "preview" | "private" | "publish";

function parseArgs() {
  const a = process.argv.slice(2);
  const get = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  return {
    mode: (get("--mode") ?? process.env.PUBLISH_MODE ?? "preview") as Mode,
    mock: a.includes("--mock"),
    wait: a.includes("--wait"),
  };
}

function runId(): string {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
}

/** Public publishing needs BOTH an explicit publish request AND enough successful preview runs. */
function resolveMode(requested: Mode, mock: boolean, cfg: Config): { mode: Mode; note?: string } {
  if (mock) return { mode: "preview", note: "mock run — never uploads" };
  if (!["preview", "private", "publish"].includes(requested)) return { mode: "preview", note: `unknown mode "${requested}" → preview` };
  if (requested !== "publish") return { mode: requested };
  if (process.env.PUBLISH_MODE !== "publish") return { mode: "preview", note: "PUBLISH_MODE is not set to 'publish' → public publishing stays disabled" };
  const ok = successfulPreviewCount(loadHistory());
  if (ok < cfg.publishing.requireSuccessfulPreviews) {
    return { mode: "preview", note: `only ${ok}/${cfg.publishing.requireSuccessfulPreviews} successful preview runs so far → running as preview` };
  }
  return { mode: "publish" };
}

function nextSlot(cfg: Config, now = new Date()): { label: string; at: Date } {
  const off = cfg.utcOffsetMinutes * 60000;
  const local = new Date(now.getTime() + off);
  let best: { label: string; at: Date } | null = null;
  for (let dayShift = 0; dayShift <= 1; dayShift++) {
    for (const s of cfg.slots) {
      const [h, m] = s.split(":").map(Number);
      const at = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + dayShift, h, m) - off);
      if (at.getTime() >= now.getTime() - 10 * 60000 && (!best || at < best.at)) best = { label: s, at };
    }
  }
  return best!;
}

function buildCaption(story: Story, cfg: Config, forInstagram: boolean): string {
  const tags = story.hashtags.slice(0, forInstagram ? 20 : 12).join(" ");
  const body = [story.title, "", story.description, "", tags, "", "AI-generated cartoon story (script, voice and visuals made with AI tools)."].join("\n");
  return body.slice(0, forInstagram ? 2200 : 4800);
}

function qualityChecks(story: Story, durationSec: number, file: string, source: string, cfg: Config): string[] {
  const problems: string[] = [];
  if (durationSec < cfg.story.hardMinSeconds || durationSec > cfg.story.hardMaxSeconds + 4) problems.push(`duration ${durationSec.toFixed(1)}s outside ${cfg.story.hardMinSeconds}-${cfg.story.hardMaxSeconds}s`);
  if (story.scenes.length < cfg.story.minScenes) problems.push("too few scenes");
  if (!fs.existsSync(file) || fs.statSync(file).size < 300_000) problems.push("rendered file missing or suspiciously small");
  if (source === "elevenlabs-estimated") problems.push("animation cue timing was estimated (ElevenLabs alignment unavailable) — check sync by eye");
  return problems;
}

async function main() {
  const args = parseArgs();
  const cfg = loadConfig();
  const id = runId();
  initRunLog(id);
  const outDir = path.join(ROOT, "out", id);
  const publicDir = path.join(outDir, "public");
  fs.mkdirSync(path.join(publicDir, "sfx"), { recursive: true });
  fs.mkdirSync(path.join(publicDir, "fonts"), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "node_modules/@fontsource/poppins/files/poppins-latin-800-normal.woff2"), path.join(publicDir, "fonts/poppins-800.woff2"));
  fs.copyFileSync(path.join(ROOT, "node_modules/@fontsource/bangers/files/bangers-latin-400-normal.woff2"), path.join(publicDir, "fonts/bangers-400.woff2"));

  const { mode, note } = resolveMode(args.mode, args.mock, cfg);
  log.step(`Run ${id} — mode: ${mode}${args.mock ? " (MOCK, no APIs)" : ""}`);
  if (note) log.warn(note);

  const history = loadHistory();
  const entry: HistoryEntry = {
    id, createdAt: new Date().toISOString(), mode, mock: args.mock, topicKey: "", title: "", category: "", summary: "",
    tokens: [], rendered: false, previewOk: false,
    youtube: { status: "skipped" }, instagram: { status: "skipped" },
  };
  let failed = false;
  const report: Record<string, unknown> = { runId: id, mode, mock: args.mock, note };

  try {
    // ---------------------------------------------------------------- 1-3 story + voice
    let story: Story;
    let embedding: number[] | undefined;
    let tts;
    if (args.mock) {
      story = mockStory(cfg);
      tts = mockNarration(story, publicDir);
    } else {
      log.step("Researching trends");
      const signals = await fetchSignals(cfg);
      let feedback: string | undefined;
      for (let attempt = 1; attempt <= 2; attempt++) {
        log.step(`Writing story with Gemini (attempt ${attempt})`);
        const res = await generateStory({ cfg, history, signals, feedback });
        story = res.story; embedding = res.embedding;
        log.step("Recording narration with ElevenLabs");
        tts = await synthesizeNarration(story, cfg, publicDir);
        log.info(`Narration: ${tts.durationSec.toFixed(1)}s (${tts.source}, model ${tts.model})`);
        if (tts.durationSec >= cfg.story.hardMinSeconds && tts.durationSec <= cfg.story.hardMaxSeconds) break;
        feedback = `The narration of your last story "${story.title}" came out ${tts.durationSec.toFixed(0)} seconds; it must be ${cfg.story.minSeconds}-${cfg.story.maxSeconds}s. ${tts.durationSec > cfg.story.maxSeconds ? "Make it shorter" : "Make it longer"} by about ${Math.abs(Math.round((tts.durationSec - 50) * cfg.story.wordsPerSecond))} words and choose a different idea.`;
        log.warn(feedback);
        if (attempt === 2) log.warn("Duration still off after retry — continuing; quality check will flag it");
      }
      story = story!; tts = tts!;
    }
    story = story!; tts = tts!;

    entry.topicKey = story.topicKey; entry.title = story.title; entry.category = story.category;
    entry.summary = story.topicSummary;
    entry.tokens = tokenize(`${story.title} ${story.topicSummary} ${story.topicKey.replace(/-/g, " ")}`);
    entry.embedding = embedding;
    report.story = { title: story.title, category: story.category, scenes: story.scenes.length, factNote: story.factNote };

    // ---------------------------------------------------------------- 4 audio + timeline
    log.step("Composing music and sound effects");
    const voiceFile = path.basename(tts.audioFile);
    const totalSec = tts.durationSec + cfg.video.tailSeconds;
    writeWav(path.join(publicDir, "music.wav"), synthMusic(story.musicMood, totalSec, Date.now() % 1000));
    writeAllSfx(path.join(publicDir, "sfx"));
    const props = buildTimeline(story, tts, cfg, { voiceFile, musicFile: "music.wav" });
    fs.writeFileSync(path.join(outDir, "story.json"), JSON.stringify(story, null, 2));
    fs.writeFileSync(path.join(outDir, "timeline.json"), JSON.stringify(props, null, 1));

    // ---------------------------------------------------------------- 5 render
    log.step("Rendering video");
    const videoFile = path.join(outDir, "final.mp4");
    await renderVideo(props, cfg, publicDir, videoFile);
    entry.rendered = true;

    const problems = qualityChecks(story, tts.durationSec, videoFile, tts.source, cfg);
    entry.previewOk = !args.mock && problems.length === 0;
    report.qualityProblems = problems;
    if (problems.length) log.warn(`Quality checks: ${problems.join("; ")}`); else log.info("Quality checks passed");

    const ytMeta = { title: story.youtubeTitle, description: buildCaption(story, cfg, false), tags: story.hashtags };
    fs.writeFileSync(path.join(outDir, "metadata.json"), JSON.stringify({ youtube: ytMeta, instagramCaption: buildCaption(story, cfg, true) }, null, 2));

    // ---------------------------------------------------------------- 6 upload
    if (mode !== "preview") {
      if (problems.some((p) => /duration|missing|few scenes/.test(p))) {
        log.error("Skipping upload because a blocking quality check failed");
        entry.youtube = { status: "failed", error: "blocked by quality check" };
        entry.instagram = mode === "publish" ? { status: "failed", error: "blocked by quality check" } : { status: "skipped" };
        failed = true;
      } else {
        let slotLabel: string | undefined;
        if (args.wait && cfg.publishing.waitForSlot) {
          const slot = nextSlot(cfg);
          slotLabel = slot.label;
          const waitMs = slot.at.getTime() - Date.now();
          if (waitMs > 0 && waitMs <= cfg.publishing.maxWaitMinutes * 60000) {
            log.step(`Video ready — waiting ${Math.round(waitMs / 60000)} min for the ${slot.label} IST slot`);
            await sleep(waitMs);
          }
        }
        entry.slot = slotLabel;

        log.step(`Uploading to YouTube (${mode === "publish" ? "public" : "private"})`);
        entry.youtube = await attempt("youtube", () => uploadToYouTube(videoFile, ytMeta, mode === "publish" ? "public" : "private", cfg), mode === "publish" ? "public" : "private");
        if (entry.youtube.status === "failed") failed = true;

        if (mode === "publish") {
          log.step("Uploading to Instagram Reels");
          entry.instagram = await attempt("instagram", () => uploadToInstagram(videoFile, buildCaption(story, cfg, true), cfg, id), "public");
          if (entry.instagram.status === "failed") failed = true;
        } else {
          log.info("Instagram has no private mode — skipped in 'private' mode");
        }
      }
    } else {
      log.info("Preview mode: nothing was uploaded. Download the MP4 from the workflow artifact (or out/ locally) and review it.");
    }

    report.youtube = entry.youtube; report.instagram = entry.instagram;
    report.video = path.relative(ROOT, videoFile);
  } catch (e) {
    failed = true;
    log.error(`Run failed: ${errMsg(e)}`);
    report.error = errMsg(e);
    logEvent({ runId: id, event: "run_failed", mode, error: errMsg(e) });
  } finally {
    if (!args.mock && entry.title) {
      if (mode !== "preview" || cfg.dedupe.recordPreviews) { history.entries.push(entry); saveHistory(history, cfg); }
    }
    fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
    stepSummary(`### Content factory run ${id}\n- mode: **${mode}**${args.mock ? " (mock)" : ""}\n- title: ${entry.title || "n/a"}\n- rendered: ${entry.rendered}\n- YouTube: ${entry.youtube.status} ${entry.youtube.url ?? entry.youtube.error ?? ""}\n- Instagram: ${entry.instagram.status} ${entry.instagram.url ?? entry.instagram.error ?? ""}\n- successful previews so far: ${successfulPreviewCount(history)}/${cfg.publishing.requireSuccessfulPreviews}`);
    logEvent({ runId: id, event: "run_finished", mode, mock: args.mock, title: entry.title, rendered: entry.rendered, previewOk: entry.previewOk, youtube: entry.youtube, instagram: entry.instagram });
  }

  function attempt(platform: string, fn: () => Promise<{ id: string; url?: string }>, privacy: string): Promise<PlatformStatus> {
    return fn()
      .then((r): PlatformStatus => {
        logEvent({ runId: id, event: "upload_ok", platform, id: r.id, url: r.url, privacy });
        return { status: "uploaded", id: r.id, url: r.url, privacy, at: new Date().toISOString() };
      })
      .catch((e): PlatformStatus => {
        log.error(`${platform} upload failed: ${errMsg(e)}`);
        logEvent({ runId: id, event: "upload_failed", platform, error: errMsg(e) });
        return { status: "failed", error: errMsg(e).slice(0, 500), at: new Date().toISOString() };
      });
  }

  if (failed) process.exitCode = 1;
  log.step(failed ? "Finished WITH ERRORS" : "Finished OK");
}

main();
