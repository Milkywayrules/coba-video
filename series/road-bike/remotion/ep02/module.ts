// Ep02's entry for the review scripts (shared/episodeModule.ts). Ep02.tsx reads TAIL_S from here, so they cannot drift.
import type { EpisodeModule } from "../../../../shared/episodeModule";
import { buildChoreo, FPS } from "./choreo";
import { beatScript, cardText, episode } from "./episode";

/** Ep02 is approved with a 5 s closer: pinned here so a later brand.yaml `end_hold_s` change cannot alter a re-render. */
export const EP02_END_HOLD_S = 5.0;
/** Seconds after the last word: 1 s of last frame + the end hold. */
export const TAIL_S = 1.0 + EP02_END_HOLD_S;

export const episodeModule: EpisodeModule = {
  series: "road-bike",
  slug: "ep02-the-click",
  compositionId: "RoadBike-Ep02",
  fps: FPS,
  tailS: TAIL_S,
  episode,
  beatScript,
  cardText,
  buildChoreo,
};
