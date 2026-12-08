import {
  ACCESSORIES, ACTIONS, BACKGROUNDS, CAMERAS, EMOTIONS, HAIR_STYLES, MUSIC_MOODS, OUTFITS, PROPS,
  SFX, SLOTS, SHOTS, TINTS, TRANSITIONS, VOICE_KINDS,
} from "../../src/types";
import type { Story } from "../../src/types";
import { env } from "./config";
import type { Config } from "./config";
import { HttpError, fetchJson, retry } from "./retry";
import { errMsg, log } from "./logger";
import { normalizeStory, validateVisualStory } from "./schema";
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
      generationConfig: {
        temperature,
        responseMimeType: "application/json",
        maxOutputTokens: 16384,
      },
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
  const order = [...new Set([...(workingModel ? [workingModel] : []), "gemini-3.1-flash-lite", "gemini-3.5-flash-lite", ...cfg.gemini.models])].filter(m => m !== "gemini-2.5-flash");
  const tried = new Set<string>();
  let lastErr: unknown;

  const attemptModels = async (models: string[]): Promise<string | null> => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);
      try {
        const text = await retry((n) => generateOnce(model, system, user, Math.max(0.5, cfg.gemini.temperature - (n - 1) * 0.15)), {
          label: `gemini:${model}`,
          attempts: 2,
          baseMs: 2000,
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
  problem_solving: "a surprising real-world problem, inconvenience or engineering-style issue solved by a simple, clever, family-friendly idea; present it as a mini-story with a satisfying reveal",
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
You are also a storyboard director. Write ORIGINAL, family-friendly visual mini-movies, not lectures. Natural Hindi with common English words, dramatic timing, authentic Indian humour and dialogue. The story must still work if watched muted.
You always reply with ONE valid JSON object and nothing else (no markdown, no commentary).`;

  const dialogue = cfg.tts.mode === "dialogue";

  const user = `Write ONE new story for category: "${category}" — ${CATEGORY_BRIEF[category] ?? category}.

INSPIRATION (choose an evergreen business, psychology or problem-solving theme below; trends are optional context only; do NOT report news, do NOT mention real people, parties, religions, tragedies or brands; if a signal is unsuitable, ignore it):
Trending signals: ${shuffled.length ? shuffled.map((s) => `"${s.title}"`).join(" | ") : "(none available today)"}
Evergreen ideas: ${seeds.map((s) => `"${s.idea}"`).join(" | ")}

ALREADY MADE — never repeat or closely resemble these: ${recentTitles.length ? recentTitles.map((t) => `"${t}"`).join(" | ") : "(nothing yet)"}
${req.feedback ? `\nIMPORTANT FIX FROM LAST ATTEMPT: ${req.feedback}\n` : ""}
STORY RULES (a mini-movie with a strong narrative, even for science facts)
- Total narration: ${minW}–${maxW} Hindi words (≈ ${minSeconds}–${maxSeconds} seconds when spoken). Aim for 125 spoken words total. Count carefully before returning.
- ${minScenes}–${maxScenes} scenes, return exactly 10 scenes, each 11–15 words except the hook. Every scene advances the plot through a visible action, discovery, consequence or object demonstration. Maintain consistent character identity and cause-and-effect. Use two characters where natural, and at least one object-only insert with no characters.
- Scene 1 opens IN THE ACTION with an intriguing consequence, strange discovery or funny conflict, at most 9 words. Never start with generic "Kya aap jaante hain", "Dosto", or "Aaj hum".
- Structure: hook → concrete character goal → obstacle → attempt → unexpected complication → discovery or reversal → satisfying payoff/callback. Delay the answer until the last third. For factual stories show a real mechanism with a relevant object or analogy; for fiction use a fair twist. No filler or fake suspense. Write the opening and payoff to connect.
- The explanation MUST be scientifically correct and well established; keep it simple, never invent statistics, studies or names. If a point is still debated, say so briefly or choose another topic.
- No medical advice or diagnosis; for health-related topics end with a harmless "lekin zyada ho to doctor se milo" style line at most.
- No "like/subscribe" in the narration. Do not mention AI.
- Strictly avoid: politics, religion, caste, real people, brands, sexual content, violence/gore, self-harm, drugs, disasters. Suitable for all ages.
- Write numbers as words (e.g. "पचास" / "pachaas"). Do not use the ₹ symbol, emojis, or digits.

LANGUAGE — every scene must contain two short strings, "hi_text" (spoken Hindi in Devanagari) and "rom_text" (the same line in Roman Hindi). Do NOT return word arrays. Separate every spoken word with spaces; keep both strings the same word count. Write complete lines, not individual JSON objects. The engine converts these lines into timed words. No audio tags inside the lines.
- Optional per-scene "tag": one ElevenLabs v3 emotion tag WITHOUT brackets, chosen from: excited, whispers, laughs, sighs, curious, mischievously, surprised, sarcastic, serious. Use a tag on at most 5 scenes where it truly fits.

CHARACTERS: 1–3 cartoon characters, ids "A","B","C". Give each a Hindi-speaking personality through looks and name. Skin tones should be realistic Indian tones. Colours are hex like "#aabbcc".
${dialogue ? `VOICES: scenes where a character speaks must set "speaker" to that character id; narration scenes use "narrator". Each character has a "voice": one of ${VOICE_KINDS.join("|")}.` : `"speaker" = character id ONLY for direct quoted speech, or "narrator" for off-camera storytelling. All lines are voiced by one storyteller. Most scenes should be narrator action beats.`}

VISUAL DIRECTION (direct actual action, not a presenter talking):
- Use relevant backgrounds (even one location if the story calls for it), at least 4 shot types, at least 5 distinct non-idle actions across the story, and at least one insert with an empty characters array and a relevant prop. No more than 2 consecutive scenes with the same shot or camera. Do not fake variety with unrelated backgrounds; use them for setup, demonstration, flashback or consequence.
- shot: ${SHOTS.join("|")} (wide = full body/location, medium = interaction, close = reaction, insert = object only, action = movement, two_shot = two characters).
- visual: short English storyboard direction describing the concrete visible beat. It is planning metadata, not rendered text.
- In at least half the character scenes add next_action (different from action), action_word (0-based spoken word index for the change), next_emotion, ; include held_prop only when a character handles an object. Keep these physically meaningful. A held_prop must be one of the supported prop names.
- Narrator is off-camera: no character lip movement. Only the actual named speaker may move their mouth. Use narrator for action beats. Avoid static standing or endless pointing.
- bg: ${BACKGROUNDS.join("|")}  (prefer concrete locations and only use grad_* for purposeful explanatory cutaways)
- tint: ${TINTS.join("|")}
- camera: ${CAMERAS.join("|")}   transition (into the scene): ${TRANSITIONS.join("|")}
- characters in scene (max 2): {"id","slot":${SLOTS.join("|")},"emotion":${EMOTIONS.join("|")},"action":${ACTIONS.join("|")},"speaking":true|false}. If two characters, use slots left and right.
- props (max 2 per scene, object popups that illustrate a spoken word): {"icon":${PROPS.join("|")},"word_index":<0-based index of the word in that scene>,"slot":left|center|right}
- sfx (max 2): {"name":${SFX.join("|")},"word_index":n}
- music_mood: ${MUSIC_MOODS.join("|")} — pick what fits the story.
- Characters can use accessories: ${ACCESSORIES.join("|")}; hair_style: ${HAIR_STYLES.join("|")}; outfit: ${OUTFITS.join("|")}.

METADATA
- "title": catchy Hinglish title (≤ 60 chars). "youtube_title": click-worthy, ≤ 80 chars, no hashtags.
- On-screen title, two lines, ROMAN letters, visible for the first few seconds: "hook_small" ≤ 22 chars (e.g. "ICE CREAM SE") and "hook_text" ≤ 20 chars (e.g. "GALA KHARAB?"). Together they must create curiosity, not spoil the payoff.
- "badge_text": ≤ 20 chars label in a pill at the bottom, e.g. "SACH YA MYTH?", "FUNNY BONE KA SACH", "SLEEP PARALYSIS".
- "description": 2–3 short Hinglish lines teasing the story (no spoilers of the twist), no hashtags.
- "hashtags": 8–10 relevant hashtags (Roman letters, no spaces), mixing broad (#Shorts #Hindi #Reels) and topic-specific ones.
- "topic_key": short kebab-case id of the core idea (e.g. "decoy-pricing-chai-stall"). "topic_summary": one English sentence describing the core idea.
- "fact_note": one English line naming the real fact the story relies on, or "fictional story, no factual claims".
- "cta_text": ≤ 22 chars Roman, e.g. "Follow karo!".

OUTPUT JSON SHAPE (example with one scene; produce ${minScenes}–${maxScenes}):
{"title":"…","youtube_title":"…","hook_text":"…","description":"…","hashtags":["#Shorts"],"topic_key":"…","topic_summary":"…","category":"${category}","fact_note":"…","cta_text":"Follow karo!","music_mood":"funny",
"characters":[{"id":"A","name":"Pinky","skin":"#d99a6c","hair":"#1d1410","hair_style":"long","shirt":"#ff7aa8","pants":"#3f4a8a","outfit":"kurta","accessory":"bindi","voice":"female"}],
"scenes":[{"shot":"action","visual":"Pinky rushes to the counter and inspects a cup","bg":"kitchen","tint":"warm","camera":"zoom_in","transition":"flash","speaker":"narrator","tag":"excited",
"hi_text":"पिंकी अचानक दुकान की ओर भागी।","rom_text":"Pinky achanak dukaan ki or bhaagi.",
"characters":[{"id":"A","slot":"center","emotion":"shocked","action":"run","next_action":"inspect","action_word":2,"next_emotion":"thinking","held_prop":"cup","speaking":false}],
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
  for (let attempt = 1; attempt <= Math.min(3, cfg.gemini.maxAttempts); attempt++) {
    const { system, user } = buildPrompts({ ...req, feedback }, category);
    try {
      const raw = await geminiJson(cfg, system, user);
      const story = normalizeStory(expandSceneText(raw), cfg);
      validateVisualStory(story);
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
      log.warn(`Story attempt ${attempt}/${Math.min(3, cfg.gemini.maxAttempts)} rejected: ${lastError}`);
      failures.push(lastError);
      feedback = `${failures.slice(-4).join("; ")} — fix ALL issues and return the full JSON again.`;
      // Keep the model that actually responded; a storyboard rejection is not an API failure.
      if (e instanceof Error && /All Gemini models failed/.test(e.message)) break;
    }
  }
  log.warn(`AI draft unavailable or rejected; trying curated business story. Last problem: ${lastError}`);
  for (const candidate of [...CURATED].sort((a,b) => Number(b.category === category)-Number(a.category === category))) {
    try {
      const story = normalizeStory(curatedRaw(candidate), cfg);
      validateVisualStory(story);
      const dup = findDuplicate({topicKey:story.topicKey,title:story.title,summary:story.topicSummary}, history, cfg);
      if (dup) { log.info(`Skipping curated story: ${dup}`); continue; }
      log.info(`Curated fallback: ${story.title} — ${story.scenes.length} scenes`);
      return {story};
    } catch (e) { log.warn(`Curated story rejected: ${errMsg(e)}`); }
  }
  throw new Error(`No valid unused curated story remains. Gemini: ${lastError}`);
}


// Subtitles are disabled. Roman tokens are used only for internal timing.
// If the model's Roman text is incomplete, preserve every Hindi spoken word.
export function expandSceneText(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, any>;
  if (!Array.isArray(obj.scenes)) return raw;
  return {...obj, scenes: obj.scenes.map((sc: any) => {
    if (!sc || typeof sc !== "object") return sc;
    if (typeof sc.hi_text !== "string") return sc;
    const hi = sc.hi_text.trim().split(/\s+/).filter(Boolean);
    const rom = typeof sc.rom_text === "string" ? sc.rom_text.trim().split(/\s+/).filter(Boolean) : [];
    const aligned = rom.length === hi.length && rom.every((w: string) => !/[\u0900-\u097f]/.test(w));
    return {...sc, words: hi.map((w: string, i: number) => ({hi:w,rom:aligned?rom[i]:`word${i+1}${/[।.!?]$/.test(w)?".":""}`}))};
  })};
}

type CuratedBeat = [string, string, string, string, string, string, string];
type Curated = {title:string; key:string; category:string; summary:string; hook:string; note:string; beats:CuratedBeat[]};
// Each beat: spoken Hindi, matching Roman Hindi, location, shot, action, next action, relevant prop.
const CURATED: Curated[] = [
{"title":"Lift Ka Anokha Ilaaj","key":"curated-lift-mirror-waiting","category":"problem_solving","summary":"Fictional office story showing how perceived waiting time can be changed with mirrors.","hook":"LIFT KA RAAZ","note":"Illustrative fictional story about perceived waiting time; outcomes are not guaranteed.","beats":[["लिफ्ट बदले बिना लोगों की शिकायतें कैसे रुकीं?","Lift badle bina logon ki shikayatein kaise ruki?","office","close","facepalm","think","clock"],["एक ऑफिस में रोज कर्मचारी लिफ्ट के सामने खड़े होकर परेशान होते थे।","Ek office mein roz karmchari lift ke saamne khade hokar pareshan hote the.","office","wide","walk","listen","door"],["हर कोई घड़ी देखता और सोचता कि आज फिर देर हो जाएगी।","Har koi ghadi dekhta aur sochta ki aaj phir der ho jaayegi.","office","insert","","","clock"],["मैनेजर ने इंजीनियर बुलाया, जिसने नई मशीन लगाने का महंगा सुझाव दिया।","Manager ne engineer bulaya, jisne nayi machine lagane ka mehnga sujhav diya.","office","two_shot","listen","shrug","money"],["लेकिन एक कर्मचारी चुपचाप लोगों को इंतजार करते हुए ध्यान से देख रहा था।","Lekin ek karmchari chupchaap logon ko intezaar karte hue dhyaan se dekh raha tha.","office","medium","inspect","think","magnifier"],["उसे समझ आया कि खाली खड़े रहना लोगों को ज्यादा परेशान करता है।","Use samajh aaya ki khaali khade rehna logon ko zyada pareshan karta hai.","office","close","think","point","bulb"],["उसने सुझाव दिया कि लिफ्ट के पास बड़े आईने लगाकर देखो।","Usne sujhav diya ki lift ke paas bade aaine lagakar dekho.","office","action","reach","hold","door"],["अब लोग अपना चेहरा देखते, बाल ठीक करते और इंतजार भूल जाते।","Ab log apna chehra dekhte, baal theek karte aur intezaar bhool jaate.","office","two_shot","inspect","celebrate","clock"],["लिफ्ट की रफ्तार वही थी, लेकिन इंतजार का अनुभव बदल गया।","Lift ki raftaar wahi thi, lekin intezaar ka anubhav badal gaya.","office","insert","","","clock"],["कभी समस्या मशीन में नहीं, बल्कि ग्राहक के अनुभव में होती है।","Kabhi samasya machine mein nahin, balki grahak ke anubhav mein hoti hai.","office","close","think","wave","bulb"]]},
{"title":"Muft Khane Ka Business","key":"curated-sponsored-free-food","category":"business_secrets","summary":"Illustrative free food funded by sponsor advertising on meal boxes.","hook":"MUFT KHANA?","note":"Hypothetical business model; profitability requires sponsor revenue exceeding total cost.","beats":[["खाना मुफ्त था, फिर भी दुकान कैसे चलती?","Khana muft tha, phir bhi dukaan kaise chalti?","market","close","shrug","think","question"],["एक युवक ने बाजार में छोटी दुकान खोली और मुफ्त खाना बांटने लगा।","Ek yuvak ne bazaar mein chhoti dukaan kholi aur muft khana baantne laga.","market","wide","walk","hold","box"],["लोग हैरान थे क्योंकि खाने के सामान में भी पैसे लगते हैं।","Log hairaan the kyunki khaane ke samaan mein bhi paise lagte hain.","market","insert","","","money"],["पास वाला दुकानदार हंसकर बोला, ऐसे तो तुम्हारी सारी बचत खत्म होगी।","Paas wala dukandaar hanskar bola, aise to tumhari saari bachat khatm hogi.","market","two_shot","listen","facepalm","coin"],["युवक ने जवाब देने के बजाय खाना पैक करने का डिब्बा उठाया।","Yuvak ne jawaab dene ke bajaay khaana pack karne ka dibba uthaya.","kitchen","action","reach","hold","box"],["उस डिब्बे पर आसपास की दुकानों के विज्ञापन छपे हुए थे।","Us dibbe par aaspaas ki dukaanon ke vigyapan chhape hue the.","kitchen","insert","","","box"],["उसने दुकानों से प्रचार के बदले पैसे लेने का समझौता किया था।","Usne dukaanon se prachar ke badle paise lene ka samjhauta kiya tha.","office","two_shot","point","hold","money"],["ग्राहक खाना लेकर जाते और विज्ञापन अपने साथ दूसरी जगह पहुंचाते।","Grahak khaana lekar jaate aur vigyapan apne saath doosri jagah pahunchate.","street","action","walk","wave","bag"],["अगर प्रचार की कमाई कुल खर्च से ज्यादा हो, तभी मुनाफा होगा।","Agar prachar ki kamai kul kharch se zyada ho, tabhi munafa hoga.","office","insert","","","coin"],["यही फर्क है ग्राहक और पैसा देने वाले ग्राहक को समझने में।","Yahi fark hai grahak aur paisa dene wale grahak ko samajhne mein.","market","close","think","celebrate","bulb"]]},
{"title":"Popcorn Ka Price Trap","key":"curated-cinema-popcorn-decoy","category":"psychology","summary":"A fictional cinema customer illustrates decoy pricing with three popcorn prices.","hook":"POPCORN KA KHEL","note":"Illustrative decoy pricing example; individual purchasing decisions vary.","beats":[["सौ रुपये खर्च करने आया लड़का ज्यादा क्यों खर्च कर गया?","Sau rupaye kharch karne aaya ladka zyada kyun kharch kar gaya?","market","close","inspect","think","money"],["अमन फिल्म देखने पहुंचा और उसने सोचा कि छोटा पॉपकॉर्न ही काफी है।","Aman film dekhne pahuncha aur usne socha ki chhota popcorn hi kaafi hai.","market","wide","walk","hold","cup"],["काउंटर पर छोटे पॉपकॉर्न की कीमत सौ रुपये लिखी हुई थी।","Counter par chhote popcorn ki keemat sau rupaye likhi hui thi.","market","insert","","","coin"],["मीडियम पॉपकॉर्न ढाई सौ और बड़ा वाला दो सौ सत्तर रुपये का था।","Medium popcorn dhai sau aur bada wala do sau sattar rupaye ka tha.","market","two_shot","point","inspect","cup"],["अमन ने पहले जेब देखी, फिर बड़े और मीडियम डिब्बे की तरफ देखा।","Aman ne pehle jeb dekhi, phir bade aur medium dibbe ki taraf dekha.","market","medium","reach","think","box"],["उसे लगा कि सिर्फ बीस रुपये और देकर बड़ा डिब्बा मिल जाएगा।","Use laga ki sirf bees rupaye aur dekar bada dibba mil jaayega.","market","close","think","point","money"],["उसने छोटा डिब्बा लेने का अपना फैसला बदला और बड़ा खरीद लिया।","Usne chhota dibba lene ka apna faisla badla aur bada khareed liya.","market","action","reach","hold","cup"],["मीडियम विकल्प ने बड़े वाले को अचानक अच्छी डील जैसा बना दिया।","Medium vikalp ne bade wale ko achanak achchi deal jaisa bana diya.","market","insert","","","brain"],["इसे डिकॉय इफेक्ट कहते हैं, जिसमें तीसरा विकल्प हमारी पसंद बदल सकता है।","Ise decoy effect kehte hain, jismein teesra vikalp hamari pasand badal sakta hai.","market","two_shot","listen","shrug","bulb"],["अगली बार कीमत नहीं, पहले सोचो कि तुम्हें सच में कितना चाहिए।","Agli baar keemat nahin, pehle socho ki tumhein sach mein kitna chahiye.","market","close","think","wave","question"]]}
];

export function curatedRaw(c: Curated): unknown {
  const cameras = ["push_face","pan_right","zoom_in","pan_left","zoom_out","push_face","tilt","pan_right","zoom_in","zoom_out"];
  const transitions = ["fade","slide_left","wipe","slide_right","iris","fade","whip","slide_left","zoom","fade"];
  return expandSceneText({title:c.title,youtube_title:c.title,topic_key:c.key,topic_summary:c.summary,category:c.category,fact_note:c.note,hook_text:c.hook,hook_small:"",badge_text:"",cta_text:"",description:c.summary,hashtags:["#Shorts","#Hindi","#Reels","#Business","#Psychology"],music_mood:"inspire",
    characters:[{id:"A",name:"Aman",skin:"#c98f63",hair:"#251a15",hair_style:"short",shirt:"#ed9239",pants:"#293c62",outfit:"shirt",accessory:"none",voice:"male"},{id:"B",name:"Ravi",skin:"#d9a577",hair:"#241812",hair_style:"spiky",shirt:"#3992cc",pants:"#444a6a",outfit:"shirt",accessory:"glasses",voice:"male"}],
    scenes:c.beats.map(([hi_text,rom_text,bg,shot,action,next_action,prop],i)=>({hi_text,rom_text,bg,shot,visual:`${shot}: ${action||"object detail"} with ${prop}`,camera:cameras[i],transition:transitions[i],speaker:"narrator",tag:i===0?"curious":"",tint:"none",characters:shot==="insert"?[]:[{id:"A",slot:shot==="two_shot"?"left":"center",emotion:i===0?"confused":"thinking",action,next_action,action_word:4,next_emotion:i>5?"happy":"thinking",held_prop:["hold","reach"].includes(action)||next_action==="hold"?prop:undefined,speaking:false},...(shot==="two_shot"?[{id:"B",slot:"right",emotion:"happy",action:"listen",speaking:false}]:[])],props:[{icon:prop,word_index:0,slot:shot==="insert"?"center":"right"}],sfx:i===0?[{name:"sting",word_index:0}]:i===6?[{name:"ding",word_index:4}]:[]}))});
}
