// Ep03 cover for TikTok / Reels (YouTube Shorts picks a frame of the video in the app; see publish.md).
// The composition is as long as the episode and shows the episode's own scene at every frame, so the cover is simply a still
// of it at EP03_COVER_FRAME (no <Freeze>: it does not reach inside the R3F canvas).
// Render: npx tsx scripts/storyboard.ts --id=RoadBike-Ep03-Cover --frames=2670 (narration of Ep03 linked).
import React from "react";
import { type CalculateMetadataFunction } from "remotion";
import { BibleProvider, EpisodeCover, loadBible } from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Ep03, ep03Metadata, type Ep03Props } from "./Ep03";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP03_COVER_ID = "RoadBike-Ep03-Cover";
/** 1:29.0, the finished rear derailleur, solid, from the rear three-quarter (limits beat): the part the episode builds, big and close. */
export const EP03_COVER_FRAME = 89 * 30;

export type Ep03CoverProps = Ep03Props & {
  title?: string;
  badge?: string;
  sceneShiftY?: number;
  sceneScale?: number;
  showCrop?: boolean;
};

/** Same narration timing and length as the episode, so frame N of the cover is frame N of the video. */
export const ep03CoverMetadata: CalculateMetadataFunction<Ep03CoverProps> = async (args) => {
  const m = await ep03Metadata(args as Parameters<typeof ep03Metadata>[0]);
  return { durationInFrames: m.durationInFrames, props: { ...args.props, ...(m.props ?? {}) } };
};

export const Ep03Cover: React.FC<Ep03CoverProps> = ({
  title = "THE SHIFT | THE DERAILLEUR, BUILT FROM ZERO",
  badge = "EP 3 | HOW A ROAD BIKE WORKS",
  sceneShiftY = 40,
  sceneScale = 1,
  showCrop = false,
  ...ep
}) => (
  <BibleProvider bible={bible}>
    <EpisodeCover
      scene={<Ep03 {...ep} sceneOnly />}
      title={title}
      badge={badge}
      sceneShiftY={sceneShiftY}
      sceneScale={sceneScale}
      showCrop={showCrop}
    />
  </BibleProvider>
);
