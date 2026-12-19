// Render an episode with its real narration.
//
//   npm run render:ep -- [options]
//     --id=RoadBike-Ep01                  composition id (default)
//     --series=road-bike --episode=ep01-build-a-road-bike --lang=en      (defaults)
//     --still=300                         render one frame (storyboard) to out/<episode>_storyboard/ instead of the video
//     --out=path.mp4|png                  output file (default out/<series>/<episode>/<lang>/<ep01>_<lang>.mp4)
//     --concurrency=3                     passed to remotion
//     --rough-cut                         rough cut: scale 0.5 (540x960), full 30 fps, x264 veryfast, name suffix _roughcut,
//                                         audio loudness-normalised to -14 LUFS (ffmpeg loudnorm, video stream copied)
//     --no-pace                           skip the pacing step (see below) and use whatever paced_manifest.json is already there
//     --beats=id1,id2                     render only those beats' frame ranges (timing from the narration manifest, as the
//                                         composition computes it). One file per beat: <ep>_<lang>[_roughcut]_beat_<id>.mp4
//     ...anything else is passed to `remotion render` / `remotion still` unchanged
//
// Pacing: before linking, this script runs `python3 pipeline/pace.py series/<series>/episodes/<episode> --lang=<lang>` (needs numpy + pyyaml, no
// TTS): it inserts silence after sentences and beats (bible `pacing:`, per-beat `pause_after_ms` in episode.yaml) and writes
// out/.../<lang>/paced/<beat>.wav + paced_manifest.json. The composition prefers paced_manifest.json and falls back to manifest.json.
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
const known = new Set(["id", "series", "episode", "lang", "still", "out", "link-only", "rough-cut", "beats", "no-pace"]);
const rest = args.filter((a) => {
  const m = /^--([a-z-]+)(=|$)/.exec(a);
  return !(m && known.has(m[1]));
});

const series = opt("series", "road-bike")!;
const episode = opt("episode", "ep01-build-a-road-bike")!;
const lang = opt("lang", "en")!;
const id = opt("id", "RoadBike-Ep01")!;
const still = opt("still");
const roughCut = args.includes("--rough-cut");
const beats = opt("beats")?.split(",").filter(Boolean);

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

/** Two-pass loudnorm filter for `file`: pass 1 measures, the returned filter applies a linear gain to -14 LUFS / TP -1.5. */
const loudnorm2 = (file: string): string => {
  const base = "loudnorm=I=-14:TP=-1.5:LRA=11";
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", `${base}:print_format=json`, "-f", "null", "-"], { cwd: root, encoding: "utf8" });
  const m = /\{[^{}]*"input_i"[^{}]*\}/.exec(r.stderr ?? "");
  if (!m) throw new Error(`loudnorm pass 1 failed for ${file}`);
  const j = JSON.parse(m[0]) as Record<string, string>;
  return `${base}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
};
const run = (cmd: string, cmdArgs: string[]): void => {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

/** Pacing step (pipeline/pace.py): breathing room added to the narration without re-running the TTS. */
const pace = (): void => {
  if (args.includes("--no-pace")) return;
  if (!fs.existsSync(path.join(narrationSrc, "manifest.json"))) return;
  run("python3", ["pipeline/pace.py", path.join("series", series, "episodes", episode), `--lang=${lang}`]);
};

pace();
linkNarration();
if (args.includes("--link-only")) process.exit(0);

run("npx", ["tsx", "scripts/bible.ts"]);

const epShort = episode.split("-")[0];
if (still !== undefined) {
  const out = opt("out", path.join("out", `${epShort}_storyboard`, `${epShort}_${lang}_f${String(still).padStart(5, "0")}.png`))!;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  run("npx", ["remotion", "still", "src/index.ts", id, out, `--frame=${still}`, ...rest]);
} else {
  const suffix = roughCut ? "_roughcut" : "";
  const out = opt("out", path.join("out", series, episode, lang, `${epShort}_${lang}${suffix}.mp4`))!;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  const roughCutArgs = roughCut ? ["--scale=0.5", "--x264-preset=veryfast"] : [];
  const render = (to: string, extra: string[]): void => {
    const target = roughCut ? to.replace(/\.mp4$/, ".raw.mp4") : to;
    run("npx", ["remotion", "render", "src/index.ts", id, target, "--codec=h264", "--audio-codec=aac", ...roughCutArgs, ...extra, ...rest]);
    if (roughCut) {
      // loudness to -14 LUFS, two-pass linear loudnorm (single-pass dynamic mode landed at about -14.7), video copied
      run("ffmpeg", ["-y", "-loglevel", "error", "-i", target, "-c:v", "copy", "-af", loudnorm2(target), "-ar", "48000", "-c:a", "aac", "-b:a", "192k", to]);
      fs.rmSync(path.join(root, target), { force: true });
    }
  };
  if (beats) {
    // Beat frame ranges: the same timing the composition derives from the manifest (shared/narration.tsx buildTiming).
    const { buildTiming } = await import("./beat-timing");
    const { loadEpisodeModule } = await import("../shared/episodeModule");
    const mod = await loadEpisodeModule(`${series}/${episode.split("-")[0]}`);
    const timing = buildTiming(path.join(narrationSrc, "manifest.json"), mod);
    for (const b of beats) {
      const bt = timing.beats.find((x) => x.id === b);
      if (!bt) throw new Error(`unknown beat "${b}"; have: ${timing.beats.map((x) => x.id).join(", ")}`);
      const to = out.replace(/\.mp4$/, `_beat_${b}.mp4`);
      console.log(`[render-episode] beat ${b}: frames ${bt.startFrame}-${bt.endFrame - 1}`);
      render(to, [`--frames=${bt.startFrame}-${bt.endFrame - 1}`]);
    }
  } else {
    render(out, []);
  }
}
