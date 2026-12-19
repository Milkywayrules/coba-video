// What every episode folder exports from `module.ts`, so the review scripts work for any episode:
// scripts/beat-timing.ts, scripts/choreo-report.ts, scripts/render-episode.ts --beats. Pass `--ep=<series>/<epNN>`.
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { BeatScript } from "./narration";
// The build options are Ep01's today (Ep02 reuses them); each episode has its own `Choreo` (frame state differs), the review scripts only need `ReviewChoreo`.
import type { BuildOptions, Choreo } from "../series/road-bike/remotion/ep01/choreo";

/** The build options the review scripts pass: Ep01's, with the card types widened (Ep02 has recap cards). */
export type ReviewBuildOptions = Omit<BuildOptions, "cards"> & { cards: Record<string, { type: "title" | "stat" | "alert" | "recap"; text: string }[]> };

/** The part of an episode's choreography the review scripts (choreo-report, render-episode --beats) use. */
export type ReviewChoreo = Pick<Choreo, "callouts" | "cameraPlan" | "cameraOrbit" | "calloutAnchor"> & {
  /** Spec tags and recap cards (`variant` is the card type; a recap card has its items in `text`, split on "|"). */
  cards: { variant: string; text: string; start: number; end: number }[];
};

export interface EpisodeModuleBeat {
  id: string;
  cards?: { type: "title" | "stat" | "alert" | "recap"; text: { en: string } }[];
  callouts?: { part: string; text: { en: string } }[];
}

export interface EpisodeModule {
  series: string;            // folder under series/, e.g. road-bike
  slug: string;              // episode folder, e.g. ep01-build-a-road-bike
  compositionId: string;     // Remotion composition id, e.g. RoadBike-Ep01
  fps: number;
  tailS: number;             // seconds after the last word (same constant the composition uses)
  episode: { beats: EpisodeModuleBeat[] };
  beatScript: (lang: "en") => BeatScript[];
  cardText: (s: string) => string;
  buildChoreo(o: ReviewBuildOptions): ReviewChoreo; // method syntax: bivariant, so Ep01 (narrower card types) and Ep02 (recap cards) both fit
}

const root = path.resolve(import.meta.dirname, "..");

/** "road-bike/ep02" -> series/road-bike/remotion/ep02/module.ts */
export const loadEpisodeModule = async (ep: string): Promise<EpisodeModule> => {
  const [series, epNN] = ep.split("/");
  if (!series || !/^ep\d{2}$/.test(epNN ?? "")) throw new Error(`--ep must look like road-bike/ep02, got "${ep}"`);
  const file = path.join(root, "series", series, "remotion", epNN, "module.ts");
  const mod = (await import(pathToFileURL(file).href)) as { episodeModule?: EpisodeModule };
  if (!mod.episodeModule) throw new Error(`${file} does not export episodeModule`);
  return mod.episodeModule;
};

/** --ep=<series>/<epNN> from argv, default road-bike/ep01 */
export const epArg = (argv = process.argv): string => argv.find((a) => a.startsWith("--ep="))?.slice(5) ?? "road-bike/ep01";
