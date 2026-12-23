import type { SeriesComposition } from "../../../shared/series";
import { HERO_ID, Hero } from "./Hero";
import { MODEL_SHEET_ID, MODEL_SHEET_SIZE, RoadBikeModelSheet } from "./ModelSheet";
import { EP01_FPS, EP01_ID, EP01_NARRATION_DIR, Ep01, ep01Metadata } from "./ep01/Ep01";
import { EP02_FPS, EP02_ID, EP02_NARRATION_DIR, Ep02, ep02Metadata } from "./ep02/Ep02";
import { EP03_FPS, EP03_ID, EP03_NARRATION_DIR, Ep03, ep03Metadata } from "./ep03/Ep03";
import { EP02_COVER_ID, Ep02Cover, ep02CoverMetadata } from "./ep02/Cover";
import { EP03_COVER_ID, Ep03Cover, ep03CoverMetadata } from "./ep03/Cover";
import { EP04_FPS, EP04_ID, EP04_NARRATION_DIR, Ep04, ep04Metadata } from "./ep04/Ep04";
import { EP04_LADDER_PREVIEW_ID, Ep04LadderPreview } from "./ep04/LadderPreview";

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
    // Episode 3 ("The shift"), English. Length and timing come from the narration manifest (calculateMetadata); 105 s is only the placeholder.
    id: EP03_ID,
    component: Ep03,
    width: 1080,
    height: 1920,
    fps: EP03_FPS,
    durationInFrames: 105 * EP03_FPS,
    defaultProps: { narrationDir: EP03_NARRATION_DIR },
    calculateMetadata: ep03Metadata,
  },
  {
    // Episode 4 ("The gear math"), English. Length and timing come from the narration manifest (calculateMetadata); 118 s is only the placeholder.
    id: EP04_ID,
    component: Ep04,
    width: 1080,
    height: 1920,
    fps: EP04_FPS,
    durationInFrames: 118 * EP04_FPS,
    defaultProps: { narrationDir: EP04_NARRATION_DIR },
    calculateMetadata: ep04Metadata,
  },
  {
    // Episode 2 cover (TikTok / Reels thumbnail): a still of this at EP02_COVER_FRAME = the episode scene + title and episode tags, laid out for the 3:4 profile grid.
    id: EP02_COVER_ID,
    component: Ep02Cover,
    width: 1080,
    height: 1920,
    fps: EP02_FPS,
    durationInFrames: 115 * EP02_FPS,
    defaultProps: { narrationDir: EP02_NARRATION_DIR },
    calculateMetadata: ep02CoverMetadata,
  },
  {
    // Episode 3 cover (TikTok / Reels thumbnail): a still of this at EP03_COVER_FRAME, laid out like Ep02's.
    id: EP03_COVER_ID,
    component: Ep03Cover,
    width: 1080,
    height: 1920,
    fps: EP03_FPS,
    durationInFrames: 105 * EP03_FPS,
    defaultProps: { narrationDir: EP03_NARRATION_DIR },
    calculateMetadata: ep03CoverMetadata,
  },
  {
    // Ep04 look review (level 2a): the gear ladder overlay, frame 0..2 = the three ways the episode uses it (ep04/LadderPreview.tsx).
    id: EP04_LADDER_PREVIEW_ID,
    component: Ep04LadderPreview,
    width: 1080,
    height: 1920,
    fps: 30,
    durationInFrames: 3,
  },
  {
    // Asset review: one isolated part per still (props: partId, view, mode). See scripts/model-sheet.ts.
    id: MODEL_SHEET_ID,
    component: RoadBikeModelSheet,
    width: MODEL_SHEET_SIZE,
    height: MODEL_SHEET_SIZE,
    fps: 30,
    durationInFrames: 30,
    defaultProps: { partId: "derailleur_rear", view: "three_quarter", mode: "solid" },
  },
];
