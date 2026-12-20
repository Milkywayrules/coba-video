// The shapes every episode's choreography shares (series/<s>/remotion/ep0N/choreo.ts builds them, the composition and the review scripts read them).
// One definition, so an episode never re-declares or casts them. Episode-specific frame state (`FrameState`, `Choreo`) stays in the episode.
import type { Bible } from "./bible";
import type { EpisodeTiming } from "./narration";
import type { CardVariant } from "./SpecTagCard";

/** What a card on screen is: a spec tag (title / stat / alert) or the recap checklist. */
export type CardKind = CardVariant | "recap";

/**
 * A card on screen: a spec tag, or the `recap` checklist. `countUp` makes the numbers of a spec tag count up when it lands (the final text stays exactly the
 * episode text). A recap card has `items` (the card text split on "|") and `landFrames` (the frame each item lands, on the spoken word that names it).
 */
export interface CardSpec {
  variant: CardKind;
  text: string;
  start: number;
  end: number;
  countUp?: boolean | number[];
  items?: string[];
  landFrames?: number[];
}

export interface CalloutSpec {
  /** Key in the series' PART_ANCHORS (or an anchor the episode defines). */
  anchor: string;
  label: string;
  start: number;
  end: number;
  /** Where the tag sits relative to the anchor, px. */
  offset: [number, number];
  /** Ring around the part. False when a 3D Highlight rings the same part meanwhile: one ring at a time. */
  marker: boolean;
}

export interface CameraMove {
  index: number;
  arriveFrame: number;
  startFrame: number;
  authoredMoveS: number;
  /** Seconds the move really takes (>= authored, >= min_move_s, >= what the speed limits need). */
  moveS: number;
  /** True when the limits forced it to be longer than authored. */
  stretched: boolean;
  deg: number;
  zoom: number;
  pan: number;
  needS: number;
  /** Still time between the previous arrival and the start of this move. */
  holdBeforeS: number;
  az: number;
  el: number;
}

/** What an episode's `buildChoreo` takes: the narration timing, the bible and the episode.yaml text (cards, callouts). */
export interface BuildOptions {
  timing: EpisodeTiming;
  bible: Bible;
  cards: Record<string, { type: CardKind; text: string }[]>;
  /** Callout text from episode.yaml: beat id -> part name (as written in the yaml) -> label. */
  callouts: Record<string, Record<string, string>>;
  /** Seconds at the end of the episode that belong to the brand closer (no narration): the last camera move keeps going, the teaser tag leaves when it starts. */
  endHoldS?: number;
}
