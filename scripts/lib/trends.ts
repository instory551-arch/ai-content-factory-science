import { XMLParser } from "fast-xml-parser";
import { fetchJson, retry } from "./retry";
import { log, errMsg } from "./logger";
import type { Config } from "./config";

export interface Signal { source: string; title: string; note?: string; }

const UA = "ai-content-factory/1.0 (+https://github.com; contact via repository)";

/** Google Trends "Trending now" public RSS feed. */
async function googleTrends(geo: string): Promise<Signal[]> {
  const res = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, {
    headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: false });
  const doc = parser.parse(xml);
  const items = [doc?.rss?.channel?.item ?? []].flat();
  return items.slice(0, 15).map((it: any) => {
    const news = [it["ht:news_item"] ?? []].flat();
    const headline = news[0]?.["ht:news_item_title"];
    return { source: "google_trends", title: String(it.title), note: headline ? String(headline) : undefined };
  });
}

/** Wikimedia public "most viewed pages" API (what people were curious about yesterday). */
async function wikipediaTop(lang: "hi" | "en"): Promise<Signal[]> {
  const d = new Date(Date.now() - 2 * 86400000);
  const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, "0"), dd = String(d.getUTCDate()).padStart(2, "0");
  const data = await fetchJson<any>(
    `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${lang}.wikipedia/all-access/${y}/${m}/${dd}`,
    { headers: { "User-Agent": UA }, timeoutMs: 15000 },
  );
  const arts: Array<{ article: string }> = data?.items?.[0]?.articles ?? [];
  return arts
    .map((a) => a.article.replace(/_/g, " "))
    .filter((t) => !/^(Special|Wikipedia|Main Page|Portal|File|Category|Help|विशेष|विकिपीडिया|मुखपृष्ठ|श्रेणी|चित्र|Talk)[: ]/i.test(t) && t !== "Main Page" && t !== "मुखपृष्ठ" && !/^-$/.test(t))
    .slice(0, 12)
    .map((t) => ({ source: `wikipedia_${lang}`, title: t }));
}

/** YouTube Data API "most popular" chart (optional; needs YOUTUBE_API_KEY). */
async function youtubePopular(geo: string, key: string): Promise<Signal[]> {
  const data = await fetchJson<any>(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&regionCode=${geo}&maxResults=15&key=${key}`,
    { timeoutMs: 15000 },
  );
  return (data.items ?? []).map((v: any) => ({ source: "youtube_popular", title: String(v.snippet?.title ?? "").slice(0, 100) }));
}

export async function fetchSignals(cfg: Config): Promise<Signal[]> {
  if (!cfg.trends.enabled) return [];
  const jobs: Array<[string, () => Promise<Signal[]>]> = [
    ["Google Trends", () => googleTrends(cfg.trends.geo)],
    ["Wikipedia (hi)", () => wikipediaTop("hi")],
    ["Wikipedia (en)", () => wikipediaTop("en")],
  ];
  if (process.env.YOUTUBE_API_KEY) jobs.push(["YouTube popular", () => youtubePopular(cfg.trends.geo, process.env.YOUTUBE_API_KEY!)]);

  const all: Signal[] = [];
  await Promise.all(
    jobs.map(async ([name, fn]) => {
      try {
        const s = await retry(fn, { label: `trends:${name}`, attempts: 2, baseMs: 1500 });
        log.info(`Trend source ${name}: ${s.length} signals`);
        all.push(...s);
      } catch (e) {
        log.warn(`Trend source ${name} unavailable (${errMsg(e)}) — continuing without it`);
      }
    }),
  );
  return all;
}
