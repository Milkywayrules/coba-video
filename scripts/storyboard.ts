// Storyboard: many key frames of one composition in one bundle / browser:
//   npx tsx scripts/storyboard.ts --ep=road-bike/ep02 --frames=100,2078 --out=out/x [--scale=1] [--prefix=f] [--props='{"partId":"stem","view":"closeup","mode":"solid"}'] [--prep]
// The composition is the episode's (from its module.ts). For a composition that is not an episode (Hero, ModelSheet) pass --id=<composition id> instead of --ep
// (with both, --id wins). There is no default episode.
// Writes ONLY the PNGs by default. `--prep` (needs --ep) first runs the pacing + narration link of THAT episode (render-episode --ep=... --link-only: re-writes
// out/**/paced* and re-creates the public/narration symlink) and `npm run bible`; use it only when the narration or an episode.yaml changed since the last render.
// Compare: scripts/review-storyboard.ts renders a JSON job list (per-job output path + props); this one renders a frame list of one composition.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { argValue, episodeFromArgv, hasFlag } from "./lib/episodeArgs";
import { bundleProject, openStillBrowser, renderStills } from "./still-session";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (n: string, d: string): string => argValue(args, n) ?? d;
const explicitId = argValue(args, "id");
const needsEp = argValue(args, "ep") !== undefined || explicitId === undefined || hasFlag(args, "prep");
const ep = needsEp ? await episodeFromArgv(args) : undefined;
const id = explicitId ?? ep!.compositionId;
const frames = opt("frames", "0").split(",").map(Number);
const outDir = path.resolve(root, opt("out", "out/storyboard"));
const scale = Number(opt("scale", "1"));
const prefix = opt("prefix", "f");
const inputProps = JSON.parse(opt("props", "{}"));
fs.mkdirSync(outDir, { recursive: true });
if (hasFlag(args, "prep")) {
  const link = spawnSync("npx", ["tsx", "scripts/render-episode.ts", `--ep=${ep!.ep}`, `--lang=${ep!.lang}`, "--link-only"], { cwd: root, stdio: "inherit" });
  if (link.status !== 0) process.exit(link.status ?? 1);
  spawnSync("npx", ["tsx", "scripts/bible.ts"], { cwd: root, stdio: "ignore" });
}
const serveUrl = await bundleProject(root);
const browser = await openStillBrowser();
await renderStills({ serveUrl, browser, id, frames, outDir, prefix, scale, inputProps });
await browser.close({ silent: true });
