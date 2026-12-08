import fs from "node:fs";
import type { Config } from "./config";
import { env } from "./config";
import { HttpError, fetchJson, retry, sleep } from "./retry";
import { errMsg, log } from "./logger";

const host = () => process.env.INSTAGRAM_GRAPH_HOST?.trim() || "graph.facebook.com";

function auth() { return { Authorization: `OAuth ${env("INSTAGRAM_ACCESS_TOKEN")}` }; }

async function postForm(url: string, params: Record<string, string>) {
  return fetchJson<any>(url, {
    method: "POST",
    headers: { ...auth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    timeoutMs: 60000,
  });
}

async function waitUntilReady(base: string, containerId: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const s = await fetchJson<any>(`${base}/${containerId}?fields=status_code,status`, { headers: auth(), timeoutMs: 30000 });
    log.info(`Instagram container status: ${s.status_code}${s.status ? ` (${String(s.status).slice(0, 120)})` : ""}`);
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram processing failed: ${JSON.stringify(s)}`);
    await sleep(10000);
  }
  throw new Error("Instagram video processing timed out after 10 minutes");
}

/** Optional fallback: host the file as a GitHub Release asset (needs a PUBLIC repo) so Meta can fetch it by URL. */
async function hostOnGithub(file: string, runId: string): Promise<{ url: string; cleanup: () => Promise<void> }> {
  const repo = env("GITHUB_REPOSITORY"), token = env("GITHUB_TOKEN");
  const gh = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" };
  const rel = await fetchJson<any>(`https://api.github.com/repos/${repo}/releases`, {
    method: "POST", headers: gh, body: JSON.stringify({ tag_name: `reel-${runId}`, name: `reel-${runId}`, prerelease: true }),
  });
  const asset = await fetchJson<any>(`https://uploads.github.com/repos/${repo}/releases/${rel.id}/assets?name=reel.mp4`, {
    method: "POST", headers: { ...gh, "Content-Type": "video/mp4" }, body: fs.readFileSync(file), timeoutMs: 300000,
  });
  return {
    url: asset.browser_download_url,
    cleanup: async () => {
      await fetch(`https://api.github.com/repos/${repo}/releases/${rel.id}`, { method: "DELETE", headers: gh });
      await fetch(`https://api.github.com/repos/${repo}/git/refs/tags/reel-${runId}`, { method: "DELETE", headers: gh });
    },
  };
}

export async function uploadToInstagram(file: string, caption: string, cfg: Config, runId: string): Promise<{ id: string; url?: string }> {
  const igUser = env("INSTAGRAM_USER_ID");
  const ver = cfg.instagram.graphVersion;
  const base = `https://${host()}/${ver}`;
  const size = fs.statSync(file).size;
  let containerId = "";
  let cleanup: (() => Promise<void>) | undefined;

  const viaResumable = async () => {
    const c = await postForm(`${base}/${igUser}/media`, {
      media_type: "REELS", upload_type: "resumable", caption, share_to_feed: String(cfg.instagram.shareToFeed),
    });
    containerId = c.id;
    const uri: string = c.uri || `https://rupload.facebook.com/ig-api-upload/${ver}/${containerId}`;
    log.info(`Instagram container ${containerId} created; uploading ${(size / 1048576).toFixed(1)} MB`);
    const res = await fetch(uri, {
      method: "POST",
      headers: { ...auth(), offset: "0", file_size: String(size), "Content-Type": "application/octet-stream" },
      body: fs.readFileSync(file),
      signal: AbortSignal.timeout(600000),
    });
    const text = await res.text();
    if (!res.ok || /"success"\s*:\s*false/.test(text)) throw new HttpError(res.status, `Instagram upload failed: ${text.slice(0, 300)}`);
  };

  const viaUrl = async () => {
    const hosted = await hostOnGithub(file, runId);
    cleanup = hosted.cleanup;
    const c = await postForm(`${base}/${igUser}/media`, {
      media_type: "REELS", video_url: hosted.url, caption, share_to_feed: String(cfg.instagram.shareToFeed),
    });
    containerId = c.id;
  };

  try {
    if (cfg.instagram.uploadMethod === "public_url") await retry(viaUrl, { label: "instagram url-upload", attempts: 2 });
    else {
      try {
        await retry(viaResumable, { label: "instagram resumable upload", attempts: 3, baseMs: 6000 });
      } catch (e) {
        if (!cfg.instagram.fallbackToPublicUrl || !process.env.GITHUB_REPOSITORY) throw e;
        log.warn(`Resumable upload failed (${errMsg(e).slice(0, 160)}) — trying public-URL method`);
        await retry(viaUrl, { label: "instagram url-upload", attempts: 2 });
      }
    }
    await waitUntilReady(base, containerId);
    const pub = await retry(() => postForm(`${base}/${igUser}/media_publish`, { creation_id: containerId }), { label: "instagram publish", attempts: 3, baseMs: 8000 });
    let url: string | undefined;
    try {
      const m = await fetchJson<any>(`${base}/${pub.id}?fields=permalink`, { headers: auth(), timeoutMs: 30000 });
      url = m.permalink;
    } catch { /* permalink is optional */ }
    log.info(`Instagram Reel published: ${pub.id}${url ? ` ${url}` : ""}`);
    return { id: pub.id, url };
  } finally {
    if (cleanup) await cleanup().catch(() => undefined);
  }
}
