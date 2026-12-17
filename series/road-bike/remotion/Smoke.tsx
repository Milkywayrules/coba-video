// RoadBike-Smoke: visual-style proof. Stage + 50T ring / 11T cog + chain, title + stat cards, callout, captions.
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BibleProvider,
  Callout,
  Captions,
  Scene3D,
  SpecTagCard,
  Stage,
  loadBible,
  orbitPose,
  projectToScreen,
  type CaptionWord,
} from "../../../shared";
import bibleJson from "./bible.generated.json";
import { AXLE_Y, COG_TEETH, Drivetrain, LAYOUT, RING_TEETH } from "./Drivetrain";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const SMOKE_FPS = 30;
export const SMOKE_DURATION = 150; // 5 s

// Fake word timings (seconds) for: "Big ring up front, tiny cog in back."
const FAKE_WORDS: CaptionWord[] = [
  { word: "Big", start: 0.4, end: 0.7 },
  { word: "ring", start: 0.7, end: 1.05 },
  { word: "up", start: 1.05, end: 1.25 },
  { word: "front,", start: 1.25, end: 1.75 },
  { word: "tiny", start: 2.05, end: 2.45 },
  { word: "cog", start: 2.45, end: 2.85 },
  { word: "in", start: 2.85, end: 3.05 },
  { word: "back.", start: 3.05, end: 3.55 },
];

const DRIVE_X = -1.0; // centre the ring + crank sweep (crank 172.5 mm + pedal) and the cog in the frame

const poseAt = (frame: number) =>
  orbitPose({
    target: [0, 1.6, 0],
    azimuth: interpolate(frame, [0, SMOKE_DURATION], [-34, -8], { easing: Easing.inOut(Easing.quad) }),
    elevation: interpolate(frame, [0, SMOKE_DURATION], [17, 24], { easing: Easing.inOut(Easing.quad) }),
    distance: interpolate(frame, [0, SMOKE_DURATION], [25, 23.5], { easing: Easing.inOut(Easing.quad) }),
    fov: 30,
  });

export const Smoke: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const pose = poseAt(frame);

  // One pedal turn over the whole clip: ring 1 turn, cog 50/11 = 4.55 turns.
  const ringTurns = frame / SMOKE_DURATION;

  const cogScreen = useMemo(
    () => projectToScreen([DRIVE_X + LAYOUT.cog[0], AXLE_Y, 0.2], pose, width, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frame, width, height],
  );

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: bible.palette.background }}>
        <Scene3D width={width} height={height} pose={pose}>
          <Stage />
          <group position={[DRIVE_X, AXLE_Y, 0]}>
            <Drivetrain ringTurns={ringTurns} />
          </group>
        </Scene3D>

        <SpecTagCard variant="title" text="BUILD A ROAD BIKE | FROM ZERO" startFrame={9} endFrame={70} />
        <SpecTagCard
          variant="stat"
          text={`${RING_TEETH} ÷ ${COG_TEETH} = 4.5 TURNS | ≈ 9.5 M PER PEDAL TURN`}
          startFrame={75}
        />
        <Callout anchor={cogScreen} offset={[190, 200]} markerRadius={50} label="COG" startFrame={74} />
        <Captions words={FAKE_WORDS} />
      </AbsoluteFill>
    </BibleProvider>
  );
};
