// RoadBike-GhostDemo: the series' signature move on the full reference bike.
//   0-2.5 s   full bike (solid) -> the whole bike turns into a Ghost while the drivetrain stays solid; slow orbit
//   2.5-4 s   Highlight on chainring_big, Callout CHAINRING, Stat tag
//   4-5.5 s   Ghost fade (rest of the bike disappears) + camera Push-in / Isolate on the drivetrain
//   5.5-9 s   Highlight moves to the cassette, Callout CASSETTE, Captions with Live highlight
// Cranks turn at the true 50/11 ratio (cog 4.545x crank speed), chain moves and stays seated on every wheel.
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BibleProvider,
  Callout,
  Captions,
  Scene3D,
  SpecTagCard,
  Stage,
  fitOrbit,
  loadBible,
  lerpOrbit,
  orbitPose,
  projectToScreen,
  projectedRadius,
  stageRect,
  type CaptionWord,
  type FocusKeyframe,
  type HighlightSpan,
} from "../../../shared";
import bibleJson from "./bible.generated.json";
import { BIKE_POINTS, Bike, DRIVETRAIN_POINTS, PART_ANCHORS } from "./bike";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const GHOST_DEMO_FPS = 30;
export const GHOST_DEMO_DURATION = 270; // 9 s

const S = (seconds: number) => Math.round(seconds * GHOST_DEMO_FPS);

/** The bike is centred on the road slab (its extremes are about 74 cm behind and 92 cm ahead of the bottom bracket). */
const BIKE_X = -0.88;

const FOCUS: FocusKeyframe[] = [
  { frame: 0, states: { "*": "solid" } },
  // whole bike becomes a Ghost, the drivetrain stays solid (Ghost in)
  { frame: S(1.0), states: { drivetrain: "solid", "*": "ghost" } },
  // the Ghost fades away completely (Ghost fade), leaving only the drivetrain
  { frame: S(4.0), states: { drivetrain: "solid", "*": "hidden" } },
];

const HIGHLIGHTS: HighlightSpan[] = [
  { ids: "chainring_big", from: S(2.5), to: S(4.3) },
  { ids: "cassette", from: S(5.5) },
];

// Fake word timings (seconds): "Big ring up front, tiny cog in back."
const WORDS: CaptionWord[] = [
  { word: "Big", start: 5.7, end: 6.0 },
  { word: "ring", start: 6.0, end: 6.35 },
  { word: "up", start: 6.35, end: 6.6 },
  { word: "front,", start: 6.6, end: 7.1 },
  { word: "tiny", start: 7.35, end: 7.75 },
  { word: "cog", start: 7.75, end: 8.1 },
  { word: "in", start: 8.1, end: 8.3 },
  { word: "back.", start: 8.3, end: 8.8 },
];

/** 0.25 pedal turns per second: slow enough that every tooth reads (the 11T cog turns 1.14 times per second). */
const CADENCE_RPS = 0.25;

const FOV = 24;
const ease = Easing.inOut(Easing.cubic);

const cameraAt = (frame: number, width: number, height: number) => {
  const rect = stageRect(bible.safe_zones, width, height);
  const azimuth = interpolate(frame, [0, S(4), S(9)], [-30, 18, -6], { easing: Easing.inOut(Easing.quad) });
  const elevation = interpolate(frame, [0, S(4), S(9)], [14, 19, 13], { easing: Easing.inOut(Easing.quad) });
  const common = { azimuth, elevation, fov: FOV, rect, width, height };
  const shift = (p: [number, number, number][]): [number, number, number][] => p.map(([x, y, z]) => [x + BIKE_X, y, z]);
  const whole = fitOrbit({ ...common, points: shift(BIKE_POINTS), fill: 0.95 });
  const drive = fitOrbit({ ...common, points: shift(DRIVETRAIN_POINTS), fill: 0.95 });
  const w = ease(Math.min(1, Math.max(0, (frame - S(4)) / (S(5.5) - S(4)))));
  const mix = lerpOrbit(whole, drive, w);
  // after the Isolate, a gentle push-in
  const push = interpolate(frame, [S(5.5), S(9)], [1, 0.95], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return orbitPose({ ...mix, distance: mix.distance * push });
};

export interface GhostDemoProps {
  /** Debug: flat unique color per part id, no overlays (used to measure silhouettes, see scripts/part-ids.ts). */
  idPass?: boolean;
}

export const GhostDemo: React.FC<GhostDemoProps> = ({ idPass = false }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const pose = cameraAt(frame, width, height);
  const turns = (frame / GHOST_DEMO_FPS) * CADENCE_RPS;

  const point = (id: "chainring_big" | "cassette") => {
    const a = PART_ANCHORS[id]!;
    const at: [number, number, number] = [a.at[0] + BIKE_X, a.at[1], a.at[2]];
    return { screen: projectToScreen(at, pose, width, height), radius: projectedRadius(at, a.radius, pose, width, height) };
  };
  const ring = point("chainring_big");
  const cassette = point("cassette");

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: bible.palette.background }}>
        <Scene3D width={width} height={height} pose={pose} shadowExtent={12}>
          <Stage width={26} depth={7} />
          <group position={[BIKE_X, 0, 0]}>
            <Bike pedalTurns={turns} timeline={FOCUS} highlight={HIGHLIGHTS} idPass={idPass} />
          </group>
        </Scene3D>

        {idPass ? null : (
          <>
            <SpecTagCard variant="title" text="BUILD A ROAD BIKE | FROM ZERO" startFrame={S(0.3)} endFrame={S(2.2)} />
            <SpecTagCard variant="stat" text="50 ÷ 11 = 4.5 TURNS | ~9.5 M PER PEDAL TURN" startFrame={S(2.5)} endFrame={S(8.7)} />
            <Callout anchor={ring.screen} offset={[-ring.radius - 190, -ring.radius - 120]} markerRadius={ring.radius} label="CHAINRING" startFrame={S(2.5)} endFrame={S(4.2)} />
            <Callout anchor={cassette.screen} offset={[cassette.radius + 80, -cassette.radius - 250]} markerRadius={cassette.radius} label="CASSETTE" startFrame={S(5.5)} />
            <Captions words={WORDS} />
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};

