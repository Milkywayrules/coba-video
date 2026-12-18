// Beat frame ranges of an episode, computed exactly like the composition does (metadata -> buildTiming), for `--beats=`.
import fs from "node:fs";
import path from "node:path";
import { buildTiming as build, type EpisodeTiming } from "../shared/narration";
import type { EpisodeModule } from "../shared/episodeModule";

export const buildTiming = (manifestPath: string, mod: EpisodeModule): EpisodeTiming => {
  // the paced manifest (pipeline/pace.py) sits next to manifest.json and wins, exactly as in loadManifest
  const paced = path.join(path.dirname(manifestPath), "paced_manifest.json");
  if (fs.existsSync(paced)) manifestPath = paced;
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
  const biblePath = path.resolve(import.meta.dirname, "..", "series", mod.series, "remotion", "bible.generated.json");
  const bible = JSON.parse(fs.readFileSync(biblePath, "utf8")) as { voice?: Record<string, unknown> };
  const v = bible.voice?.pause_between_beats_ms;
  return build({ script: mod.beatScript("en"), manifest, fps: mod.fps, pauseMs: typeof v === "number" ? v : 120, tailS: mod.tailS });
};
