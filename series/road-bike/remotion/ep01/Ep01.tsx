// RoadBike-Ep01: "Build a Road Bike From Zero", episode 1 of the road-bike series, in English.
//
// Everything is driven by the narration: `calculateMetadata` reads the TTS manifest (out/road-bike/<episode>/<lang>/manifest.json),
// so every beat starts when its narration starts and the composition is as long as the voice (+1 s tail). The visuals of a beat
// hang on the spoken words (ep01/choreo.ts). Without a manifest the durations are estimated from the script and the captions get
// fake word timings (the episode still renders, silently).
//
// Render: `npm run render:ep` (scripts/render-episode.ts: links the narration into a Remotion public dir, then renders).
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import {
  BackdropGrain,
  BibleProvider,
  BrandCloser,
  Callout,
  Captions,
  FloorGrid,
  NarrationAudio,
  Scene3D,
  SpecTagCard,
  Stage,
  Watermarks,
  anchorStageFade,
  backdropCss,
  brandTagline,
  buildTiming,
  loadBible,
  loadManifest,
  projectToScreen,
  projectedRadius,
  withOverride,
  type BibleOverride,
  type CaptionWord,
  type EpisodeTiming,
  type Vec3,
} from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Bike, DIMS, PART_ANCHORS } from "../bike";
import { HighWheeler } from "../bike/HighWheeler";
import { FPS, RULER_Z, buildChoreo, type Choreo } from "./choreo";
import { beatScript, cardText, episode } from "./episode";
import { DotsGrid } from "./overlays";
import { FreehubCore, HubGlow, Ruler, Sparks } from "./props3d";

const baseBible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP01_FPS = FPS;
export const EP01_ID = "RoadBike-Ep01";
/** Narration folder inside the Remotion public dir (see scripts/render-episode.ts). */
export const EP01_NARRATION_DIR = "narration/road-bike/ep01-build-a-road-bike/en";
import { CAPTIONS, EP01_END_HOLD_S, TAIL_S } from "./module"; // seconds after the last word, shared with the review scripts

export type Ep01Props = {
  /** Folder (inside the public dir) with manifest.json and beats/*.wav. */
  narrationDir: string;
  /** Resolved by calculateMetadata from the manifest. Absent = estimated from the script. */
  timing?: EpisodeTiming;
  /** Debug: flat unique color per part id, no overlays (scripts/part-ids.ts). */
  idPass?: boolean;
  /** Brand closer tagline variant, a key of brand.yaml `closer.taglines` ("a" or "b"; default: brand.yaml `closer.tagline_default`). */
  brandTagline?: string;
  /** Review only: replace some bible look / ghost keys (comparison panels). The real render never sets it. */
  bibleOverride?: BibleOverride;
};

const pauseMs = (): number => {
  const v = (baseBible.voice as Record<string, unknown> | undefined)?.pause_between_beats_ms;
  return typeof v === "number" ? v : 120;
};

const timingFor = (manifest: Awaited<ReturnType<typeof loadManifest>>): EpisodeTiming =>
  buildTiming({ script: beatScript("en"), manifest, fps: EP01_FPS, pauseMs: pauseMs(), tailS: TAIL_S });

export const ep01Metadata: CalculateMetadataFunction<Ep01Props> = async ({ props }) => {
  const manifest = await loadManifest(props.narrationDir);
  const timing = timingFor(manifest);
  return { durationInFrames: timing.totalFrames, props: { ...props, timing } };
};

// ---- derived data ----------------------------------------------------------------------------------------------------
const cardsByBeat = Object.fromEntries(
  episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: cardText(c.text.en) }))]),
);
const calloutsByBeat = Object.fromEntries(
  episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, cardText(c.text.en)]))]),
);

const choreoCache = new Map<string, Choreo>();
const choreoFor = (timing: EpisodeTiming): Choreo => {
  const key = `${timing.totalFrames}:${timing.beats.map((b) => b.startFrame).join(",")}:${timing.beats.map((b) => b.words.length).join(",")}`;
  let c = choreoCache.get(key);
  if (!c) {
    c = buildChoreo({ timing, bible: baseBible, cards: cardsByBeat, callouts: calloutsByBeat, endHoldS: EP01_END_HOLD_S });
    choreoCache.set(key, c);
  }
  return c;
};

const ROAD_X0 = -140;
/** The road runs this far past the hinge (the bike climbs about 20 units of it). */
const ROAD_AFTER_HINGE = 70;
const ROAD_DEPTH = 7;
// Square corners: the two road pieces of the hill meet at the hinge and must not show a notch.
const STAGE = { depth: ROAD_DEPTH, dashLength: 6, dashGap: 4.5, dashWidth: 0.45, cornerRadius: 0.02 } as const;
const GRID_Y = -0.402;

export const Ep01: React.FC<Ep01Props> = ({ narrationDir, timing: timingProp, idPass = false, bibleOverride, brandTagline: taglineVariant }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const timing = useMemo(() => timingProp ?? timingFor(null), [timingProp]);
  const ch = choreoFor(timing);
  /** The brand closer fades in at the start of the end hold (the watermarks fade out then). */
  const closerStart = timing.totalFrames - Math.round(EP01_END_HOLD_S * EP01_FPS);
  const words: CaptionWord[] = useMemo(() => timing.beats.flatMap((b) => b.words), [timing]);

  const f = frame;
  // the teaser's tight hub close-up is mostly Ghost (x-ray): the near-camera ghost fade (which hides ghosts close to the lens) is off from then on
  const closeUp = f >= ch.noNearFadeFrom;
  const bible = useMemo(() => withOverride(closeUp ? { ...baseBible, ghost: { ...baseBible.ghost, near_fade: undefined, opacity_near: 0.05, edge_opacity: 0.2 } } : baseBible, bibleOverride), [bibleOverride, closeUp]);
  const st = ch.frame(f);
  const pose = ch.camera(f, width, height);

  const rampTilt = st.tilt;
  const split = rampTilt > 0.0001;
  const scrollX = -st.scroll;
  const hingeX = ch.hingeX;
  const roadX1 = hingeX + ROAD_AFTER_HINGE;

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        <Scene3D width={width} height={height} pose={pose} shadowExtent={16} lightTarget={[st.bike.x, 0, 0]}>
          {/* the road: one slab, or (on the hill) the flat part + a ramp that tilts about the hinge, which lies AHEAD of the bike */}
          <FloorGrid y={GRID_Y} centerX={st.bike.x} />
          {split ? (
            <>
              <Stage {...STAGE} xMin={ROAD_X0} xMax={hingeX} grid={false} scrollX={scrollX} />
              <group position={[hingeX, 0, 0]} rotation={[0, 0, rampTilt]}>
                <group position={[-hingeX, 0, 0]}>
                  <Stage {...STAGE} xMin={hingeX} xMax={roadX1} grid={false} scrollX={scrollX} />
                </group>
              </group>
            </>
          ) : (
            <Stage {...STAGE} xMin={ROAD_X0} xMax={roadX1} grid={false} scrollX={scrollX} />
          )}
          <BikeGroup ch={ch} f={f} st={st} idPass={idPass} />
          {st.hw ? (
            <group position={[st.hw.x, st.hw.dy, st.hw.z]}>
              <HighWheeler frontRadius={st.hw.R} roll={st.hw.roll} rearRoll={st.hw.rearRoll} frontBlur={st.hw.frontBlur} rearBlur={st.hw.rearBlur} timeline={ch.hwFocus} idPass={idPass} />
            </group>
          ) : null}
          {st.ruler ? <Ruler x0={st.ruler.x0} x1={st.ruler.x1} z={RULER_Z} /> : null}
          {st.sparkT > 0 ? <Sparks t={st.sparkT} position={ch.toWorld(PART_ANCHORS.brake_front!.at, f).map((v, i) => (i === 1 ? v - 1.1 : v)) as Vec3} /> : null}
          {st.ratchet || st.hubGlow ? (
            <group position={ch.toWorld([DIMS.REAR_AXLE[0] * DIMS.MM, DIMS.REAR_AXLE[1] * DIMS.MM, 0.2], f)} rotation={[0, 0, st.bike.pitch]}>
              {st.ratchet ? (
                <group scale={1.3}>
                  <FreehubCore appear={st.ratchet.appear} phi={st.ratchet.phi} glow={st.ratchet.glow} kick={st.ratchet.kick} pulse={st.ratchet.pulse} />
                </group>
              ) : null}
              {st.hubGlow ? (
                <group position={[0, 0, -0.08]}>
                  <HubGlow appear={st.hubGlow.appear} pulse={st.hubGlow.pulse} radius={0.225} />
                </group>
              ) : null}
            </group>
          ) : null}
        </Scene3D>

        {idPass ? null : (
          <>
            {ch.cards.map((c, i) =>
              // Ep01 has no recap card (CardSpec is shared with Ep02, which does)
              c.variant === "recap" ? null : <SpecTagCard key={i} variant={c.variant} text={c.text} startFrame={c.start} endFrame={c.end} />,
            )}
            {ch.callouts.map((c, i) => {
              if (f < c.start || f > c.end + 8) return null;
              const a = ch.calloutAnchor(c.anchor, f, width, height);
              // the guard: a callout is only drawn while the part it points at is inside the stage zone (it fades out otherwise)
              const fade = anchorStageFade(a.screen, width, height, bible.safe_zones);
              return <Callout key={i} anchor={a.screen} offset={c.offset} label={c.label} markerRadius={a.radius} marker={c.marker} fade={fade} startFrame={c.start} endFrame={c.end} />;
            })}
            <DotsGrid from={ch.dots.from} to={ch.dots.to} top={0.255} endFrame={ch.dots.end} />
            <Captions words={words} layout={CAPTIONS} />
            <Watermarks closerStartFrame={closerStart} />
            <BrandCloser startFrame={closerStart} tagline={brandTagline(taglineVariant)} cta={episode.closer_cta} />
            <NarrationAudio timing={timing} narrationDir={narrationDir} />
            {ch.ticks.map((t, i) => (
              <Sequence key={i} from={t} durationInFrames={12} layout="none">
                <Audio src={staticFile("sfx/freehub_tick.wav")} volume={tickVolume(t, closerStart)} />
              </Sequence>
            ))}
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};

/** One soft tick per visual tick (measured in the v004 mix: voice peak -2.9 dBFS; 0.30 puts the first tick at about -16 dBFS = ~13 dB below the voice peak) (generated by scripts/make-sfx.py), fading out fading out into the closer (the last tick is before the first landing sound). */
const tickVolume = (t: number, closerStart: number): number => 0.3 * (1 - 0.6 * Math.min(1, Math.max(0, (t - (closerStart - 1.0 * EP01_FPS)) / (1.2 * EP01_FPS))));

/** The bike stands on the road at its rear tyre contact point and is pitched along the road (see choreo bikePose). */
const BikeGroup: React.FC<{ ch: Choreo; f: number; st: ReturnType<Choreo["frame"]>; idPass: boolean }> = ({ ch, st, idPass }) => (
  <group position={[st.bike.x + st.side.dx, st.bike.y, st.side.dz]} rotation={[0, 0, st.bike.pitch]}>
   <group position={[-DIMS.REAR_AXLE[0] * DIMS.MM, 0, 0]}>
    <Bike
      pedalTurns={st.pedalTurns}
      timeline={ch.focus}
      placeholders={ch.placeholders}
      highlight={ch.highlights}
      idPass={idPass}
      rollAngle={st.rollAngle}
      frontRollAngle={st.frontRollAngle}
      cogAngle={st.cogAngle}
      ringAngle={st.ringAngle}
      wheelBlur={st.wheelBlur}
      frontWheelBlur={st.frontWheelBlur}
      drive={st.drive}
      driveTo={st.driveTo}
      blend={st.blend}
      chainReveal={st.chainReveal}
      motion={st.motion}
      squeeze={st.squeeze}
      lever={st.lever}
    />
   </group>
  </group>
);
