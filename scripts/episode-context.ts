// Shared by the no-render check scripts (choreo-report, choreo-golden, regress-stills): load an episode's module, timing (from a narration manifest
// folder), bible and build its choreography exactly like the composition does (see Ep0N.tsx `choreoFor`).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadBible } from "../shared";
import { loadEpisodeModule, type EpisodeModule, type ReviewChoreo } from "../shared/episodeModule";
import type { EpisodeTiming } from "../shared/narration";
import { buildTiming } from "./beat-timing";

export const repoRoot = path.resolve(import.meta.dirname, "..");

export interface EpisodeContext {
  mod: EpisodeModule;
  timing: EpisodeTiming;
  bible: ReturnType<typeof loadBible>;
  /** The choreography. Typed as the review subset; the real object also has `frame()` and the rest of the episode's own `Choreo`. */
  ch: ReviewChoreo;
}

/**
 * `manifestPath(mod)`: a `manifest.json` path; a `paced_manifest.json` next to it wins (see beat-timing.ts), so a folder holding only the paced manifest
 * works too. `endHoldS`: seconds of brand closer at the end (the composition passes the episode's pinned hold).
 */
export const loadEpisodeContext = async (ep: string, manifestPath: (mod: EpisodeModule) => string, endHoldS: number): Promise<EpisodeContext> => {
  const mod = await loadEpisodeModule(ep);
  const timing = buildTiming(manifestPath(mod), mod);
  const bibleJson = JSON.parse(fs.readFileSync(path.join(repoRoot, "series", mod.series, "remotion/bible.generated.json"), "utf8"));
  const bible = loadBible(bibleJson, "bible");
  const cards = Object.fromEntries(mod.episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: mod.cardText(c.text.en) }))]));
  const callouts = Object.fromEntries(mod.episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, mod.cardText(c.text.en)]))]));
  const ch = mod.buildChoreo({ timing, bible, cards, callouts, endHoldS });
  return { mod, timing, bible, ch };
};

/** The closer hold the episode pins in its module.ts (`EP0N_END_HOLD_S`), i.e. what its composition passes to buildChoreo. */
export const pinnedEndHoldS = async (ep: string): Promise<number> => {
  const [series, epNN] = ep.split("/");
  const file = path.join(repoRoot, "series", series, "remotion", epNN, "module.ts");
  const m = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  const key = Object.keys(m).find((k) => /^EP\d+_END_HOLD_S$/.test(k));
  const v = key ? m[key] : undefined;
  if (typeof v !== "number") throw new Error(`${file} does not export EP0N_END_HOLD_S`);
  return v;
};

/** Episode folder (series/<s>/episodes/<slug>) of a module. */
export const episodeDir = (mod: EpisodeModule): string => path.join(repoRoot, "series", mod.series, "episodes", mod.slug);
/** Committed timing input: `series/<s>/episodes/<slug>/fixtures/paced_manifest.json` (copy of out/.../en/paced_manifest.json). */
export const fixturePaced = (mod: EpisodeModule): string => path.join(episodeDir(mod), "fixtures", "paced_manifest.json");
/** The `manifest.json` path to hand to `buildTiming`: it only looks for the paced manifest next to it, which is the fixture. */
export const fixtureManifest = (mod: EpisodeModule): string => path.join(path.dirname(fixturePaced(mod)), "manifest.json");

/** Every episode that has a committed timing fixture, as "<series>/<epNN>" (the episodes the regression gates cover). */
export const episodesWithFixture = async (): Promise<string[]> => {
  const out: string[] = [];
  for (const s of fs.readdirSync(path.join(repoRoot, "series")).sort()) {
    const rem = path.join(repoRoot, "series", s, "remotion");
    if (!fs.existsSync(rem)) continue;
    for (const e of fs.readdirSync(rem).sort()) {
      if (!/^ep\d{2}$/.test(e) || !fs.existsSync(path.join(rem, e, "module.ts"))) continue;
      const mod = await loadEpisodeModule(`${s}/${e}`);
      if (fs.existsSync(fixturePaced(mod))) out.push(`${s}/${e}`);
    }
  }
  return out;
};
