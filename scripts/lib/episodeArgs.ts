// One parser for "which episode does this script work on", used by every script that takes an episode:
//   --ep=<series>/<epNN>          e.g. road-bike/ep02   (the full slug road-bike/ep02-the-click works too)
//   --lang=<code>                 narration language (default en)
// It resolves the series, the episode slug, the Remotion composition id (from the episode's `module.ts`, the same module the golden and the regression
// gate use; never guessed from a name), the narration folders and the default output paths. A missing or unknown --ep is an error that lists the episodes
// that exist: there is no default episode, so a script can never silently work on Ep01.
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { loadEpisodeModule, type EpisodeModule } from "../../shared/episodeModule";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");

/** A bad or missing argument: the message is meant to be printed as is (see `episodeFromArgv`). */
export class EpisodeArgError extends Error {}

/** Everything a script needs to know about one episode in one language. Absolute paths unless the name says `Rel`. */
export interface ResolvedEpisode {
  /** Canonical "<series>/<epNN>", e.g. road-bike/ep02 (the key of tests/golden/<ep>.json). */
  ep: string;
  series: string;
  /** "ep02" */
  epNN: string;
  /** Episode folder name, e.g. ep02-the-click. */
  slug: string;
  lang: string;
  /** Remotion composition id from the episode module, e.g. RoadBike-Ep02. */
  compositionId: string;
  mod: EpisodeModule;
  /** series/<series>/episodes/<slug>: episode.yaml, publish.md, fixtures/. */
  episodeDir: string;
  /** out/<series>/<slug>/<lang>: what the voice pipeline writes (manifest.json, paced_manifest.json, beats/, paced/). */
  narrationSrc: string;
  /** public/narration/<series>/<slug>/<lang>: the symlink to `narrationSrc` that staticFile() reads. */
  narrationLink: string;
  /** The same folder as staticFile() sees it: the composition's `narrationDir` prop, "narration/<series>/<slug>/<lang>". */
  narrationDirProp: string;
}

// ---- argv helpers (shared by the scripts, so every `--name=value` is read the same way) ------------------------------------------------------------
/** Value of `--name=value`, or undefined. The last occurrence wins. */
export const argValue = (argv: string[], name: string): string | undefined => {
  const hit = argv.filter((a) => a.startsWith(`--${name}=`)).pop();
  return hit === undefined ? undefined : hit.slice(name.length + 3);
};
export const hasFlag = (argv: string[], name: string): boolean => argv.includes(`--${name}`);

// ---- what exists --------------------------------------------------------------------------------------------------------------------------------
const listDirs = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : []);

/** Every episode that has a `module.ts`, as "<series>/<epNN>". */
export const availableEpisodes = (): string[] =>
  listDirs(path.join(repoRoot, "series")).flatMap((s) =>
    listDirs(path.join(repoRoot, "series", s, "remotion"))
      .filter((e) => /^ep\d{2}$/.test(e) && fs.existsSync(path.join(repoRoot, "series", s, "remotion", e, "module.ts")))
      .map((e) => `${s}/${e}`),
  );

const have = (): string => {
  const eps = availableEpisodes();
  return eps.length ? `episodes: ${eps.join(", ")}` : "no episodes found under series/*/remotion/ep??/module.ts";
};

const SPEC = /^([a-z0-9][a-z0-9-]*)\/(ep\d{2})(?:-([a-z0-9][a-z0-9-]*))?$/;

/** Resolve "road-bike/ep02" or "road-bike/ep02-the-click" (+ language) against the repo. Throws `EpisodeArgError` with a helpful message. */
export const resolveEpisode = async (spec: string, lang = "en"): Promise<ResolvedEpisode> => {
  const m = SPEC.exec(spec);
  if (!m) throw new EpisodeArgError(`--ep must look like <series>/<epNN>, e.g. road-bike/ep02 (or the full slug road-bike/ep02-the-click); got "${spec}". Have ${have()}`);
  const [, series, epNN, slugTail] = m;
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(lang)) throw new EpisodeArgError(`--lang must be a language code like en, got "${lang}"`);
  if (!fs.existsSync(path.join(repoRoot, "series", series))) throw new EpisodeArgError(`unknown series "${series}". Have ${have()}`);
  const moduleFile = path.join(repoRoot, "series", series, "remotion", epNN, "module.ts");
  if (!fs.existsSync(moduleFile)) throw new EpisodeArgError(`no episode "${series}/${epNN}" (${path.relative(repoRoot, moduleFile)} is missing). Have ${have()}`);
  const mod = await loadEpisodeModule(`${series}/${epNN}`);
  if (mod.series !== series) throw new EpisodeArgError(`${path.relative(repoRoot, moduleFile)} says series "${mod.series}", not "${series}"`);
  if (slugTail !== undefined && mod.slug !== `${epNN}-${slugTail}`) throw new EpisodeArgError(`"${spec}" does not match the episode folder name "${mod.slug}" (use --ep=${series}/${epNN})`);
  const episodeDir = path.join(repoRoot, "series", series, "episodes", mod.slug);
  if (!fs.existsSync(path.join(episodeDir, "episode.yaml"))) throw new EpisodeArgError(`${path.relative(repoRoot, episodeDir)}/episode.yaml is missing (episode module ${path.relative(repoRoot, moduleFile)} points at it)`);
  return {
    ep: `${series}/${epNN}`,
    series,
    epNN,
    slug: mod.slug,
    lang,
    compositionId: mod.compositionId,
    mod,
    episodeDir,
    narrationSrc: path.join(repoRoot, "out", series, mod.slug, lang),
    narrationLink: path.join(repoRoot, "public", "narration", series, mod.slug, lang),
    narrationDirProp: `narration/${series}/${mod.slug}/${lang}`,
  };
};

/** The `--lang` of argv (default en). */
export const langArg = (argv = process.argv.slice(2)): string => argValue(argv, "lang") ?? "en";

/** Run an argv-level resolver the way a script wants it: print the problem and exit 2 instead of a stack trace. */
const orExit = async <T>(f: () => Promise<T>): Promise<T> => {
  try {
    return await f();
  } catch (e) {
    if (!(e instanceof EpisodeArgError)) throw e;
    console.error(`error: ${e.message}`);
    process.exit(2);
  }
};

/** The one episode named by `--ep=` (+ `--lang=`) in argv. No `--ep` is an error (exit 2), never a default. */
export const episodeFromArgv = (argv = process.argv.slice(2)): Promise<ResolvedEpisode> =>
  orExit(async () => {
    const spec = argValue(argv, "ep");
    if (!spec) throw new EpisodeArgError(`--ep=<series>/<epNN> is required, e.g. --ep=road-bike/ep02. Have ${have()}`);
    return resolveEpisode(spec, langArg(argv));
  });

/** Every episode named by a `--ep=` in argv (the gates take several, or `--all`); empty when there is none. */
export const episodesFromArgv = (argv = process.argv.slice(2)): Promise<ResolvedEpisode[]> =>
  orExit(async () => {
    const specs = argv.filter((a) => a.startsWith("--ep=")).map((a) => a.slice(5));
    const out: ResolvedEpisode[] = [];
    for (const s of specs) out.push(await resolveEpisode(s, langArg(argv)));
    return out;
  });

// ---- output paths -------------------------------------------------------------------------------------------------------------------------------
/** Default video: out/<series>/<slug>/<lang>/<epNN>_<lang>[_roughcut].mp4 (repo-relative). Deliverable names with a version are made by hand after a review. */
export const defaultVideoOut = (e: ResolvedEpisode, roughCut = false): string => path.join("out", e.series, e.slug, e.lang, `${e.epNN}_${e.lang}${roughCut ? "_roughcut" : ""}.mp4`);

/** Default still of `--still=<frame>`: out/<epNN>_storyboard/<epNN>_<lang>_f<5 digits>.png (repo-relative). */
export const defaultStillOut = (e: ResolvedEpisode, frame: number | string): string => path.join("out", `${e.epNN}_storyboard`, `${e.epNN}_${e.lang}_f${String(frame).padStart(5, "0")}.png`);

/** File of one beat next to `video`: <name>_beat_<id>.mp4. */
export const beatOut = (video: string, beatId: string): string => video.replace(/\.mp4$/, `_beat_${beatId}.mp4`);

/** Studio deliverable name for a rough cut / final, e.g. 001-02_road-bike_en_roughcut_vNNN.mp4 (CLAUDE.md "Versioning"); undefined if the bible has no series number. */
export const deliverableName = (e: ResolvedEpisode, kind: string, ext = "mp4"): string | undefined => {
  const file = path.join(repoRoot, "series", e.series, "bible", "series.yaml");
  const n = (parseYaml(fs.readFileSync(file, "utf8")) as { number?: string | number } | null)?.number;
  return n === undefined ? undefined : `${String(n).padStart(3, "0")}-${e.epNN.replace(/^ep/, "")}_${e.series}_${e.lang}_${kind}_vNNN.${ext}`;
};
