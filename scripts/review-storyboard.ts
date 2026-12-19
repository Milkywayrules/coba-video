// Job-list variant of scripts/storyboard.ts (different job, kept separate): each job has its own output path, frame and inputProps override, one bundle/browser.
//   npx tsx scripts/review-storyboard.ts jobs.json [--id=RoadBike-Ep01]
// jobs.json: [{ "out": "out/review_r3/a.png", "frame": 120, "props": { ...inputProps overrides } }, ...]
// (`npm run bible` is run first, like scripts/render-episode.ts.) Narration must be linked: `npm run link:narration`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const jobsFile = args.find((a) => !a.startsWith("--"))!;
const id = args.find((a) => a.startsWith("--id="))?.slice(5) ?? "RoadBike-Ep01";
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
spawnSync("npx", ["tsx", "scripts/bible.ts"], { cwd: root, stdio: "ignore" });
const jobs = (JSON.parse(fs.readFileSync(jobsFile, "utf8")) as { out: string; frame: number; props?: Record<string, unknown> }[]).filter((j) => !only || j.out.includes(only));
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" }, browserExecutable: fs.existsSync("/opt/pw-browsers/chromium_headless_shell") ? "/opt/pw-browsers/chromium_headless_shell" : null });
const base = { narrationDir: "narration/road-bike/ep01-build-a-road-bike/en" };
const comps = new Map<string, Awaited<ReturnType<typeof selectComposition>>>();
for (const j of jobs) {
  const inputProps = { ...(id === "RoadBike-Ep01" ? base : {}), ...(j.props ?? {}) };
  const key = JSON.stringify(inputProps);
  if (!comps.has(key)) comps.set(key, await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser }));
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(path.join(root, j.out)), { recursive: true });
  await renderStill({ composition: comps.get(key)!, serveUrl, output: path.join(root, j.out), frame: j.frame, inputProps, puppeteerInstance: browser, imageFormat: "png", chromiumOptions: { gl: "angle" } });
  console.log(`${j.out} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
await browser.close({ silent: true });
