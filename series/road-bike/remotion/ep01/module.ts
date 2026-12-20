// Ep01's entry for the review scripts (shared/episodeModule.ts). Ep01.tsx reads TAIL_S from here, so they cannot drift.
import type { CaptionLayout } from "../../../../shared/Captions";
import type { EpisodeModule } from "../../../../shared/episodeModule";
import { buildChoreo, FPS } from "./choreo";
import { beatScript, cardText, episode } from "./episode";

/** Ep01 is published with a 3 s closer: pinned here so a later brand.yaml `end_hold_s` change (5 s from 2026-12-19) cannot alter a re-render. */
export const EP01_END_HOLD_S = 3.0;

/** Seconds after the last word: 1 s of last frame + the closer hold (slow push-in). */
export const TAIL_S = 1.0 + EP01_END_HOLD_S;

/** Ep01 is published with one-line captions (1-3 words, centred at 72%): pinned so the bible's 2-line captions (from Ep03) cannot alter a re-render. */
export const CAPTIONS: CaptionLayout = { lines: 1, maxWords: 3, maxChars: 20, positionY: 0.72, anchor: "center" };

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
