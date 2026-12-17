// Render an episode with its real narration.
//
//   npm run render:ep -- [options]
//     --id=RoadBike-Ep01                  composition id (default)
//     --series=road-bike --episode=ep01-build-a-road-bike --lang=en      (defaults)
//     --still=300                         render one frame to out/<episode>_stills/ instead of the video
//     --out=path.mp4|png                  output file (default out/<series>/<episode>/<lang>/<ep01>_<lang>.mp4)
//     --concurrency=3                     passed to remotion
//     ...anything else is passed to `remotion render` / `remotion still` unchanged
//
// How the narration reaches the video: the voice pipeline writes out/<series>/<episode>/<lang>/{manifest.json,beats/*.wav}.
// The composition reads it with staticFile("narration/<series>/<episode>/<lang>/manifest.json"), so this script links that
// folder into the (git-ignored) public/narration/ before rendering. No audio is ever copied or committed. `npm run studio`
// finds the narration the same way once this script (or `npm run link:narration`) has run once.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (name: string, fallback?: string): string | undefined => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const known = new Set(["id", "series", "episode", "lang", "still", "out", "link-only"]);
const rest = args.filter((a) => {
  const m = /^--([a-z-]+)(=|$)/.exec(a);
  return !(m && known.has(m[1]));
});

const series = opt("series", "road-bike")!;
const episode = opt("episode", "ep01-build-a-road-bike")!;
const lang = opt("lang", "en")!;
const id = opt("id", "RoadBike-Ep01")!;
const still = opt("still");

const narrationSrc = path.join(root, "out", series, episode, lang);
const narrationLink = path.join(root, "public", "narration", series, episode, lang);

export const linkNarration = (): void => {
  if (!fs.existsSync(path.join(narrationSrc, "manifest.json"))) {
    console.warn(`[render-episode] no ${path.relative(root, narrationSrc)}/manifest.json: rendering with estimated timing and no audio`);
    return;
  }
  fs.mkdirSync(path.dirname(narrationLink), { recursive: true });
  fs.rmSync(narrationLink, { recursive: true, force: true });
  fs.symlinkSync(path.relative(path.dirname(narrationLink), narrationSrc), narrationLink, "dir");
  console.log(`[render-episode] public/narration/${series}/${episode}/${lang} -> ${path.relative(root, narrationSrc)}`);
};

const run = (cmd: string, cmdArgs: string[]): void => {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

linkNarration();
if (args.includes("--link-only")) process.exit(0);

run("npx", ["tsx", "scripts/bible.ts"]);

const epShort = episode.split("-")[0];
if (still !== undefined) {
  const out = opt("out", path.join("out", `${epShort}_stills`, `${epShort}_${lang}_f${String(still).padStart(5, "0")}.png`))!;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  run("npx", ["remotion", "still", "src/index.ts", id, out, `--frame=${still}`, ...rest]);
} else {
  const out = opt("out", path.join("out", series, episode, lang, `${epShort}_${lang}.mp4`))!;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  run("npx", ["remotion", "render", "src/index.ts", id, out, "--codec=h264", "--audio-codec=aac", ...rest]);
}
