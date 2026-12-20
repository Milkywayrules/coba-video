// Job-list variant of scripts/storyboard.ts (different job, kept separate): each job has its own output path, frame and inputProps override, one bundle/browser.
//   npx tsx scripts/review-storyboard.ts jobs.json --ep=road-bike/ep02 [--lang=en] [--only=<substring of a job's out>]
// For a composition that is not an episode (Hero, ModelSheet) pass --id=<composition id> instead of --ep (with both, --id wins and the --ep narration folder is still used).
// jobs.json: [{ "out": "out/review_r3/a.png", "frame": 120, "props": { ...inputProps overrides } }, ...]
// (`npm run bible` is run first, like scripts/render-episode.ts.) Narration must be linked: `npm run link:narration -- --ep=<series>/<epNN>`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { argValue, episodeFromArgv } from "./lib/episodeArgs";
import { bundleProject, openStillBrowser, stillRenderer } from "./still-session";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const jobsFile = args.find((a) => !a.startsWith("--"));
if (!jobsFile) {
  console.error("usage: tsx scripts/review-storyboard.ts jobs.json --ep=<series>/<epNN> [--only=<text>]");
  process.exit(2);
}
const explicitId = argValue(args, "id");
const ep = explicitId === undefined || argValue(args, "ep") !== undefined ? await episodeFromArgv(args) : undefined;
const id = explicitId ?? ep!.compositionId;
const only = argValue(args, "only");
spawnSync("npx", ["tsx", "scripts/bible.ts"], { cwd: root, stdio: "ignore" });
const jobs = (JSON.parse(fs.readFileSync(jobsFile, "utf8")) as { out: string; frame: number; props?: Record<string, unknown> }[]).filter((j) => !only || j.out.includes(only));
const serveUrl = await bundleProject(root);
const browser = await openStillBrowser();
const render = stillRenderer(serveUrl, browser);
const base = ep ? { narrationDir: ep.narrationDirProp } : {};
for (const j of jobs) {
  const t0 = Date.now();
  await render({ id, frame: j.frame, output: path.join(root, j.out), inputProps: { ...base, ...(j.props ?? {}) } });
  console.log(`${j.out} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
await browser.close({ silent: true });
