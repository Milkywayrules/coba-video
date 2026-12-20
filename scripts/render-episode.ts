// Render an episode with its real narration.
//
//   npm run render:ep -- --ep=<series>/<epNN> [options]        e.g. --ep=road-bike/ep02 (the full slug road-bike/ep02-the-click works too)
//     --ep=road-bike/ep02                 REQUIRED. Series, episode folder and composition id come from the episode's module.ts (scripts/lib/episodeArgs.ts)
//     --lang=en                           narration language (default en)
//     --dry-run                           print what would run (composition id, narration folders, output files) and stop: nothing is paced, linked or rendered
//     --still=300                         render one frame (storyboard) to out/<epNN>_storyboard/ instead of the video
//     --out=path.mp4|png                  output file (default out/<series>/<episode>/<lang>/<epNN>_<lang>.mp4)
//     --concurrency=3                     passed to remotion
//     --rough-cut                         rough cut: scale 0.5 (540x960), full 30 fps, x264 veryfast, name suffix _roughcut,
//                                         audio loudness-normalised to -14 LUFS (ffmpeg loudnorm, video stream copied)
//     --no-pace                           skip the pacing step (see below) and use whatever paced_manifest.json is already there
//     --link-only                         pace + link the narration, then stop (npm run link:narration -- --ep=...)
//     --beats=id1,id2                     render only those beats' frame ranges (timing from the narration manifest, as the
//                                         composition computes it). One file per beat: <epNN>_<lang>[_roughcut]_beat_<id>.mp4
//     ...anything else is passed to `remotion render` / `remotion still` unchanged
//   Deprecated for one release (warn, then work as before): --series=road-bike --episode=ep02-the-click [--id=RoadBike-Ep02]  ->  use --ep=road-bike/ep02.
//   Unlike before, there is no Ep01 default: without --ep (or the old --series and --episode) the script stops with the list of episodes.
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
import { argValue, availableEpisodes, beatOut, defaultStillOut, defaultVideoOut, deliverableName, EpisodeArgError, hasFlag, langArg, resolveEpisode, type ResolvedEpisode } from "./lib/episodeArgs";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (name: string, fallback?: string): string | undefined => argValue(args, name) ?? fallback;
const known = new Set(["ep", "lang", "still", "out", "link-only", "rough-cut", "beats", "no-pace", "dry-run", "id", "series", "episode"]);
const rest = args.filter((a) => {
  const m = /^--([a-z-]+)(=|$)/.exec(a);
  return !(m && known.has(m[1]));
});

/** The episode: `--ep=`, or the deprecated `--series=` + `--episode=` (+ `--id=`). Never a default. Exits 2 with a helpful message when it cannot tell. */
const pick = async (): Promise<{ e: ResolvedEpisode; id: string }> => {
  try {
    const legacy = ["series", "episode", "id"].filter((n) => opt(n) !== undefined);
    const ep = opt("ep");
    if (ep !== undefined && legacy.length) throw new EpisodeArgError(`use --ep=${ep} alone: the old flags (${legacy.map((n) => `--${n}`).join(", ")}) are deprecated aliases of it`);
    if (ep !== undefined) {
      const e = await resolveEpisode(ep, langArg(args));
      return { e, id: e.compositionId };
    }
    if (!legacy.length) throw new EpisodeArgError(`--ep=<series>/<epNN> is required, e.g. --ep=road-bike/ep02 (there is no default episode). Have episodes: ${availableEpisodes().join(", ")}`);
    const series = opt("series");
    const episode = opt("episode");
    if (!series || !episode) throw new EpisodeArgError(`the old flags need both --series and --episode (and there is no Ep01 default any more); use --ep=<series>/<epNN> instead`);
    const e = await resolveEpisode(`${series}/${episode}`, langArg(args));
    const id = opt("id") ?? e.compositionId;
    console.warn(`[render-episode] DEPRECATED: --series=${series} --episode=${episode}${opt("id") ? ` --id=${id}` : ""}  ->  use --ep=${e.ep}${id !== e.compositionId ? ` (composition ${e.compositionId}; --id=${id} is used for now)` : ""}`);
    return { e, id };
  } catch (err) {
    if (!(err instanceof EpisodeArgError)) throw err;
    console.error(`error: ${err.message}`);
    process.exit(2);
  }
};
const { e, id } = await pick();
const { series, slug: episode, lang, narrationSrc, narrationLink } = e;
const still = opt("still");
const roughCut = hasFlag(args, "rough-cut");
const beats = still === undefined ? opt("beats")?.split(",").filter(Boolean) : undefined; // --still wins over --beats, as before (the beats branch only runs for videos)
if (beats) {
  const have = e.mod.episode.beats.map((b) => b.id);
  const bad = beats.filter((b) => !have.includes(b));
  if (bad.length) {
    console.error(`error: unknown beat(s) ${bad.map((b) => `"${b}"`).join(", ")} for ${e.ep}; have: ${have.join(", ")}`);
    process.exit(2);
  }
}

// Where the output goes (repo-relative), like the three-flag version did: out/<series>/<episode>/<lang>/<epNN>_<lang>[_roughcut].mp4, stills in out/<epNN>_storyboard/.
const out = opt("out") ?? (still !== undefined ? defaultStillOut(e, still) : defaultVideoOut(e, roughCut));
const paceCmd = ["python3", "pipeline/pace.py", path.join("series", series, "episodes", episode), `--lang=${lang}`];
const bibleCmd = ["npx", "tsx", "scripts/bible.ts"];
const remotionCmd = (target: string, extra: string[]): string[] =>
  still !== undefined
    ? ["npx", "remotion", "still", "src/index.ts", id, target, `--frame=${still}`, ...rest]
    : ["npx", "remotion", "render", "src/index.ts", id, target, "--codec=h264", "--audio-codec=aac", ...(roughCut ? ["--scale=0.5", "--x264-preset=veryfast"] : []), ...extra, ...rest];

if (hasFlag(args, "dry-run")) {
  const rel = (p: string): string => path.relative(root, p);
  const has = fs.existsSync(path.join(narrationSrc, "manifest.json"));
  const deliver = still === undefined ? deliverableName(e, roughCut ? "roughcut" : "final") : undefined;
  console.log(`[render-episode] dry run: nothing is paced, linked, rendered or written`);
  console.log(`  episode       ${e.ep}  (${episode})`);
  console.log(`  composition   ${id}`);
  console.log(`  language      ${lang}`);
  console.log(`  narration     ${rel(narrationSrc)}  (manifest.json ${has ? "present" : "MISSING: it would render with estimated timing and no audio"})`);
  console.log(`  link          ${rel(narrationLink)} -> ${rel(narrationSrc)}`);
  console.log(`  output        ${beats ? beats.map((b) => beatOut(out, b)).join("\n                ") : out}`);
  if (deliver) console.log(`  deliverable   ${deliver}   (rename the reviewed file to this; bump vNNN, never overwrite)`);
  if (!hasFlag(args, "no-pace") && has) console.log(`  pace          ${paceCmd.join(" ")}`);
  console.log(`  render        ${remotionCmd(beats ? beatOut(out, beats[0]) : out, beats ? ["--frames=<beat frames>"] : []).join(" ")}`);
  process.exit(0);
}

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

/**
 * Peak limiter in front of the loudness pass: the narration beats are peak-normalised to about -0.2 dBFS at about -14.5 LUFS, so the
 * +0.5 dB to -14 LUFS has no room under TP -1.5 and linear loudnorm falls back to dynamic mode (Ep03 rough cut: +2.1 dBTP). A -3 dBFS
 * ceiling (0.708) only touches the transients (loudness moves < 0.1 LU) and leaves the linear gain its headroom.
 */
const PEAK_LIMIT = "alimiter=limit=0.708:attack=2:release=50:level=0";
/** Two-pass loudnorm filter for `file`: pass 1 measures (after the limiter), the returned chain applies a linear gain to -14 LUFS / TP -1.5. */
const loudnorm2 = (file: string): string => {
  const base = "loudnorm=I=-14:TP=-1.5:LRA=11";
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", `${PEAK_LIMIT},${base}:print_format=json`, "-f", "null", "-"], { cwd: root, encoding: "utf8" });
  const m = /\{[^{}]*"input_i"[^{}]*\}/.exec(r.stderr ?? "");
  if (!m) throw new Error(`loudnorm pass 1 failed for ${file}`);
  const j = JSON.parse(m[0]) as Record<string, string>;
  return `${PEAK_LIMIT},${base}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
};
const run = (cmd: string, cmdArgs: string[]): void => {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

/** Pacing step (pipeline/pace.py): breathing room added to the narration without re-running the TTS. */
const pace = (): void => {
  if (hasFlag(args, "no-pace")) return;
  if (!fs.existsSync(path.join(narrationSrc, "manifest.json"))) return;
  run(paceCmd[0], paceCmd.slice(1));
};

pace();
linkNarration();
if (hasFlag(args, "link-only")) process.exit(0);

run(bibleCmd[0], bibleCmd.slice(1));

fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
if (still !== undefined) {
  const [cmd, ...a] = remotionCmd(out, []);
  run(cmd, a);
} else {
  const render = (to: string, extra: string[]): void => {
    const target = roughCut ? to.replace(/\.mp4$/, ".raw.mp4") : to;
    const [cmd, ...a] = remotionCmd(target, extra);
    run(cmd, a);
    if (roughCut) {
      // loudness to -14 LUFS, two-pass linear loudnorm (single-pass dynamic mode landed at about -14.7), video copied
      run("ffmpeg", ["-y", "-loglevel", "error", "-i", target, "-c:v", "copy", "-af", loudnorm2(target), "-ar", "48000", "-c:a", "aac", "-b:a", "192k", to]);
      fs.rmSync(path.join(root, target), { force: true });
    }
  };
  if (beats) {
    // Beat frame ranges: the same timing the composition derives from the manifest (shared/narration.tsx buildTiming).
    const { buildTiming } = await import("./beat-timing");
    const timing = buildTiming(path.join(narrationSrc, "manifest.json"), e.mod);
    for (const b of beats) {
      const bt = timing.beats.find((x) => x.id === b);
      if (!bt) throw new Error(`unknown beat "${b}"; have: ${timing.beats.map((x) => x.id).join(", ")}`);
      const to = beatOut(out, b);
      console.log(`[render-episode] beat ${b}: frames ${bt.startFrame}-${bt.endFrame - 1}`);
      render(to, [`--frames=${bt.startFrame}-${bt.endFrame - 1}`]);
    }
  } else {
    render(out, []);
  }
}
