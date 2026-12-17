// RoadBike-Hero: one still of the whole bike, every part solid, 3/4 view, for design reviews (frame paint, materials).
//   npx remotion still src/index.ts RoadBike-Hero out/hero.png --props='{"framePaint":"sand"}'
// `framePaint` is a key of bible materials.frame_paint_options (default: the bible's frame_paint).
import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { BackdropGrain, BibleProvider, Scene3D, Stage, backdropCss, fitOrbit, loadBible, orbitPose, stageRect, withBackdrop, withFramePaint } from "../../../shared";
import bibleJson from "./bible.generated.json";
import { BIKE_POINTS, Bike } from "./bike";

const baseBible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const HERO_ID = "RoadBike-Hero";

export interface HeroProps {
  /** Key of bible materials.frame_paint_options. */
  framePaint?: string;
  /** "flat" = the plain navy (for comparing); default: the bible's backdrop. */
  backdrop?: "flat" | "gradient";
  /** Camera azimuth / elevation in degrees (0 = looking at the drive side). */
  azimuth?: number;
  elevation?: number;
  /** Pedal turns: the cranks' pose. */
  pedalTurns?: number;
  /** Debug: flat unique color per part id (scripts/part-ids.ts). */
  idPass?: boolean;
}

export const Hero: React.FC<HeroProps> = ({ framePaint, backdrop, azimuth = -38, elevation = 14, pedalTurns = 0.08, idPass = false }) => {
  const { width, height } = useVideoConfig();
  const painted = framePaint ? withFramePaint(baseBible, framePaint) : baseBible;
  const bible = backdrop ? withBackdrop(painted, backdrop) : painted;
  const rect = stageRect(bible.safe_zones, width, height);
  const orbit = fitOrbit({ points: BIKE_POINTS, azimuth, elevation, fov: 24, rect, width, height, fill: 0.96 });
  const pose = orbitPose(orbit);
  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        <Scene3D width={width} height={height} pose={pose} shadowExtent={12}>
          <Stage width={26} depth={7} />
          <Bike pedalTurns={pedalTurns} states={{ "*": "solid" }} idPass={idPass} />
        </Scene3D>
      </AbsoluteFill>
    </BibleProvider>
  );
};
