import type { SfxPlacement, SfxName, Story, TimedScene, VideoProps } from "../../src/types";
import type { Config } from "./config";
import type { TtsResult } from "./tts";

export function buildTimeline(
  story: Story,
  tts: TtsResult,
  cfg: Config,
  files: { voiceFile: string; musicFile: string },
): VideoProps {
  const fps = cfg.video.fps;
  const totalSec = tts.durationSec + cfg.video.tailSeconds;
  const durationInFrames = Math.ceil(totalSec * fps);

  const scenes: TimedScene[] = story.scenes.map((s, i) => {
    const words = s.words.map((w, wi) => ({ rom: w.rom, start: tts.times[i][wi].start, end: tts.times[i][wi].end }));
    return { ...s, words, startSec: i === 0 ? 0 : words[0].start, endSec: 0 };
  });
  scenes.forEach((s, i) => { s.endSec = i === scenes.length - 1 ? totalSec : scenes[i + 1].startSec; });

  // speech intervals (for music ducking): merge words separated by < 0.35 s
  const intervals: Array<[number, number]> = [];
  for (const w of scenes.flatMap((s) => s.words)) {
    const last = intervals[intervals.length - 1];
    if (last && w.start - last[1] < 0.35) last[1] = Math.max(last[1], w.end);
    else intervals.push([w.start, w.end]);
  }

  // sound-effect placements
  const sfx: SfxPlacement[] = [];
  const add = (name: SfxName, atSec: number, volume: number) => {
    const t = Math.max(0, atSec);
    if (sfx.some((x) => x.name === name && Math.abs(x.atSec - t) < 0.2)) return;
    sfx.push({ name, atSec: t, volume });
  };
  scenes.forEach((s, i) => {
    if (i > 0) add(s.transition === "flash" ? "sparkle" : "whoosh", s.startSec - 0.3, 0.5);
    for (const p of s.props) {
      const w = s.words[Math.min(p.wordIndex, s.words.length - 1)];
      add("pop", w.start, 0.55);
    }
    for (const c of story.scenes[i].sfx) {
      const w = s.words[Math.min(c.wordIndex, s.words.length - 1)];
      add(c.name, w.start, 0.7);
    }
  });
  sfx.sort((a, b) => a.atSec - b.atSec);

  return {
    title: story.title,
    hookText: story.hookText,
    hookSmall: story.hookSmall,
    badgeText: story.badgeText,
    handle: cfg.branding.handle,
    ctaText: story.ctaText,
    characters: story.characters,
    scenes,
    durationInFrames,
    fps,
    voiceFile: files.voiceFile,
    musicFile: files.musicFile,
    sfx,
    speechIntervals: intervals,
  };
}
