// Ep04's entry for the review scripts (shared/episodeModule.ts). Ep04.tsx reads TAIL_S from here, so they cannot drift.
// Ep04 is not approved yet, so nothing is pinned: the look is the CURRENT bible and the closer hold follows brand.yaml.
// When the episode is approved, pin the closer hold here like Ep01/Ep02 do (EP0N_END_HOLD_S), so a later brand change cannot alter a re-render.
import { BRAND_END_HOLD_S } from "../../../../shared/brand";
import type { EpisodeModule } from "../../../../shared/episodeModule";
import { buildChoreo, FPS } from "./choreo";
import { beatScript, cardText, episode } from "./episode";

/** Seconds of brand closer at the end (brand.yaml `end_hold_s`; scripts/episode-context.ts `pinnedEndHoldS` reads this export). */
export const EP04_END_HOLD_S = BRAND_END_HOLD_S;
/** Seconds after the last word: 1 s of last frame + the end hold. */
export const TAIL_S = 1.0 + EP04_END_HOLD_S;

export const episodeModule: EpisodeModule = {
  series: "road-bike",
  slug: "ep04-the-gear-math",
  compositionId: "RoadBike-Ep04",
  fps: FPS,
  tailS: TAIL_S,
  episode,
  beatScript,
  cardText,
  buildChoreo,
};
