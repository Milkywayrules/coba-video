// Ep02 cover for TikTok / Reels (YouTube Shorts uses frame 0:42.0 of the video, candidate B; human 2026-12-20).
// The composition is as long as the episode and shows the episode's own scene at every frame, so the cover is simply a still
// of it at EP02_COVER_FRAME (no <Freeze>: it does not reach inside the R3F canvas).
// Render: npx tsx scripts/storyboard.ts --id=RoadBike-Ep02-Cover --frames=1260 (narration of Ep02 linked).
import React from "react";
import { type CalculateMetadataFunction } from "remotion";
import { BibleProvider, EpisodeCover, loadBible } from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Ep02, ep02Metadata, type Ep02Props } from "./Ep02";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP02_COVER_ID = "RoadBike-Ep02-Cover";
/** 0:42.0, the ratchet ring with its three pawls (the same moment as the YouTube frame, candidate B). */
export const EP02_COVER_FRAME = 42 * 30;

export type Ep02CoverProps = Ep02Props & {
  title?: string;
  badge?: string;
  sceneShiftY?: number;
  sceneScale?: number;
  showCrop?: boolean;
};

/** Same narration timing and length as the episode, so frame N of the cover is frame N of the video. */
export const ep02CoverMetadata: CalculateMetadataFunction<Ep02CoverProps> = async (args) => {
  const m = await ep02Metadata(args as Parameters<typeof ep02Metadata>[0]);
  return { durationInFrames: m.durationInFrames, props: { ...args.props, ...(m.props ?? {}) } };
};

export const Ep02Cover: React.FC<Ep02CoverProps> = ({
  title = "WHY IT CLICKS | THE FREEHUB, BUILT FROM ZERO",
  badge = "EP 2 | HOW A ROAD BIKE WORKS",
  sceneShiftY = 40,
  sceneScale = 1,
  showCrop = false,
  ...ep
}) => (
  <BibleProvider bible={bible}>
    <EpisodeCover
      scene={<Ep02 {...ep} sceneOnly />}
      title={title}
      badge={badge}
      sceneShiftY={sceneShiftY}
      sceneScale={sceneScale}
      showCrop={showCrop}
    />
  </BibleProvider>
);
