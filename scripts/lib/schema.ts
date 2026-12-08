import { z } from "zod";
import {
  ACCESSORIES, ACTIONS, BACKGROUNDS, CAMERAS, EMOTIONS, HAIR_STYLES, MUSIC_MOODS, OUTFITS, PROPS,
  SFX, SLOTS, SHOTS, TINTS, TRANSITIONS, VOICE_KINDS,
} from "../../src/types";
import type { CharacterDef, Scene, Story } from "../../src/types";
import type { Config } from "./config";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const en = <T extends readonly [string, ...string[]]>(vals: T, fallback: T[number]) =>
  z.enum(vals).catch(fallback);
const str = (fallback = "") => z.string().catch(fallback).transform((s) => s.trim());

const RawChar = z.object({
  id: str("A"),
  name: str("Raju"),
  skin: hex.catch("#e0ac84"),
  hair: hex.catch("#2b1b17"),
  hair_style: en(HAIR_STYLES, "short"),
  shirt: hex.catch("#3f7cff"),
  pants: hex.catch("#2f3a63"),
  outfit: en(OUTFITS, "shirt"),
  accessory: en(ACCESSORIES, "none"),
  voice: en(VOICE_KINDS, "narrator"),
});

const RawScene = z.object({
  bg: en(BACKGROUNDS, "park"),
  shot: z.enum(SHOTS).optional().catch(undefined),
  visual: str(),
  tint: en(TINTS, "none"),
  camera: en(CAMERAS, "zoom_in"),
  transition: en(TRANSITIONS, "slide_left"),
  speaker: str("narrator"),
  tag: str(""),
  words: z.array(z.object({ hi: str(), rom: str() })).catch([]),
  characters: z
    .array(
      z.object({
        id: str("A"),
        slot: en(SLOTS, "center"),
        emotion: en(EMOTIONS, "happy"),
        action: en(ACTIONS, "idle"),
        speaking: z.boolean().catch(false),
        next_action: z.enum(ACTIONS).optional().catch(undefined),
        action_word: z.number().optional().catch(undefined),
        next_emotion: z.enum(EMOTIONS).optional().catch(undefined),
        held_prop: z.enum(PROPS).optional().catch(undefined),
      }),
    )
    .catch([]),
  props: z
    .array(z.object({ icon: en(PROPS, "star"), word_index: z.number().catch(0), slot: en(SLOTS, "center") }))
    .catch([]),
  sfx: z
    .array(z.object({ name: en(SFX, "pop"), word_index: z.number().catch(0) }))
    .catch([]),
});

export const RawStory = z.object({
  title: str(),
  topic_key: str(),
  topic_summary: str(),
  category: str("daily_life"),
  hook_text: str(),
  hook_small: str(),
  badge_text: str(),
  cta_text: str("Follow karo!"),
  music_mood: en(MUSIC_MOODS, "funny"),
  youtube_title: str(),
  description: str(),
  hashtags: z.array(z.string()).catch([]),
  fact_note: str(),
  characters: z.array(RawChar).min(1),
  scenes: z.array(RawScene).min(1),
});

const DEVANAGARI = /[\u0900-\u097F]/;
const TAG = /\[[^\]]*\]/g;

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Throws an Error with a readable message — that message is fed back to Gemini for the retry. */
export function normalizeStory(raw: unknown, cfg: Config): Story {
  const parsed = RawStory.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`JSON shape invalid: ${parsed.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  const r = parsed.data;

  // characters
  const seen = new Set<string>();
  const characters: CharacterDef[] = r.characters.slice(0, 3).map((c, i) => {
    let id = (c.id || String.fromCharCode(65 + i)).toUpperCase().slice(0, 1);
    while (seen.has(id)) id = String.fromCharCode(id.charCodeAt(0) + 1);
    seen.add(id);
    return {
      id, name: c.name, skin: c.skin, hair: c.hair, hairStyle: c.hair_style, shirt: c.shirt,
      pants: c.pants, outfit: c.outfit, accessory: c.accessory, voice: c.voice,
    };
  });
  const idMap = new Map<string, string>();
  r.characters.slice(0, 3).forEach((c, i) => idMap.set((c.id || "").toUpperCase().slice(0, 1) || String.fromCharCode(65 + i), characters[i].id));
  const resolveId = (x: string) => {
    const u = x.toUpperCase().slice(0, 1);
    return idMap.get(u) ?? (characters.find((c) => c.name.toLowerCase() === x.toLowerCase())?.id ?? "");
  };

  // scenes
  const scenes: Scene[] = [];
  for (const s of r.scenes) {
    const words = s.words
      .map((w) => ({
        hi: w.hi.replace(TAG, "").replace(/\s+/g, " ").trim(),
        rom: w.rom.replace(TAG, "").replace(/\s+/g, " ").trim(),
      }))
      .filter((w) => w.hi && w.rom);
    if (words.length < 3) continue;
    const chars = s.characters
      .map((c) => ({ ...c, id: resolveId(c.id) }))
      .filter((c) => c.id)
      .slice(0, 2);
    if (chars.length === 2 && chars[0].id === chars[1].id) chars.pop();
    if (chars.length === 2 && chars[0].slot === chars[1].slot) {
      chars[0].slot = "left";
      chars[1].slot = "right";
    }
    if (chars.length === 2 && chars[0].slot === "center") chars[0].slot = "left";
    if (chars.length === 2 && chars[1].slot === "center") chars[1].slot = "right";
    // Keep the director's chosen framing; never randomly re-centre actors.
    const speakerId = s.speaker.toLowerCase() === "narrator" ? "narrator" : resolveId(s.speaker) || "narrator";
    // Off-screen narration is never lip-synced onto an actor.
    for (const c of chars) c.speaking = speakerId !== "narrator" && c.id === speakerId;
    const clampIdx = (n: number) => Math.max(0, Math.min(words.length - 1, Math.round(n)));
    scenes.push({
      bg: s.bg, shot: s.shot ?? (chars.length === 0 ? "insert" : chars.length === 2 ? "two_shot" : "medium"), visual: s.visual, tint: s.tint, camera: s.camera, transition: s.transition,
      speaker: speakerId,
      tag: s.tag.replace(/[\[\]]/g, "").trim().slice(0, 24),
      words,
      characters: (s.shot === "insert" ? [] : chars).map((c) => ({ id: c.id, slot: c.slot, emotion: c.emotion, action: c.action, speaking: c.speaking, nextAction: c.next_action, actionWord: c.action_word === undefined ? undefined : clampIdx(c.action_word), nextEmotion: c.next_emotion, heldProp: c.held_prop })),
      props: s.props.slice(0, 2).map((p) => ({ icon: p.icon, wordIndex: clampIdx(p.word_index), slot: p.slot })),
      sfx: s.sfx.slice(0, 2).map((x) => ({ name: x.name, wordIndex: clampIdx(x.word_index) })),
    });
  }

  const { minScenes, maxScenes, wordsPerSecond, hardMinSeconds, hardMaxSeconds } = cfg.story;
  if (scenes.length < minScenes) throw new Error(`Only ${scenes.length} usable scenes; need ${minScenes}–${maxScenes}. Add more, shorter scenes.`);
  if (scenes.length > maxScenes) throw new Error(`${scenes.length} scenes; maximum is ${maxScenes}. Merge scenes.`);

  const allWords = scenes.flatMap((s) => s.words);
  const devaCount = allWords.filter((w) => DEVANAGARI.test(w.hi)).length;
  if (devaCount / allWords.length < 0.7) throw new Error('The "hi" fields must be written in Devanagari script (e.g. "कहानी"), not Roman letters.');
  const romDeva = allWords.filter((w) => DEVANAGARI.test(w.rom)).length;
  if (romDeva > 0) throw new Error('The "rom" fields must be Roman-script Hinglish only (e.g. "kahani"), no Devanagari characters.');

  const estSeconds = allWords.length / wordsPerSecond;
  if (estSeconds < hardMinSeconds * 0.9)
    throw new Error(`Story has ${allWords.length} words ≈ ${Math.round(estSeconds)}s of narration — too short. Target ${cfg.story.minSeconds}-${cfg.story.maxSeconds}s (about ${Math.round(cfg.story.minSeconds * wordsPerSecond)}–${Math.round(cfg.story.maxSeconds * wordsPerSecond)} words).`);
  if (estSeconds > hardMaxSeconds * 1.05)
    throw new Error(`Story has ${allWords.length} words ≈ ${Math.round(estSeconds)}s of narration — too long. Target ${cfg.story.minSeconds}-${cfg.story.maxSeconds}s (about ${Math.round(cfg.story.minSeconds * wordsPerSecond)}–${Math.round(cfg.story.maxSeconds * wordsPerSecond)} words).`);

  if (!r.title) throw new Error("title is missing");
  const topicKey = slugify(r.topic_key || r.title) || `story-${Date.now()}`;

  const tags: string[] = [];
  for (const t of r.hashtags) {
    const clean = "#" + t.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
    if (clean.length > 2 && !tags.some((x) => x.toLowerCase() === clean.toLowerCase())) tags.push(clean);
  }
  for (const must of ["#Shorts", "#Hindi", "#Reels"]) if (!tags.some((x) => x.toLowerCase() === must.toLowerCase())) tags.push(must);

  const title = r.title.slice(0, 80);
  let ytTitle = (r.youtube_title || title).replace(/#\w+/g, "").replace(/\s+/g, " ").trim();
  if (ytTitle.length > 84) ytTitle = ytTitle.slice(0, 83).trimEnd() + "…";
  ytTitle += " #Shorts";

  return {
    title,
    topicKey,
    topicSummary: r.topic_summary || r.title,
    category: r.category,
    hookText: r.hook_text.replace(TAG, "").slice(0, 26).toUpperCase(),
    hookSmall: r.hook_small.replace(TAG, "").slice(0, 30).toUpperCase(),
    badgeText: r.badge_text.replace(TAG, "").slice(0, 24).toUpperCase(),
    ctaText: r.cta_text.slice(0, 28),
    musicMood: r.music_mood,
    characters,
    scenes,
    youtubeTitle: ytTitle,
    description: r.description.slice(0, 900),
    hashtags: tags.slice(0, 14),
    factNote: r.fact_note,
  };
}

/** Reject boring or invalid storyboards before any paid TTS call. */
export function validateVisualStory(story: Story): void {
  const s = story.scenes;
  const fail = (msg: string) => { throw new Error("Storyboard quality: " + msg); };
  // A coherent story may take place in one shop, office or cinema.
  // Require visual variety through framing, movement and object inserts instead
  // of forcing unrelated locations. The checks below still apply.
  if (new Set(s.map(x => x.shot)).size < 4) fail("use at least four shot types");
  if (!s.some(x => x.shot === "insert" && !x.characters.length && x.props.length && x.speaker === "narrator")) fail("include a narrated object-only insert with a prop");
  if (new Set(s.flatMap(x => x.characters.flatMap(c => [c.action, c.nextAction])).filter(a => a && a !== "idle")).size < 5) fail("use five distinct non-idle actions");
  const acted = s.filter(x => x.characters.length);
  if (acted.filter(x => x.characters.some(c => c.nextAction && c.nextAction !== c.action && c.actionWord !== undefined)).length < Math.ceil(acted.length / 2)) fail("give half the character scenes a timed second action");
  if (s.filter(x => x.speaker === "narrator").length < Math.ceil(s.length / 2)) fail("use off-screen narration for at least half of the scenes");
  if (s.some(x => !x.visual || (x.speaker !== "narrator" && !x.characters.some(c => c.id === x.speaker)))) fail("every scene needs a visual beat and any named speaker must be visible");
  for (let i = 2; i < s.length; i++) for (const k of ["shot", "camera"] as const) {
    if (s[i][k] === s[i-1][k] && s[i][k] === s[i-2][k]) fail(`three consecutive scenes repeat ${k}`);
  }
  const hook = s[0].words.map(w => w.rom).join(" ").toLowerCase();
  if (/^(kya aap jaan|dosto|aaj hum|kya tum jaan)/.test(hook)) fail("replace generic opening with an action hook");
}
