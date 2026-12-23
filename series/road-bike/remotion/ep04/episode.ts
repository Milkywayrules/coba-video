// The Ep04 script as data (generated from episode.yaml by `npm run bible`): beats, narration text, cards, callouts.
import raw from "../episodes/ep04-the-gear-math.generated.json";
import type { BeatScript } from "../../../../shared";

type Loc = { en: string; id?: string };

export interface EpisodeBeat {
  id: string;
  say: Loc;
  visual?: string;
  parts_added?: string[];
  cards?: { type: "title" | "stat" | "alert" | "recap"; text: Loc }[];
  callouts?: { part: string; text: Loc }[];
  camera?: string;
}

export interface EpisodeData {
  id: string;
  folder: string;
  title: Loc;
  /** CTA line of the brand closer stack (tagline -> CTA -> handle); absent = no CTA line. */
  closer_cta?: string;
  beats: EpisodeBeat[];
}

export const episode = raw as unknown as EpisodeData;

export const beatScript = (lang: "en"): BeatScript[] => episode.beats.map((b) => ({ id: b.id, say: b.say[lang] }));

/** Card text as the font can draw it: "≈" is not in Chakra Petch (use "~", as the Callout note says). */
export const cardText = (s: string): string => s.replace(/≈/g, "~");
