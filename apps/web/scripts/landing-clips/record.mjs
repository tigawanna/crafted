// Records the short landing-page demo clips from the running web app.
//
//   pnpm --dir apps/web dev            # the app on :3040
//   node apps/web/scripts/landing-clips/record.mjs start-from-job
//
// Each clip opens a fresh browser (empty local library), plays a few scripted
// steps, then ffmpeg trims it to the steps and writes
// public/landing/<name>.{webm,mp4,jpg}. Needs ffmpeg on PATH.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CLIPS } from "./clips.mjs";
import { prepareStage } from "./stage.mjs";

const BASE_URL = process.env.CLIP_BASE_URL ?? "http://localhost:3040";
const SIZE = { width: 1280, height: 720 };
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../public/landing");

const name = process.argv[2];
const clip = CLIPS[name];
if (!clip) {
  console.error(`Unknown clip "${name}". Known: ${Object.keys(CLIPS).join(", ")}`);
  process.exit(1);
}

const rawDir = mkdtempSync(join(tmpdir(), "landing-clip-"));
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: SIZE,
  colorScheme: "dark",
  recordVideo: { dir: rawDir, size: SIZE },
});
const recordingStarted = Date.now();
const page = await context.newPage();
await page.goto(`${BASE_URL}${clip.path}`, { waitUntil: "load" });
await clip.ready({ page });
await prepareStage({ page });

const start = (Date.now() - recordingStarted) / 1000;
await clip.play({ page });
const end = (Date.now() - recordingStarted) / 1000;
await context.close();
await browser.close();

const raw = join(
  rawDir,
  readdirSync(rawDir).find((file) => file.endsWith(".webm")),
);
const trim = ["-ss", String(Math.max(0, start - 0.15)), "-i", raw, "-t", String(end - start)];
const ffmpeg = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const mp4 = join(OUT_DIR, `${name}.mp4`);
const encodeMp4 = ["-an", "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24"];
const encodeWebm = ["-an", "-r", "30", "-c:v", "libvpx-vp9", "-crf", "36", "-b:v", "0"];
ffmpeg([...trim, ...encodeMp4, "-preset", "slow", "-movflags", "+faststart", mp4]);
ffmpeg([...trim, ...encodeWebm, join(OUT_DIR, `${name}.webm`)]);
ffmpeg(["-sseof", "-0.3", "-i", mp4, "-frames:v", "1", "-q:v", "3", join(OUT_DIR, `${name}.jpg`)]);
console.log(`Wrote ${name}.{mp4,webm,jpg} (${(end - start).toFixed(1)}s) to ${OUT_DIR}`);
