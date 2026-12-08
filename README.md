# AI Content Factory — Hindi cartoon Shorts & Reels, fully automatic

Every day at **9:00 AM IST** (one video per day) this project (running free on GitHub Actions) will:

1. Look at public trend signals (Google Trends RSS, Wikipedia most-read, optional YouTube "most popular")
2. Ask **Gemini (free tier)** to write an original 40–60 s Hinglish cartoon science explainer in the "... kyun hota hai?" style (body science, everyday science, sach-ya-myth, psychology)
3. Record expressive narration with **ElevenLabs v3** (Hindi, with word timestamps)
4. Build an animated 2D cartoon (8–12 scenes, Remotion + SVG): lip-sync, reactions, prop popups, camera moves, transitions, **Hinglish word-by-word subtitles**, original synthesized music + SFX
5. Render **1080×1920, 30 fps MP4**
6. Upload to **YouTube Shorts** (official Data API, OAuth 2.0) and **Instagram Reels** (official Meta Graph API)

Safety built in: duplicate-topic prevention, history file, retries, upload logs, preview mode, and **public posting is OFF until you turn it on** (and even then only after 3 successful previews).

---

## 0. What was tested (honest status)

| Part | Status |
|---|---|
| TypeScript compile, story validation, duplicate check, ElevenLabs timestamp→word mapping (with a fake API) | ✅ tested |
| Full video pipeline with the built-in sample story: music, SFX, 10 scenes, subtitles, 1080×1920@30 MP4 with AAC audio | ✅ rendered and checked frame by frame |
| Live calls to Gemini, ElevenLabs, YouTube, Instagram | ⚠️ **written to the official docs but not run** — I had no keys. That is exactly what `npm run doctor` and the *preview* steps below are for. Expect to fix small things (e.g. a changed model name) during your first previews. |

---

## 1. Accounts & keys you need (all have free options)

### A. Gemini (free)
1. Open https://aistudio.google.com/apikey → **Create API key**.
2. Save it as secret `GEMINI_API_KEY`.
Free-tier model names change over time. The project tries several (see `config/config.json → gemini.models`) and auto-discovers a working "flash" model if all fail. Two stories a day is far below free limits.

### B. ElevenLabs
1. https://elevenlabs.io → Profile → **API Keys** → create → secret `ELEVENLABS_API_KEY`.
2. Pick a voice (a Hindi-friendly one from the voice library) and copy its **Voice ID** → secret `ELEVENLABS_VOICE_ID`. (Library voices through the API need a paid plan; a premade voice is the default.)
3. ⚠️ **Credits:** one video ≈ 500–900 characters. One video/day ≈ 15–28k characters/month — slightly above the free plan (~10k credits), so use a low paid tier or post every 2nd day.
4. Optional multi-voice dialogue: set repository **variable** `TTS_MODE=dialogue` and add `ELEVENLABS_VOICE_MALE / FEMALE / CHILD` secrets.

### C. YouTube (official API)
1. https://console.cloud.google.com → create a project → **APIs & Services → Library → YouTube Data API v3 → Enable**.
2. **OAuth consent screen**: External, add yourself as a test user. Then click **Publish app** (set to *In production*). ⚠️ If it stays in *Testing*, Google expires your refresh token after **7 days**.
3. **Credentials → Create credentials → OAuth client ID → Desktop app**. Copy Client ID / Secret.
4. On your computer: `cp .env.example .env`, fill `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`, run `npm run youtube:auth`, open the link, allow access. The terminal prints the **refresh token** → secret `YOUTUBE_REFRESH_TOKEN`. (You may see an "unverified app" warning — it's your own app; continue.)
5. Secrets: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`.
6. ⚠️ **Important Google rule:** videos uploaded through the API by a *new, unaudited* Cloud project are forced to **private** until you pass Google's "YouTube API Services audit" (form: search "YouTube API Services audit and quota extension"). Until approved, `publish` mode will upload, but the video stays locked private and you must make it public manually. Plan for this.
7. Each upload costs 1,600 quota units of the default 10,000/day → 1/day is fine.

### D. Instagram Reels (official Meta API)
Requirements: an Instagram **Professional** account (Business/Creator) linked to a **Facebook Page**.
1. https://developers.facebook.com → create an app (type *Business*), add **Instagram Graph API** (Facebook Login for Business).
2. In the Graph API Explorer generate a user token with permissions `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`.
3. Put `META_APP_ID`, `META_APP_SECRET`, `META_SHORT_LIVED_TOKEN` in `.env`, run `npm run meta:token`. It prints `INSTAGRAM_USER_ID` and a long-lived **Page token that does not expire**.
4. Secrets: `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`.
5. While the Meta app is in *Development* mode, publishing to your **own** account (you are app admin) works without App Review.

---

## 2. Put the project on GitHub

1. Create a new GitHub repository (**public** is easiest: Actions are free for public repos; private repos get 2,000 free minutes/month — this project uses roughly 1,500).
2. Upload all files of this folder (or `git push`). Keep `package-lock.json`.
3. **Settings → Secrets and variables → Actions → New repository secret** — add every secret above. They are never printed in logs.
4. **Settings → Actions → General → Workflow permissions → Read and write permissions** (so the bot can save `data/history.json`).

## 3. Test in this order (never skip)

Go to **Actions → Content Factory → Run workflow** and pick the mode:

1. **`doctor`** — checks all keys without posting anything. Fix every ❌.
2. **`preview-mock`** — full video render with a built-in sample story and fake voice (zero credits). Download the MP4 from the run's **Artifacts**.
3. **`preview`** — real Gemini + ElevenLabs, renders a real video, **uploads nothing**. Download and watch it. Run this at least **3 times** (each success is counted).
4. **`private`** — same, then uploads to YouTube as **private** so you can check title/description/Shorts shelf. (Instagram has no private mode, so it is skipped.)
5. When happy, set repository **variable** (Settings → Secrets and variables → Actions → **Variables**) `PUBLISH_MODE` = `publish`.

Until step 5 the twice-daily schedule only makes **previews**. Even with `PUBLISH_MODE=publish`, the code refuses to publish publicly until 3 non-mock preview runs passed quality checks (`config.json → publishing.requireSuccessfulPreviews`).
To pause everything: Actions tab → Content Factory → ⋯ → *Disable workflow*.

## 4. How the schedule works
GitHub's cron is UTC and often starts a few minutes late. The workflow therefore starts at **08:20 IST**, builds the video (≈10–25 min), then **waits until 09:00 IST** before uploading (`publishing.waitForSlot`). Note: GitHub disables schedules in public repos after 60 days without repository activity — the history commits normally keep it alive, but check the Actions tab now and then.

---

## 5. Run on your own computer
```bash
npm ci
cp .env.example .env     # fill in keys
npm run doctor
npm run preview:mock     # no credits
npm run preview          # real story + voice, no upload
npm run studio           # Remotion Studio to tweak visuals
```
Needs Node 20+. Output is in `out/<timestamp>/final.mp4` (+ `story.json`, `metadata.json`, `report.json`).

## 6. Customise (`config/config.json`)
- `story.categories` weights, length targets, scene counts
- `tts.model` (default `eleven_v3`, auto-falls back to `eleven_multilingual_v2`), `tts.mode` narrator/dialogue
- `branding.handle` (your @name shown at the bottom of every video), `slots` (default one slot: 09:00 IST), `publishing.*`, `dedupe.*`, `youtube.*`, `instagram.*`
- Look & feel: `src/components/` (Character, Background, Props, Subtitles), music/SFX: `scripts/lib/audio.ts`

## 7. Safety, policy & quality notes
- **Originality:** stories are generated fresh; trend data is only loose inspiration, never copied. Music and SFX are synthesized by code → no licensing issues.
- **Disclosure:** YouTube's "altered/synthetic content" flag is set and the description says the story is AI-generated. Keep this on. Meta may add its own AI label.
- **Facts:** Gemini is told to use only well-established facts, and each story records a `fact_note`. Still skim science/business stories in previews — AI can be wrong.
- Mass-produced, near-identical videos can be classed as "inauthentic/repetitive content" by YouTube (affects monetisation). Keep categories and visuals varied, and check results regularly.
- No politics, religion, real people, medical/financial advice (enforced in the prompt; review previews anyway).

## 8. Troubleshooting
| Problem | Fix |
|---|---|
| `Gemini: all models failed` | Open AI Studio, check the key and which models you can use; put one in `config.json → gemini.models` or env `GEMINI_MODEL`. |
| ElevenLabs 401/402/quota | Wrong key or out of credits. |
| Subtitles slightly off | Log says "estimated timing": ElevenLabs didn't return timestamps for that request. Rare; check `logs/`. |
| YouTube `invalid_grant` | Refresh token expired (consent screen still *Testing*) → publish the app, re-run `npm run youtube:auth`. |
| YouTube video stuck private | API audit not passed yet (see 1C-6). |
| Instagram error on upload | Re-run `npm run doctor`; the token must be the Page token from `meta:token`; account must be Professional. Repo public → URL fallback works too. |
| Render fails with browser errors | Workflow installs the needed libs; locally run `npx remotion browser ensure`. |
| Want to redo a failed upload | Download `final.mp4` from the run's Artifacts and upload manually. Failed uploads are recorded in `data/history.json` and `logs/upload-log.jsonl`. |

## 9. Project map
```
.github/workflows/content-factory.yml   schedule + manual modes + commit history back
config/config.json                      all settings
data/history.json                       content history (duplicate prevention)
logs/upload-log.jsonl                   upload status log (committed by the bot)
scripts/run.ts                          main pipeline          scripts/doctor.ts  credential check
scripts/youtube-auth.ts, meta-token.ts  one-time token helpers
scripts/lib/                            gemini, trends, tts, audio(synth), timeline, render, youtube, instagram, history, schema…
src/                                    Remotion video: Video.tsx, components/{Character,Background,Props,SceneView,Subtitles}.tsx
```
