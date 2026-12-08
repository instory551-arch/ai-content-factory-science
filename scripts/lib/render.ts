import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { VideoProps } from "../../src/types";
import type { Config } from "./config";
import { ROOT } from "./config";
import { log } from "./logger";

export async function renderVideo(props: VideoProps, cfg: Config, publicDir: string, outFile: string): Promise<void> {
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
  log.info(`Bundling Remotion project (public dir: ${path.relative(ROOT, publicDir)})`);
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, "src", "index.ts"),
    publicDir,
    onProgress: () => undefined,
  });

  const composition = await selectComposition({
    serveUrl, id: "Short", inputProps: props as unknown as Record<string, unknown>, browserExecutable,
  });
  log.info(`Rendering ${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames (${(composition.durationInFrames / composition.fps).toFixed(1)}s)`);

  let lastPct = -10;
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    audioCodec: "aac",
    audioBitrate: "192k",
    outputLocation: outFile,
    inputProps: props as unknown as Record<string, unknown>,
    crf: cfg.video.crf,
    pixelFormat: "yuv420p",
    x264Preset: "medium",
    imageFormat: "jpeg",
    jpegQuality: 92,
    concurrency: cfg.video.concurrency ?? undefined,
    browserExecutable,
    chromiumOptions: { disableWebSecurity: false },
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastPct + 10) { lastPct = pct; log.info(`Render progress ${pct}%`); }
    },
  });
  const size = fs.statSync(outFile).size;
  log.info(`Rendered ${path.relative(ROOT, outFile)} (${(size / 1048576).toFixed(1)} MB)`);
}
