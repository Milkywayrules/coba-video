// Ep01's entry for the review scripts (shared/episodeModule.ts). Ep01.tsx reads TAIL_S from here, so they cannot drift.
import { BRAND_END_HOLD_S } from "../../../../shared/brand";
import type { EpisodeModule } from "../../../../shared/episodeModule";
import { buildChoreo, FPS } from "./choreo";
import { beatScript, cardText, episode } from "./episode";

/** Seconds after the last word: 1 s of last frame + the brand end hold (slow push-in, the closer; brand.yaml `end_hold_s`). */
export const TAIL_S = 1.0 + BRAND_END_HOLD_S;

export const episodeModule: EpisodeModule = {
  series: "road-bike",
  slug: "ep01-build-a-road-bike",
  compositionId: "RoadBike-Ep01",
  fps: FPS,
  tailS: TAIL_S,
  episode,
  beatScript,
  cardText,
  buildChoreo,
};
