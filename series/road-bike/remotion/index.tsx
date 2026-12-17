import type { SeriesComposition } from "../../../shared/series";
import { GHOST_DEMO_DURATION, GHOST_DEMO_FPS, GhostDemo } from "./GhostDemo";
import { EP01_FPS, EP01_ID, EP01_NARRATION_DIR, Ep01, ep01Metadata } from "./ep01/Ep01";

export const compositions: SeriesComposition[] = [
  {
    id: "RoadBike-GhostDemo",
    component: GhostDemo,
    width: 1080,
    height: 1920,
    fps: GHOST_DEMO_FPS,
    durationInFrames: GHOST_DEMO_DURATION,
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
];
