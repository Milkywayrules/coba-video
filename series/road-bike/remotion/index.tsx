import type { SeriesComposition } from "../../../shared/series";
import { HERO_ID, Hero } from "./Hero";
import { PARTS_SHEET_ID, PARTS_SHEET_SIZE, RoadBikePartsSheet } from "./PartsSheet";
import { EP01_FPS, EP01_ID, EP01_NARRATION_DIR, Ep01, ep01Metadata } from "./ep01/Ep01";
import { EP02_FPS, EP02_ID, EP02_NARRATION_DIR, Ep02, ep02Metadata } from "./ep02/Ep02";

export const compositions: SeriesComposition[] = [
  {
    // One still of the whole solid bike for design reviews (frame paint, materials).
    id: HERO_ID,
    component: Hero,
    width: 1080,
    height: 1920,
    fps: 30,
    durationInFrames: 30,
  },
  {
    // Episode 1, English. Length and timing come from the narration manifest (calculateMetadata); 90 s is only the placeholder.
    id: EP01_ID,
    component: Ep01,
    width: 1080,
    height: 1920,
    fps: EP01_FPS,
    durationInFrames: 90 * EP01_FPS,
    defaultProps: { narrationDir: EP01_NARRATION_DIR },
    calculateMetadata: ep01Metadata,
  },
  {
    // Episode 2 ("The click"), English. Length and timing come from the narration manifest (calculateMetadata); 115 s is only the placeholder.
    id: EP02_ID,
    component: Ep02,
    width: 1080,
    height: 1920,
    fps: EP02_FPS,
    durationInFrames: 115 * EP02_FPS,
    defaultProps: { narrationDir: EP02_NARRATION_DIR },
    calculateMetadata: ep02Metadata,
  },
  {
    // Asset review: one isolated part per still (props: partId, view, mode). See scripts/parts-sheet.ts.
    id: PARTS_SHEET_ID,
    component: RoadBikePartsSheet,
    width: PARTS_SHEET_SIZE,
    height: PARTS_SHEET_SIZE,
    fps: 30,
    durationInFrames: 30,
    defaultProps: { partId: "derailleur_rear", view: "three_quarter", mode: "solid" },
  },
];
