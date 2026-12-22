// RoadBike-Ep03: "How Your Derailleur Shifts Gears", episode 3 of the road-bike series, in English.
//
// Same machinery as Ep01/Ep02 (read their headers): `calculateMetadata` reads the TTS manifest (out/road-bike/ep03-the-shift/en/paced_manifest.json),
// every beat starts when its narration starts and the visuals hang on the spoken words (ep03/choreo.ts). The scene is the detailed rear derailleur
// (Bike `rdDetail`) built up beat by beat; from Ep03 on the look is the current bible: the build progress bar (F) and 2-line top-aligned captions.
// Render: `npm run render:ep -- --ep=road-bike/ep03`.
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
  ProgressBar,
  RecapCard,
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
  type EpisodeTiming,
} from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Bike, DIMS } from "../bike";
import { BIKE_X, FPS, buildChoreo, type Ep03Choreo } from "./choreo";
import { beatScript, cardText, episode } from "./episode";
import { GearCounter, StopMark } from "./overlays";
import { Arrow3D } from "./props3d";
import { EP03_END_HOLD_S, TAIL_S } from "./module";

const baseBible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP03_FPS = FPS;
export const EP03_ID = "RoadBike-Ep03";
/** Narration folder inside the Remotion public dir (see scripts/render-episode.ts). */
export const EP03_NARRATION_DIR = "narration/road-bike/ep03-the-shift/en";

export type Ep03Props = {
  /** Folder (inside the public dir) with manifest.json and beats/*.wav. */
  narrationDir: string;
  /** Resolved by calculateMetadata from the manifest. Absent = estimated from the script. */
  timing?: EpisodeTiming;
  /** Debug: flat unique color per part id, no overlays (scripts/part-ids.ts). */
  idPass?: boolean;
  /** Cover only: the real 3D scene with no overlays, captions or audio (series Cover composition). */
  sceneOnly?: boolean;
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
  buildTiming({ script: beatScript("en"), manifest, fps: EP03_FPS, pauseMs: pauseMs(), tailS: TAIL_S });

export const ep03Metadata: CalculateMetadataFunction<Ep03Props> = async ({ props }) => {
  const manifest = await loadManifest(props.narrationDir);
  const timing = timingFor(manifest);
  return { durationInFrames: timing.totalFrames, props: { ...props, timing } };
};

const cardsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: cardText(c.text.en) }))]));
const calloutsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, cardText(c.text.en)]))]));

const choreoCache = new Map<string, Ep03Choreo>();
const choreoFor = (timing: EpisodeTiming): Ep03Choreo => {
  const key = `${timing.totalFrames}:${timing.beats.map((b) => b.startFrame).join(",")}:${timing.beats.map((b) => b.words.length).join(",")}`;
  let c = choreoCache.get(key);
  if (!c) {
    c = buildChoreo({ timing, bible: baseBible, cards: cardsByBeat, callouts: calloutsByBeat, endHoldS: EP03_END_HOLD_S });
    choreoCache.set(key, c);
  }
  return c;
};

/**
 * The bible `sfx` of a real shift (human picks 2026-12-21): the chain seating (chain_clunk) on the cold open and the slow beat break, the lever click
 * (shift_click) on the rider's shifts of `cable` / `index`, quieter on the payoff and the recap's "one click"; none on the demos (slack, limits sweeps). Linear gains under the voice.
 */
const shiftSfx = (sh: Ep03Choreo["shifts"][number]): { file: string; vol: number } | null => {
  if (sh.beat === "hook") return { file: "sfx/chain_clunk.wav", vol: 0.4 };
  if (sh.slow) return { file: "sfx/chain_clunk.wav", vol: 0.35 };
  if (sh.beat === "cable" || sh.beat === "index") return { file: "sfx/shift_click.wav", vol: 0.25 };
  if (sh.beat === "payoff" || sh.beat === "recap") return { file: "sfx/shift_click.wav", vol: 0.15 };
  return null;
};

const ROAD_X0 = -140;
const ROAD_X1 = 70;
const ROAD_DEPTH = 7;
const STAGE = { depth: ROAD_DEPTH, dashLength: 6, dashGap: 4.5, dashWidth: 0.45, cornerRadius: 0.02 } as const;
const GRID_Y = -0.402;

export const Ep03: React.FC<Ep03Props> = ({ narrationDir, timing: timingProp, idPass = false, sceneOnly = false, bibleOverride, brandTagline: taglineVariant }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const timing = useMemo(() => timingProp ?? timingFor(null), [timingProp]);
  const ch = choreoFor(timing);
  const closerStart = ch.closerStart;
  const words = useMemo(() => timing.beats.flatMap((b) => b.words), [timing]);

  const f = frame;
  const bible = useMemo(() => withOverride(baseBible, bibleOverride), [bibleOverride]);
  const st = ch.frame(f);
  const pose = ch.camera(f, width, height);
  const stop = ch.stopAnchor(f, width, height);
  const inSplit = f >= ch.split.from && f < ch.split.to;
  const splitY = Math.round(ch.split.y * height);
  const divider = bible.overlays?.split_screen?.divider_px ?? 6;

  /** The 3D scene seen through one camera (the split screen draws it twice: the lever panel and the derailleur panel). */
  const scene = (p: typeof pose) => (
    <Scene3D width={width} height={height} pose={p} shadowExtent={16} lightTarget={[ch.toWorld([0, 0, 0])[0], 0, 0]}>
      <FloorGrid y={GRID_Y} centerX={BIKE_X} />
      <group position={[0, -60 * st.roadDrop, 0]}>
        <Stage {...STAGE} xMin={ROAD_X0} xMax={ROAD_X1} grid={false} scrollX={-st.scroll} />
      </group>
      <group position={[BIKE_X, 0, 0]}>
        <group position={[-DIMS.REAR_AXLE[0] * DIMS.MM, 0, 0]}>
          <Bike
            pedalTurns={st.pedalTurns}
            timeline={ch.focus}
            placeholders={ch.placeholders}
            highlight={ch.highlights}
            idPass={idPass}
            rollAngle={st.rollAngle}
            cogAngle={st.cogAngle}
            ringAngle={st.ringAngle}
            wheelBlur={st.wheelBlur}
            drive={st.drive}
            driveTo={st.driveTo}
            blend={st.blend}
            chainReveal={1}
            motion={st.motion}
            rdDetail
            shifterPull={st.shifterPull}
            shifterRelease={st.shifterRelease}
          />
          {/* the arrows (no part ids): bike frame, mm */}
          {st.arrows.map((a, i) => (
            <Arrow3D key={i} from={a.from} to={a.to} alpha={a.alpha} color={a.color} width={a.width ?? 3} />
          ))}
        </group>
      </group>
    </Scene3D>
  );

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        {inSplit ? (
          <>
            <div style={{ position: "absolute", left: 0, top: 0, width, height: splitY, overflow: "hidden" }}>{scene(ch.topCamera(f, width, height))}</div>
            <div style={{ position: "absolute", left: 0, top: splitY + divider, width, height: height - splitY - divider, overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: -(splitY + divider), width, height }}>{scene(pose)}</div>
            </div>
            <div style={{ position: "absolute", left: 0, top: splitY, width, height: divider, background: bible.palette.card_text, opacity: 0.85 }} />
          </>
        ) : (
          scene(pose)
        )}

        {idPass || sceneOnly ? null : (
          <>
            {ch.cards.map((c, i) =>
              c.variant === "recap" ? (
                <RecapCard key={i} items={c.items ?? []} landFrames={c.landFrames ?? []} startFrame={c.start} endFrame={c.end} />
              ) : (
                <SpecTagCard key={i} variant={c.variant} text={c.text} startFrame={c.start} endFrame={c.end} countUp={c.countUp} />
              ),
            )}
            {ch.callouts.map((c, i) => {
              if (f < c.start || f > c.end + 8) return null;
              const a = ch.calloutAnchor(c.anchor, f, width, height);
              // the guard: a callout is only drawn while the part it points at is inside the stage zone (it fades out otherwise)
              const fade = anchorStageFade(a.screen, width, height, bible.safe_zones);
              return <Callout key={i} anchor={a.screen} offset={c.offset} label={c.label} markerRadius={a.radius} marker={c.marker} fade={fade} startFrame={c.start} endFrame={c.end} />;
            })}
            <StopMark alpha={st.fx.stop} center={stop.screen} radius={stop.radius} />
            {inSplit ? <GearCounter {...ch.counter(f)} top={Math.round(height * 0.085)} /> : null}
            <ProgressBar segments={ch.progress.segments} startFrame={ch.progress.startFrame} endFrame={ch.progress.endFrame} />
            <Captions words={words} />
            <Watermarks closerStartFrame={closerStart} />
            <BrandCloser startFrame={closerStart} tagline={brandTagline(taglineVariant)} cta={episode.closer_cta} />
            <NarrationAudio timing={timing} narrationDir={narrationDir} />
            {ch.shifts.map((sh) => {
              const fx = shiftSfx(sh);
              return fx ? (
                <Sequence key={`sh${sh.frame}`} from={sh.frame} durationInFrames={15} layout="none">
                  <Audio src={staticFile(fx.file)} volume={fx.vol} />
                </Sequence>
              ) : null;
            })}
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};
