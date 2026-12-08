// Pre-flight check: verifies every credential WITHOUT posting anything. Run: npm run doctor
import { google } from "googleapis";
import { loadConfig, env } from "./lib/config";
import { fetchJson } from "./lib/retry";
import { errMsg } from "./lib/logger";
import { geminiJson } from "./lib/gemini";
import { youtubeClient } from "./lib/youtube";

const cfg = loadConfig();
let required = 0;
const rows: string[] = [];
const ok = (n: string, d: string) => rows.push(`✅ ${n}: ${d}`);
const warn = (n: string, d: string) => rows.push(`⚠️  ${n}: ${d}`);
const bad = (n: string, d: string, req = true) => { rows.push(`❌ ${n}: ${d}`); if (req) required++; };

async function check(name: string, fn: () => Promise<string>, req = true) {
  try { ok(name, await fn()); } catch (e) { bad(name, errMsg(e).slice(0, 300), req); }
}

await check("Gemini API", async () => {
  const r: any = await geminiJson(cfg, "Reply with JSON only.", 'Return {"ok":true}');
  if (!r?.ok) throw new Error("unexpected reply");
  return "key works, a free-tier model answered";
});

await check("ElevenLabs API", async () => {
  env("ELEVENLABS_API_KEY");
  const models = await fetchJson<any[]>("https://api.elevenlabs.io/v1/models", { headers: { "xi-api-key": env("ELEVENLABS_API_KEY") }, timeoutMs: 20000 });
  const v3 = models.find((m) => m.model_id === cfg.tts.model);
  if (!v3) throw new Error(`model ${cfg.tts.model} not listed for this account`);
  return `key works, ${cfg.tts.model} available`;
});

const haveYT = !!process.env.YOUTUBE_REFRESH_TOKEN;
await check("YouTube OAuth", async () => {
  const { oauth2, yt } = youtubeClient();
  await oauth2.getAccessToken();
  try {
    const ch = await yt.channels.list({ part: ["snippet"], mine: true });
    return `refresh token works — channel: ${ch.data.items?.[0]?.snippet?.title ?? "(unknown)"}`;
  } catch {
    return "refresh token works (channel name not readable with this scope — fine for uploading)";
  }
}, false);
if (!haveYT) warn("YouTube", "not configured yet — needed for 'private' and 'publish' modes");

const haveIG = !!process.env.INSTAGRAM_ACCESS_TOKEN;
await check("Instagram Graph API", async () => {
  const host = process.env.INSTAGRAM_GRAPH_HOST || "graph.facebook.com";
  const me = await fetchJson<any>(`https://${host}/${cfg.instagram.graphVersion}/${env("INSTAGRAM_USER_ID")}?fields=username,account_type`, {
    headers: { Authorization: `OAuth ${env("INSTAGRAM_ACCESS_TOKEN")}` }, timeoutMs: 20000,
  });
  const lim = await fetchJson<any>(`https://${host}/${cfg.instagram.graphVersion}/${env("INSTAGRAM_USER_ID")}/content_publishing_limit?fields=quota_usage,config`, {
    headers: { Authorization: `OAuth ${env("INSTAGRAM_ACCESS_TOKEN")}` }, timeoutMs: 20000,
  }).catch(() => null);
  return `@${me.username} (${me.account_type ?? "?"})${lim ? `, publishing quota used: ${lim.data?.[0]?.quota_usage ?? "?"}` : ""}`;
}, false);
if (!haveIG) warn("Instagram", "not configured yet — needed for 'publish' mode");

await check("Remotion browser", async () => {
  const { ensureBrowser } = await import("@remotion/renderer");
  await ensureBrowser({ browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE || undefined });
  return "headless Chrome available";
});

void google;
console.log("\n" + rows.join("\n") + "\n");
if (required) { console.log(`${required} required check(s) failed.`); process.exit(1); }
console.log("All required checks passed. Optional ⚠️ items only matter once you enable uploads.");
