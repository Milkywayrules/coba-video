import type { SeriesComposition } from "../../../shared/series";
import { GHOST_DEMO_DURATION, GHOST_DEMO_FPS, GhostDemo } from "./GhostDemo";

export const compositions: SeriesComposition[] = [
  {
    id: "RoadBike-GhostDemo",
    component: GhostDemo,
    width: 1080,
    height: 1920,
    fps: GHOST_DEMO_FPS,
    durationInFrames: GHOST_DEMO_DURATION,
  },
];
