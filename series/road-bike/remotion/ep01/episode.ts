// The episode script as data (generated from episode.yaml by `npm run bible`): beats, narration text, cards, callouts.
import raw from "../episodes/ep01-build-a-road-bike.generated.json";
import type { BeatScript } from "../../../../shared";

type Loc = { en: string; id?: string };

export interface EpisodeBeat {
  id: string;
  say: Loc;
  visual?: string;
  parts_added?: string[];
  cards?: { type: "title" | "stat" | "alert"; text: Loc }[];
  callouts?: { part: string; text: Loc }[];
  camera?: string;
}

export interface EpisodeData {
  id: string;
  folder: string;
  title: Loc;
  /** Text of the CTA chip under the brand closer pill (absent = no chip). */
  closer_cta?: string;
  beats: EpisodeBeat[];
}

export const episode = raw as unknown as EpisodeData;

export const beatScript = (lang: "en"): BeatScript[] => episode.beats.map((b) => ({ id: b.id, say: b.say[lang] }));

/** Card text as the font can draw it: "≈" is not in Chakra Petch (use "~", as the Callout note says). */
export const cardText = (s: string): string => s.replace(/≈/g, "~");
