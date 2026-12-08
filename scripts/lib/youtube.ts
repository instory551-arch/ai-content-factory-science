import fs from "node:fs";
import { google } from "googleapis";
import type { Config } from "./config";
import { env } from "./config";
import { errMsg, log } from "./logger";
import { retry } from "./retry";

export function youtubeClient() {
  const oauth2 = new google.auth.OAuth2(env("YOUTUBE_CLIENT_ID"), env("YOUTUBE_CLIENT_SECRET"));
  oauth2.setCredentials({ refresh_token: env("YOUTUBE_REFRESH_TOKEN") });
  return { oauth2, yt: google.youtube({ version: "v3", auth: oauth2 }) };
}

export interface UploadMeta { title: string; description: string; tags: string[]; }

export async function uploadToYouTube(
  file: string, meta: UploadMeta, privacy: "private" | "public", cfg: Config,
): Promise<{ id: string; url: string }> {
  const { yt } = youtubeClient();
  const tags: string[] = [];
  let len = 0;
  for (const t of meta.tags.map((x) => x.replace(/^#/, ""))) {
    if (len + t.length + 1 > 450) break;
    tags.push(t); len += t.length + 1;
  }
  const res = await retry(
    async () => {
      try {
        return await yt.videos.insert({
          part: ["snippet", "status"],
          requestBody: {
            snippet: {
              title: meta.title.slice(0, 100),
              description: meta.description.slice(0, 4900),
              tags,
              categoryId: cfg.youtube.categoryId,
              defaultLanguage: cfg.youtube.language,
              defaultAudioLanguage: cfg.youtube.language,
            },
            status: {
              privacyStatus: privacy,
              selfDeclaredMadeForKids: cfg.youtube.madeForKids,
              containsSyntheticMedia: cfg.youtube.containsSyntheticMedia,
            } as any,
          },
          media: { body: fs.createReadStream(file) },
        });
      } catch (e: any) {
        const m = errMsg(e);
        if (/invalid_grant/.test(m)) throw new Error("YouTube refresh token is invalid or expired (invalid_grant). Re-run `npm run youtube:auth` and update the YOUTUBE_REFRESH_TOKEN secret. If your OAuth consent screen is still in 'Testing', tokens expire after 7 days — publish the app to 'In production'.");
        if (/uploadLimitExceeded|quotaExceeded/.test(m)) throw new Error(`YouTube quota/upload limit reached: ${m}`);
        throw e;
      }
    },
    {
      label: "youtube upload", attempts: 3, baseMs: 8000,
      shouldRetry: (e) => { const m = errMsg(e); return !/invalid_grant|quota|uploadLimit|forbidden|unauthorized/i.test(m) && /5\d\d|ECONN|socket|timeout|fetch failed|backend/i.test(m); },
    },
  );
  const id = res.data.id;
  if (!id) throw new Error("YouTube returned no video id");
  log.info(`YouTube upload complete: ${id} (${privacy})`);
  return { id, url: `https://www.youtube.com/shorts/${id}` };
}
