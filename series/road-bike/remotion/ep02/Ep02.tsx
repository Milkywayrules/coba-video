// RoadBike-Ep02: "Why Your Back Wheel Clicks", episode 2 of the road-bike series, in English.
//
// Same machinery as Ep01 (read its header): `calculateMetadata` reads the TTS manifest (out/road-bike/ep02-the-click/en/paced_manifest.json),
// every beat starts when its narration starts and the visuals hang on the spoken words (ep02/choreo.ts).
// Render: `npm run render:ep -- --series=road-bike --episode=ep02-the-click --id=RoadBike-Ep02`.
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import {
  BRAND_END_HOLD_S,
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
  withOverride,
  type BibleOverride,
  type CaptionWord,
  type EpisodeTiming,
} from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Bike, DIMS } from "../bike";
import { HighWheeler } from "../bike/HighWheeler";
import { FPS, buildChoreo, type Ep02Choreo } from "./choreo";
import { beatScript, cardText, episode } from "./episode";
import { TAIL_S } from "./module";

const baseBible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP02_FPS = FPS;
export const EP02_ID = "RoadBike-Ep02";
/** Narration folder inside the Remotion public dir (see scripts/render-episode.ts). */
export const EP02_NARRATION_DIR = "narration/road-bike/ep02-the-click/en";

export type Ep02Props = {
  /** Folder (inside the public dir) with manifest.json and beats/*.wav. */
  narrationDir: string;
  /** Resolved by calculateMetadata from the manifest. Absent = estimated from the script. */
  timing?: EpisodeTiming;
  /** Debug: flat unique color per part id, no overlays (scripts/part-ids.ts). */
  idPass?: boolean;
  /** Brand closer tagline variant, a key of brand.yaml `closer.taglines`. */
  brandTagline?: string;
  /** Review only: replace some bible look / ghost keys (comparison panels). The real render never sets it. */
  bibleOverride?: BibleOverride;
};

const pauseMs = (): number => {
  const v = (baseBible.voice as Record<string, unknown> | undefined)?.pause_between_beats_ms;
  return typeof v === "number" ? v : 120;
};

const timingFor = (manifest: Awaited<ReturnType<typeof loadManifest>>): EpisodeTiming =>
  buildTiming({ script: beatScript("en"), manifest, fps: EP02_FPS, pauseMs: pauseMs(), tailS: TAIL_S });

export const ep02Metadata: CalculateMetadataFunction<Ep02Props> = async ({ props }) => {
  const manifest = await loadManifest(props.narrationDir);
  const timing = timingFor(manifest);
  return { durationInFrames: timing.totalFrames, props: { ...props, timing } };
};

const cardsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: cardText(c.text.en) }))]));
const calloutsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, cardText(c.text.en)]))]));

const choreoCache = new Map<string, Ep02Choreo>();
const choreoFor = (timing: EpisodeTiming): Ep02Choreo => {
  const key = `${timing.totalFrames}:${timing.beats.map((b) => b.startFrame).join(",")}:${timing.beats.map((b) => b.words.length).join(",")}`;
  let c = choreoCache.get(key);
  if (!c) {
    c = buildChoreo({ timing, bible: baseBible, cards: cardsByBeat, callouts: calloutsByBeat, endHoldS: BRAND_END_HOLD_S });
    choreoCache.set(key, c);
  }
  return c;
};

const ROAD_X0 = -140;
const ROAD_X1 = 70;
const ROAD_DEPTH = 7;
const STAGE = { depth: ROAD_DEPTH, dashLength: 6, dashGap: 4.5, dashWidth: 0.45, cornerRadius: 0.02 } as const;
const GRID_Y = -0.402;

export const Ep02: React.FC<Ep02Props> = ({ narrationDir, timing: timingProp, idPass = false, bibleOverride, brandTagline: taglineVariant }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const timing = useMemo(() => timingProp ?? timingFor(null), [timingProp]);
  const ch = choreoFor(timing);
  const closerStart = timing.totalFrames - Math.round(BRAND_END_HOLD_S * EP02_FPS);
  const words: CaptionWord[] = useMemo(() => timing.beats.flatMap((b) => b.words), [timing]);

  const f = frame;
  // the hub close-ups are mostly Ghost (x-ray): the near-camera ghost fade (which hides ghosts close to the lens) is off there
  const closeUp = f >= ch.noNearFadeFrom && f <= ch.noNearFadeTo;
  const bible = useMemo(() => withOverride(closeUp ? { ...baseBible, ghost: { ...baseBible.ghost, near_fade: undefined } } : baseBible, bibleOverride), [bibleOverride, closeUp]);
  const st = ch.frame(f);
  const pose = ch.camera(f, width, height);

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        <Scene3D width={width} height={height} pose={pose} shadowExtent={16} lightTarget={[st.bikeX, 0, 0]}>
          <FloorGrid y={GRID_Y} centerX={st.bikeX} />
          <group position={[0, -60 * st.roadDrop, 0]}>
            <Stage {...STAGE} xMin={ROAD_X0} xMax={ROAD_X1} grid={false} scrollX={-st.scroll} />
          </group>
          <group position={[st.bikeX, 0, 0]}>
            <group position={[-DIMS.REAR_AXLE[0] * DIMS.MM, 0, 0]}>
              <Bike
                pedalTurns={st.pedalTurns}
                timeline={ch.focus}
                highlight={ch.highlights}
                idPass={idPass}
                rollAngle={st.rollAngle}
                cogAngle={st.cogAngle}
                wheelBlur={st.wheelBlur}
                drive={st.drive}
                chainReveal={1}
                motion={st.motion}
                freehub={st.freehub}
              />
            </group>
          </group>
          {st.hw ? (
            <group position={[st.hw.x, 0, st.hw.z]}>
              <HighWheeler frontRadius={st.hw.R} roll={st.hw.roll} rearRoll={st.hw.rearRoll} frontBlur={st.hw.frontBlur} rearBlur={st.hw.rearBlur} timeline={ch.hwFocus} idPass={idPass} />
            </group>
          ) : null}
        </Scene3D>

        {idPass ? null : (
          <>
            {ch.cards.map((c, i) => (
              <SpecTagCard key={i} variant={c.variant} text={c.text} startFrame={c.start} endFrame={c.end} />
            ))}
            {ch.callouts.map((c, i) => {
              if (f < c.start || f > c.end + 8) return null;
              const a = ch.calloutAnchor(c.anchor, f, width, height);
              // the guard: a callout is only drawn while the part it points at is inside the stage zone (it fades out otherwise)
              const fade = anchorStageFade(a.screen, width, height, bible.safe_zones);
              return <Callout key={i} anchor={a.screen} offset={c.offset} label={c.label} markerRadius={a.radius} marker={c.marker} fade={fade} startFrame={c.start} endFrame={c.end} />;
            })}
            <Captions words={words} />
            <Watermarks closerStartFrame={closerStart} />
            <BrandCloser startFrame={closerStart} tagline={brandTagline(taglineVariant)} cta={episode.closer_cta} />
            <NarrationAudio timing={timing} narrationDir={narrationDir} />
            {ch.ticks.map((t, i) => (
              <Sequence key={i} from={t} durationInFrames={12} layout="none">
                <Audio src={staticFile("sfx/freehub_tick.wav")} volume={tickVolume} />
              </Sequence>
            ))}
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};

/** One soft tick per tooth that passes a pawl (coast + backpedal only). Ep01's teaser used 0.30 (about -16 dBFS, 13 dB under the voice peak); there are more ticks per second here, so a bit lower. */
const tickVolume = 0.22;
