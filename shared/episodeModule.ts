// What every episode folder exports from `module.ts`, so the review scripts work for any episode:
// scripts/beat-timing.ts, scripts/choreo-report.ts, scripts/render-episode.ts --beats. Pass `--ep=<series>/<epNN>`.
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { BeatScript } from "./narration";
import type { OrbitParams } from "./camera";
import type { BuildOptions, CalloutSpec, CameraMove, CardKind, CardSpec } from "./choreoTypes";

/** The part of an episode's choreography the review scripts (choreo-report, choreo-golden, regress-stills, render-episode --beats) use. Each episode's own `Choreo` has more (frame state). */
export interface ReviewChoreo {
  cards: CardSpec[];
  callouts: CalloutSpec[];
  cameraPlan: (width: number, height: number) => CameraMove[];
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  /** Where a callout anchor is on screen at frame `f`, and the radius of the ring drawn around it (px). */
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
}

export interface EpisodeModuleBeat {
  id: string;
  cards?: { type: CardKind; text: { en: string } }[];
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
  buildChoreo: (o: BuildOptions) => ReviewChoreo;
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
