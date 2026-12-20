// Episode cover (thumbnail) for TikTok / Reels: one frame of the real 3D scene + the series card style, re-laid out
// for a cover. Everything that matters sits inside the 3:4 centre crop that Instagram / TikTok profile grids show
// (1080x1440 out of 1080x1920 = rows 240..1680). No new colors, fonts or card styles: SpecTagCard + Watermarks only.
import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { SpecTagCard } from "./SpecTagCard";
import { Watermarks } from "./brand";
import { backdropCss, useBible } from "./bible";

export interface EpisodeCoverProps {
  /** The episode scene with no overlays (e.g. <Ep02 sceneOnly />); the cover is a still of the composition at the chosen frame. */
  scene: React.ReactNode;
  /** Title spec tag, "BIG LINE | subline". */
  title: string;
  /** Small stat tag at the bottom of the grid crop, "BIG | subline" (episode number + series). */
  badge: string;
  /** Move / scale the scene so the hero part sits in the middle of the crop (px of a 1080-wide frame, scale factor). */
  sceneShiftY?: number;
  sceneScale?: number;
  /** Review only: draw the 3:4 profile-grid crop. */
  showCrop?: boolean;
}

/** Rows of the 3:4 centre crop of a 9:16 frame. */
export const gridCrop = (width: number, height: number): [number, number] => {
  const h = (width * 4) / 3;
  return [Math.round((height - h) / 2), Math.round((height + h) / 2)];
};

export const EpisodeCover: React.FC<EpisodeCoverProps> = ({ scene, title, badge, sceneShiftY = 0, sceneScale = 1, showCrop = false }) => {
  const { width, height } = useVideoConfig();
  const [cropTop, cropBottom] = gridCrop(width, height);
  const k = width / 1080;
  const bible = useBible();
  return (
    // the series backdrop behind the scene: a shifted scene must never uncover an empty edge
    <AbsoluteFill style={{ background: backdropCss(bible) }}>
      <AbsoluteFill style={{ transform: `translateY(${sceneShiftY * k}px) scale(${sceneScale})`, transformOrigin: "50% 50%" }}>{scene}</AbsoluteFill>
      {/* startFrame far in the past: the cards are fully landed (no slam-in on a still). The badge ends above the bottom-left watermark. */}
      <SpecTagCard variant="title" text={title} startFrame={-300} top={cropTop + Math.round(40 * k)} />
      <SpecTagCard variant="stat" text={badge} startFrame={-300} top={cropBottom - Math.round(360 * k)} />
      <Watermarks />
      {showCrop ? <div style={{ position: "absolute", left: 0, right: 0, top: cropTop, height: cropBottom - cropTop, border: "4px dashed #FF00FF" }} /> : null}
    </AbsoluteFill>
  );
};
