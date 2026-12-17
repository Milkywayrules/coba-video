// Beat frame ranges of an episode, computed exactly like the composition does (ep01Metadata -> buildTiming), for `--beats=`.
import fs from "node:fs";
import { BRAND_END_HOLD_S } from "../shared/brand";
import path from "node:path";
import { buildTiming as build, type EpisodeTiming } from "../shared/narration";
import { beatScript } from "../series/road-bike/remotion/ep01/episode";
import bible from "../series/road-bike/remotion/bible.generated.json";

const TAIL_S = 1.0 + BRAND_END_HOLD_S; // keep in sync with EP01 TAIL_S (ep01/Ep01.tsx)
const FPS = 30;

export const buildTiming = (manifestPath: string): EpisodeTiming => {
  // the paced manifest (pipeline/pace.py) sits next to manifest.json and wins, exactly as in loadManifest
  const paced = path.join(path.dirname(manifestPath), "paced_manifest.json");
  if (fs.existsSync(paced)) manifestPath = paced;
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
  const v = (bible as { voice?: Record<string, unknown> }).voice?.pause_between_beats_ms;
  return build({ script: beatScript("en"), manifest, fps: FPS, pauseMs: typeof v === "number" ? v : 120, tailS: TAIL_S });
};
