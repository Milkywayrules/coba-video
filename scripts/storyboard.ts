// Storyboard: many key frames of one composition in one bundle / browser:  npx tsx scripts/storyboard.ts --frames=100,2078 --out=out/x [--id=RoadBike-Ep01] [--scale=1] [--prefix=f] [--props='{"partId":"stem","view":"closeup","mode":"solid"}'] [--prep]
// Writes ONLY the PNGs by default. `--prep` first runs the pacing + narration link (render-episode --link-only, Ep01 defaults: re-writes out/**/paced*
// and re-creates the public/narration symlink) and `npm run bible`; use it only when the narration or an episode.yaml changed since the last render.
// Compare: scripts/review-storyboard.ts renders a JSON job list (per-job output path + props); this one renders a frame list of one composition.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (n: string, d: string): string => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const frames = opt("frames", "0").split(",").map(Number);
const outDir = path.join(root, opt("out", "out/storyboard"));
const id = opt("id", "RoadBike-Ep01");
const scale = Number(opt("scale", "1"));
const prefix = opt("prefix", "f");
const inputProps = JSON.parse(opt("props", "{}"));
fs.mkdirSync(outDir, { recursive: true });
if (args.includes("--prep")) {
  spawnSync("npx", ["tsx", "scripts/render-episode.ts", "--link-only"], { cwd: root, stdio: "inherit" });
  spawnSync("npx", ["tsx", "scripts/bible.ts"], { cwd: root, stdio: "ignore" });
}
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" }, browserExecutable: fs.existsSync("/opt/pw-browsers/chromium_headless_shell") ? "/opt/pw-browsers/chromium_headless_shell" : null });
const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser });
for (const f of frames) {
  const output = path.join(outDir, `${prefix}${String(f).padStart(5, "0")}.png`);
  await renderStill({ composition, serveUrl, output, frame: f, scale, inputProps, puppeteerInstance: browser, imageFormat: "png", chromiumOptions: { gl: "angle" } });
  console.log(output);
}
await browser.close({ silent: true });
