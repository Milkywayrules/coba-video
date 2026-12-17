// Beat frame ranges of an episode, computed exactly like the composition does (ep01Metadata -> buildTiming), for `--beats=`.
import fs from "node:fs";
import { buildTiming as build, type EpisodeTiming } from "../shared/narration";
import { beatScript } from "../series/road-bike/remotion/ep01/episode";
import bible from "../series/road-bike/remotion/bible.generated.json";

const TAIL_S = 1.0; // keep in sync with EP01 TAIL_S (ep01/Ep01.tsx)
const FPS = 30;

export const buildTiming = (manifestPath: string): EpisodeTiming => {
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
  const v = (bible as { voice?: Record<string, unknown> }).voice?.pause_between_beats_ms;
  return build({ script: beatScript("en"), manifest, fps: FPS, pauseMs: typeof v === "number" ? v : 120, tailS: TAIL_S });
};
