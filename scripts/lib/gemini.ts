import {
  ACCESSORIES, ACTIONS, BACKGROUNDS, CAMERAS, EMOTIONS, HAIR_STYLES, MUSIC_MOODS, OUTFITS, PROPS,
  SFX, SLOTS, TINTS, TRANSITIONS, VOICE_KINDS,
} from "../../src/types";
import type { Story } from "../../src/types";
import { env } from "./config";
import type { Config } from "./config";
import { HttpError, fetchJson, retry } from "./retry";
import { errMsg, log } from "./logger";
import { normalizeStory } from "./schema";
import { findDuplicate } from "./history";
import type { History } from "./history";
import type { Signal } from "./trends";
import { SEEDS } from "./seeds";

const API = "https://generativelanguage.googleapis.com/v1beta";
let workingModel: string | undefined;

function headers() {
  return { "Content-Type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") };
}

async function generateOnce(model: string, system: string, user: string, temperature: number): Promise<string> {
  const data = await fetchJson<any>(`${API}/models/${model}:generateContent`, {
    method: "POST",
    headers: headers(),
    timeoutMs: 120000,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature, responseMimeType: "application/json", maxOutputTokens: 16384, responseSchema: { type: "OBJECT", required: ["title", "characters", "scenes"], properties: { title: {type:"STRING"}, characters: {type:"ARRAY", items:{type:"OBJECT", properties:{id:{type:"STRING"},name:{type:"STRING"},skin:{type:"STRING"},hair:{type:"STRING"},hair_style:{type:"STRING"},shirt:{type:"STRING"},pants:{type:"STRING"},outfit:{type:"STRING"},accessory:{type:"STRING"},voice:{type:"STRING"}}}}, scenes:{type:"ARRAY", minItems:8,maxItems:12,items:{type:"OBJECT",required:["words"],properties:{words:{type:"ARRAY",items:{type:"OBJECT",required:["hi","rom"],properties:{hi:{type:"STRING"},rom:{type:"STRING"}}}},bg:{type:"STRING"},tint:{type:"STRING"},camera:{type:"STRING"},transition:{type:"STRING"},speaker:{type:"STRING"},tag:{type:"STRING"},characters:{type:"ARRAY",items:{type:"OBJECT",properties:{id:{type:"STRING"},slot:{type:"STRING"},emotion:{type:"STRING"},action:{type:"STRING"},speaking:{type:"BOOLEAN"}}}},props:{type:"ARRAY",items:{type:"OBJECT",properties:{icon:{type:"STRING"},word_index:{type:"INTEGER"},slot:{type:"STRING"}}}},sfx:{type:"ARRAY",items:{type:"OBJECT",properties:{name:{type:"STRING"},word_index:{type:"INTEGER"}}}}}}}, ...Object.fromEntries(["youtube_title","hook_text","hook_small","badge_text","description","topic_key","topic_summary","category","fact_note","cta_text","music_mood"].map(k=>[k,{type:"STRING"}])), hashtags:{type:"ARRAY",items:{type:"STRING"}} } } },
    }),
  });
  if (data.promptFeedback?.blockReason) throw new Error(`Gemini blocked the prompt: ${data.promptFeedback.blockReason}`);
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
  if (!text.trim()) throw new Error(`Gemini returned no text (finishReason=${cand?.finishReason ?? "unknown"})`);
  return text;
}

async function discoverModels(): Promise<string[]> {
  try {
    const data = await fetchJson<any>(`${API}/models?pageSize=200`, { headers: headers(), timeoutMs: 20000 });
    return (data.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .filter((n: string) => /flash/.test(n) && !/(image|tts|live|audio|embedding|robotics|computer|thinking-exp|exp)/.test(n))
      .sort()
      .reverse()
      .slice(0, 4);
  } catch {
    return [];
  }
}

/** Calls Gemini with automatic model fallback (free-tier model names change over time). */
export async function geminiJson(cfg: Config, system: string, user: string): Promise<unknown> {
  const order = [...(workingModel ? [workingModel] : []), ...cfg.gemini.models.filter((m) => m !== workingModel)];
  const tried = new Set<string>();
  let lastErr: unknown;

  const attemptModels = async (models: string[]): Promise<string | null> => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);
      try {
        const text = await retry((n) => generateOnce(model, system, user, Math.max(0.5, cfg.gemini.temperature - (n - 1) * 0.15)), {
          label: `gemini:${model}`,
          attempts: 4,
          baseMs: 5000,
          shouldRetry: (e) => e instanceof HttpError && (e.status === 429 || e.status >= 500),
        });
        if (workingModel !== model) log.info(`Gemini model in use: ${model}`);
        parseJsonLoose(text);
        workingModel = model;
        return text;
      } catch (e) {
        lastErr = e;
        log.warn(`Gemini model ${model} failed: ${errMsg(e).slice(0, 220)}`);
      }
    }
    return null;
  };

  let text = await attemptModels(order);
  if (text === null) {
    const found = await discoverModels();
    if (found.length) log.info(`Trying auto-discovered Gemini models: ${found.join(", ")}`);
    text = await attemptModels(found);
  }
  if (text === null) throw new Error(`All Gemini models failed. Last error: ${errMsg(lastErr)}`);
  return parseJsonLoose(text);
}

export function parseJsonLoose(text: string): unknown {
  let t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, "$1"));
    throw new Error("Gemini did not return valid JSON");
  }
}

export async function embed(cfg: Config, text: string): Promise<number[] | undefined> {
  try {
    const data = await fetchJson<any>(`${API}/models/${cfg.gemini.embeddingModel}:embedContent`, {
      method: "POST",
      headers: headers(),
      timeoutMs: 30000,
      body: JSON.stringify({
        content: { parts: [{ text: text.slice(0, 2000) }] },
        taskType: "SEMANTIC_SIMILARITY",
        outputDimensionality: 256,
      }),
    });
    const v: number[] | undefined = data.embedding?.values;
    if (!v?.length) return undefined;
    const norm = Math.sqrt(v.reduce((n, x) => n + x * x, 0)) || 1;
    return v.map((x) => Math.round((x / norm) * 1e4) / 1e4);
  } catch (e) {
    log.warn(`Embedding unavailable (${errMsg(e).slice(0, 120)}) — using word-overlap duplicate check only`);
    return undefined;
  }
}

// ------------------------------------------------------------------ prompt

function weightedPick(weights: Record<string, number>, exclude: string[]): string {
  const entries = Object.entries(weights).filter(([k]) => !exclude.includes(k));
  const pool = entries.length ? entries : Object.entries(weights);
  const total = pool.reduce((n, [, w]) => n + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of pool) { r -= w; if (r <= 0) return k; }
  return pool[0][0];
}

const CATEGORY_BRIEF: Record<string, string> = {
  body_science: 'an "X kyun hota hai?" explainer about the human body or senses (hiccups, goosebumps, yawning, sneezing, funny bone, eye twitching…)',
  daily_science: 'an "X kyun hota hai?" explainer about an everyday object or phenomenon (why ice cream hurts teeth, why phone gets hot, why rain smells…)',
  myth_or_fact: 'a popular everyday belief tested as "Sach ya Myth?" with a clear, well-established verdict',
  psychology: 'a well-known psychology effect explained as an everyday "kyun?" question',
  comedy: "funny situational comedy with a character-driven punchline and an absurd but relatable escalation",
  business_secrets: "a surprising but TRUE and widely documented business / pricing / marketing trick explained through a small story (no accusations against named companies)",
  science: "a well-established science fact or 'why does this happen' explained with humour and a vivid comparison",
  mystery: "a short family-friendly mystery with rising suspense and a clever, unexpected (non-violent) reveal",
  daily_life: "an extremely relatable everyday-life moment (family, college, office, travel) exaggerated for comedy with a warm twist",
};

export interface StoryRequest {
  cfg: Config;
  history: History;
  signals: Signal[];
  feedback?: string;
}

function buildPrompts(req: StoryRequest, category: string) {
  const { cfg, history, signals } = req;
  const { minSeconds, maxSeconds, wordsPerSecond, minScenes, maxScenes } = cfg.story;
  const minW = Math.round(minSeconds * wordsPerSecond), maxW = Math.round(maxSeconds * wordsPerSecond);
  const recentTitles = history.entries.slice(-60).map((e) => e.title);

  const shuffled = [...signals].sort(() => Math.random() - 0.5).slice(0, cfg.trends.maxSignals);
  const seeds = SEEDS.filter((s) => s.category === category).sort(() => Math.random() - 0.5).slice(0, 4);

  const system = `You are the head writer of a viral Hindi cartoon-story channel for YouTube Shorts and Instagram Reels.
You write ORIGINAL, family-friendly short science explainers ("... kyun hota hai?") that sound like a friendly Indian storyteller — natural spoken Hindi with common English words mixed in, the way people really talk.
You always reply with ONE valid JSON object and nothing else (no markdown, no commentary).`;

  const dialogue = cfg.tts.mode === "dialogue";

  const user = `Write ONE new story for category: "${category}" — ${CATEGORY_BRIEF[category] ?? category}.

INSPIRATION (use at most one as a loose theme; do NOT report news, do NOT mention real people, parties, religions, tragedies or brands; if a signal is unsuitable, ignore it):
Trending signals: ${shuffled.length ? shuffled.map((s) => `"${s.title}"`).join(" | ") : "(none available today)"}
Evergreen ideas: ${seeds.map((s) => `"${s.idea}"`).join(" | ")}

ALREADY MADE — never repeat or closely resemble these: ${recentTitles.length ? recentTitles.map((t) => `"${t}"`).join(" | ") : "(nothing yet)"}
${req.feedback ? `\nIMPORTANT FIX FROM LAST ATTEMPT: ${req.feedback}\n` : ""}
STORY RULES (format: short cartoon science explainer, like "Hichki kyun aati hai?")
- Total narration: ${minW}–${maxW} Hindi words (≈ ${minSeconds}–${maxSeconds} seconds when spoken). Aim for 125 word pairs total. Count carefully before returning.
- ${minScenes}–${maxScenes} scenes, aim for exactly 10 scenes, each 11–15 words except the hook. Every scene is one visual moment with ONE main character (id "A") reacting to what is explained; a second character only if it helps.
- Scene 1 is the HOOK: the "kyun?" question in at most 9 words, curious and punchy.
- Then: a one-line simple answer → the real mechanism in plain words with a vivid everyday comparison (use big prop icons that match the spoken words) → a surprising "did you know" fact → a fun, memorable last line (a small joke or myth-buster).
- The explanation MUST be scientifically correct and well established; keep it simple, never invent statistics, studies or names. If a point is still debated, say so briefly or choose another topic.
- No medical advice or diagnosis; for health-related topics end with a harmless "lekin zyada ho to doctor se milo" style line at most.
- No "like/subscribe" in the narration. Do not mention AI.
- Strictly avoid: politics, religion, caste, real people, brands, sexual content, violence/gore, self-harm, drugs, disasters. Suitable for all ages.
- Write numbers as words (e.g. "पचास" / "pachaas"). Do not use the ₹ symbol, emojis, or digits.

LANGUAGE — every scene has "words": an array of {"hi","rom"} pairs, ONE PAIR PER SPOKEN WORD, in order:
- "hi": the word in Devanagari (this is sent to the voice actor). English loan-words are written in Devanagari too (ऑफिस, फोन).
- "rom": the SAME word in simple Roman Hindi / Hinglish (this becomes the on-screen subtitle). Keep punctuation attached to the word, e.g. "bola,".
- The pair counts must match exactly: never merge or skip words. No audio tags inside words.
- Optional per-scene "tag": one ElevenLabs v3 emotion tag WITHOUT brackets, chosen from: excited, whispers, laughs, sighs, curious, mischievously, surprised, sarcastic, serious. Use a tag on at most 5 scenes where it truly fits.

CHARACTERS: 1–3 cartoon characters, ids "A","B","C". Give each a Hindi-speaking personality through looks and name. Skin tones should be realistic Indian tones. Colours are hex like "#aabbcc".
${dialogue ? `VOICES: scenes where a character speaks must set "speaker" to that character id; narration scenes use "narrator". Each character has a "voice": one of ${VOICE_KINDS.join("|")}.` : `"speaker" = the character who is talking in the scene, or "narrator". (All lines are voiced by one storyteller.)`}

VISUAL DIRECTION (use variety — never repeat the same background or camera more than twice in a row):
- bg: ${BACKGROUNDS.join("|")}  (prefer the colourful grad_* backgrounds for body/science topics; use realistic ones only when the place matters)
- tint: ${TINTS.join("|")}
- camera: ${CAMERAS.join("|")}   transition (into the scene): ${TRANSITIONS.join("|")}
- characters in scene (max 2): {"id","slot":${SLOTS.join("|")},"emotion":${EMOTIONS.join("|")},"action":${ACTIONS.join("|")},"speaking":true|false}. If two characters, use slots left and right.
- props (max 2 per scene, object popups that illustrate a spoken word): {"icon":${PROPS.join("|")},"word_index":<0-based index of the word in that scene>,"slot":left|center|right}
- sfx (max 2): {"name":${SFX.join("|")},"word_index":n}
- music_mood: ${MUSIC_MOODS.join("|")} — pick what fits the story.
- Characters can use accessories: ${ACCESSORIES.join("|")}; hair_style: ${HAIR_STYLES.join("|")}; outfit: ${OUTFITS.join("|")}.

METADATA
- "title": catchy Hinglish title (≤ 60 chars). "youtube_title": click-worthy, ≤ 80 chars, no hashtags.
- On-screen title, two lines, ROMAN letters, always visible: "hook_small" ≤ 22 chars (e.g. "ICE CREAM SE") and "hook_text" ≤ 20 chars (e.g. "GALA KHARAB?"). Together they must read as the question.
- "badge_text": ≤ 20 chars label in a pill at the bottom, e.g. "SACH YA MYTH?", "FUNNY BONE KA SACH", "SLEEP PARALYSIS".
- "description": 2–3 short Hinglish lines teasing the story (no spoilers of the twist), no hashtags.
- "hashtags": 8–10 relevant hashtags (Roman letters, no spaces), mixing broad (#Shorts #Hindi #Reels) and topic-specific ones.
- "topic_key": short kebab-case id of the core idea (e.g. "decoy-pricing-chai-stall"). "topic_summary": one English sentence describing the core idea.
- "fact_note": one English line naming the real fact the story relies on, or "fictional story, no factual claims".
- "cta_text": ≤ 22 chars Roman, e.g. "Follow karo!".

OUTPUT JSON SHAPE (example with one scene; produce ${minScenes}–${maxScenes}):
{"title":"…","youtube_title":"…","hook_text":"…","description":"…","hashtags":["#Shorts"],"topic_key":"…","topic_summary":"…","category":"${category}","fact_note":"…","cta_text":"Follow karo!","music_mood":"funny",
"characters":[{"id":"A","name":"Pinky","skin":"#d99a6c","hair":"#1d1410","hair_style":"long","shirt":"#ff7aa8","pants":"#3f4a8a","outfit":"kurta","accessory":"bindi","voice":"female"}],
"scenes":[{"bg":"kitchen","tint":"warm","camera":"zoom_in","transition":"flash","speaker":"narrator","tag":"excited",
"words":[{"hi":"क्या","rom":"Kya"},{"hi":"आप","rom":"aap"},{"hi":"जानते","rom":"jaante"},{"hi":"हैं","rom":"hain?"}],
"characters":[{"id":"A","slot":"center","emotion":"shocked","action":"point","speaking":true}],
"props":[{"icon":"question","word_index":0,"slot":"center"}],"sfx":[{"name":"sting","word_index":0}]}]}`;

  return { system, user };
}

export interface StoryResult {
  story: Story;
  embedding?: number[];
}

export async function generateStory(req: StoryRequest): Promise<StoryResult> {
  const { cfg, history } = req;
  const recentCats = history.entries.slice(-3).map((e) => e.category);
  const category = weightedPick(cfg.story.categories, recentCats);
  log.info(`Story category: ${category} (avoiding recent: ${recentCats.join(", ") || "none"})`);

  let feedback = req.feedback;
  const failures: string[] = [];
  let lastError = "";
  for (let attempt = 1; attempt <= cfg.gemini.maxAttempts; attempt++) {
    const { system, user } = buildPrompts({ ...req, feedback }, category);
    try {
      const raw = await geminiJson(cfg, system, user);
      const story = normalizeStory(raw, cfg);
      const words = story.scenes.reduce((n, s) => n + s.words.length, 0);
      log.info(`Story draft "${story.title}" — ${story.scenes.length} scenes, ${words} words`);

      const embedding = await embed(cfg, `${story.title}. ${story.topicSummary}`);
      const dup = findDuplicate({ topicKey: story.topicKey, title: story.title, summary: story.topicSummary }, history, cfg, embedding);
      if (dup) {
        log.warn(`Rejected as duplicate: ${dup}`);
        feedback = `Your last story "${story.title}" was rejected: ${dup}. Choose a completely different core idea.`;
        lastError = `duplicate (${dup})`;
        continue;
      }
      return { story, embedding };
    } catch (e) {
      lastError = errMsg(e);
      log.warn(`Story attempt ${attempt}/${cfg.gemini.maxAttempts} rejected: ${lastError}`);
      failures.push(lastError);
      feedback = `${failures.slice(-4).join("; ")} — fix ALL issues and return the full JSON again.`;
      if (workingModel) { cfg.gemini.models = [...cfg.gemini.models.filter(m => m !== workingModel), workingModel]; workingModel = undefined; }
      if (e instanceof Error && /All Gemini models failed/.test(e.message)) throw e;
    }
  }
  throw new Error(`Could not get a valid, non-duplicate story from Gemini after ${cfg.gemini.maxAttempts} attempts. Last problem: ${lastError}`);
}
