import type { SeriesComposition } from "../../../shared/series";
import { SMOKE_DURATION, SMOKE_FPS, Smoke } from "./Smoke";

export const compositions: SeriesComposition[] = [
  {
    id: "RoadBike-Smoke",
    component: Smoke,
    width: 1080,
    height: 1920,
    fps: SMOKE_FPS,
    durationInFrames: SMOKE_DURATION,
  },
];
