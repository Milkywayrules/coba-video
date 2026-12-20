// RoadBike-Ep02: "Why Your Back Wheel Clicks", episode 2 of the road-bike series, in English.
//
// Same machinery as Ep01 (read its header): `calculateMetadata` reads the TTS manifest (out/road-bike/ep02-the-click/en/paced_manifest.json),
// every beat starts when its narration starts and the visuals hang on the spoken words (ep02/choreo.ts).
// Render: `npm run render:ep -- --series=road-bike --episode=ep02-the-click --id=RoadBike-Ep02`.
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import {
  BackdropGrain,
  BibleProvider,
  BrandCloser,
  Callout,
  Captions,
  type CaptionLayout,
  FloorGrid,
  NarrationAudio,
  RecapCard,
  Scene3D,
  SpecTagCard,
  ProgressBar,
  type ProgressVariant,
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
import { TickRings, ToothCounter } from "./overlays";
import { ArcSweep, BlurRing, DenseRing, GreaseDrop, ThreadHelix, WaveRing } from "./props3d";
import { EP02_END_HOLD_S, TAIL_S } from "./module";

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
  /** Cover only: the real 3D scene with no overlays, captions or audio (series Cover composition). */
  sceneOnly?: boolean;
  /** Brand closer tagline variant, a key of brand.yaml `closer.taglines`. */
  brandTagline?: string;
  /** Review only: replace some bible look / ghost keys (comparison panels). The real render never sets it. */
  bibleOverride?: BibleOverride;
  /** Review only (2026-12-20 preview): draw a progress bar look; the real render never sets it. */
  progress?: ProgressVariant;
  /** Review only (2026-12-20 preview): caption layout override; the real render never sets it. */
  captionLayout?: CaptionLayout;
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

/** bible `overlays.tick_pop`: the spoken "tick" words of the hook pop when they are said. */
const isTickWord = (w: CaptionWord): boolean => /^tick$/i.test(w.word.replace(/[^\p{L}]/gu, ""));
/** Audible length of a spoken "tick" (measured on the paced hook: bursts of 0.13 to 0.16 s) and how late the ASR ends the SENTENCE-FINAL word (it clips the closing "k": measured 0.09 s). */
const TICK_SPOKEN_S = 0.165;
const LAST_WORD_END_LATE_S = 0.09;
/**
 * The ASR START of a word that follows a pause ("goes... tick") is early: it swallows the silence (measured on the paced hook: 0.31, 0.30 and 0.23 s before the audible
 * onset; ordinary words after no pause are within one frame). The word END is right, so the spoken "tick"s of the hook get the start `burst end - 0.165 s` (the pop, the
 * highlight and the appearance of the word all hang on `start`). Every other word is returned untouched (global caption timing is unchanged).
 */
const retimeTicks = (words: CaptionWord[], hook: { words: CaptionWord[] }): CaptionWord[] => {
  const last = hook.words[hook.words.length - 1];
  return words.map((w) => {
    if (!isTickWord(w) || !hook.words.includes(w)) return w;
    const burstEnd = w.end + (w === last ? LAST_WORD_END_LATE_S : 0);
    return { ...w, start: Math.max(w.start, burstEnd - TICK_SPOKEN_S), end: burstEnd };
  });
};

const choreoCache = new Map<string, Ep02Choreo>();
const choreoFor = (timing: EpisodeTiming): Ep02Choreo => {
  const key = `${timing.totalFrames}:${timing.beats.map((b) => b.startFrame).join(",")}:${timing.beats.map((b) => b.words.length).join(",")}`;
  let c = choreoCache.get(key);
  if (!c) {
    c = buildChoreo({ timing, bible: baseBible, cards: cardsByBeat, callouts: calloutsByBeat, endHoldS: EP02_END_HOLD_S });
    choreoCache.set(key, c);
  }
  return c;
};

const ROAD_X0 = -140;
const ROAD_X1 = 70;
const ROAD_DEPTH = 7;
const STAGE = { depth: ROAD_DEPTH, dashLength: 6, dashGap: 4.5, dashWidth: 0.45, cornerRadius: 0.02 } as const;
const GRID_Y = -0.402;

export const Ep02: React.FC<Ep02Props> = ({ narrationDir, timing: timingProp, idPass = false, sceneOnly = false, bibleOverride, brandTagline: taglineVariant, progress, captionLayout }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const timing = useMemo(() => timingProp ?? timingFor(null), [timingProp]);
  const ch = choreoFor(timing);
  const closerStart = timing.totalFrames - Math.round(EP02_END_HOLD_S * EP02_FPS);
  const words: CaptionWord[] = useMemo(() => retimeTicks(timing.beats.flatMap((b) => b.words), timing.byId.hook), [timing]);

  const f = frame;
  // the hub close-ups are mostly Ghost (x-ray): the near-camera ghost fade (which hides ghosts close to the lens) is off there
  const closeUp = f >= ch.noNearFadeFrom && f <= ch.noNearFadeTo;
  const bible = useMemo(() => withOverride(closeUp ? { ...baseBible, ghost: { ...baseBible.ghost, near_fade: undefined, hull_opacity: 0.12, opacity_near: 0.03, edge_opacity: 0.16 } } : baseBible, bibleOverride), [bibleOverride, closeUp]);
  const st = ch.frame(f);
  const pose = ch.camera(f, width, height);
  // the hook's pulse rings sit on the rear hub (screen position and size follow the camera); only while a ring of a real click is alive
  const hookEnd = ch.hookClicks.length ? ch.hookClicks[ch.hookClicks.length - 1].frame + 10 : 0;
  const hubRing = f <= hookEnd && ch.hookClicks.some((c) => f >= c.frame && f < c.frame + 10) ? { screen: ch.calloutAnchor("freehub_body", f, width, height).screen, radius: ch.calloutAnchor("hub_rear", f, width, height).radius } : null;
  const hookTitleStartS = timing.byId["hook-title"].startS;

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
                freehub={{ ...st.freehub, lift: ch.recapLift(f, width, height) }}
              />
              {/* the hub overlays (no part ids): wave rings, blur ring, the denser ring, grease, the slack arc: bike frame, origin = rear axle */}
              <group position={[DIMS.REAR_AXLE[0] * DIMS.MM, DIMS.REAR_AXLE[1] * DIMS.MM, 0]}>
                <ThreadHelix amount={st.fx.thread} />
                <BlurRing opacity={st.fx.blur} spin={st.fx.blurSpin} />
                <WaveRing {...st.fx.waveA} />
                <GreaseDrop size={st.fx.grease.size} slide={st.fx.grease.slide} />
                <DenseRing teeth={48} angle={st.fx.dense.angle} scale={st.fx.dense.scale} x={ch.denseDx} />
                <group position={[ch.denseDx * DIMS.MM, 0, 0]}>
                  <WaveRing {...st.fx.waveB} />
                </group>
                {st.fx.arcs.map((a, i) => (
                  <ArcSweep key={i} from={a.from} to={a.to} alpha={st.fx.arcAlpha} hit={st.fx.arcHit} />
                ))}
              </group>
            </group>
          </group>
          {st.hw ? (
            <group position={[st.hw.x, 0, st.hw.z]}>
              <HighWheeler frontRadius={st.hw.R} roll={st.hw.roll} rearRoll={st.hw.rearRoll} frontBlur={st.hw.frontBlur} rearBlur={st.hw.rearBlur} timeline={ch.hwFocus} idPass={idPass} />
            </group>
          ) : null}
        </Scene3D>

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
            <ToothCounter n={st.fx.counter} total={24} age={st.fx.counterAge} alpha={st.fx.counterAlpha} />
            {hubRing ? <TickRings clicks={ch.hookClicks} frame={f} center={hubRing.screen} radius={hubRing.radius} /> : null}
            {progress ? (
              <ProgressBar
                variant={progress}
                segments={timing.beats.slice(timing.byId["hook-title"].index + 1, timing.byId.payoff.index).map((b) => ({ startFrame: b.startFrame, endFrame: b.endFrame }))}
                startFrame={timing.byId["hook-title"].startFrame}
                endFrame={closerStart}
              />
            ) : null}
            <Captions words={words} layout={captionLayout} pulseAt={(w) => (isTickWord(w) && w.start < hookTitleStartS ? w.start : undefined)} />
            <Watermarks closerStartFrame={closerStart} />
            <BrandCloser startFrame={closerStart} tagline={brandTagline(taglineVariant)} cta={episode.closer_cta} />
            <NarrationAudio timing={timing} narrationDir={narrationDir} />
            {ch.buzzSfx.map((w, i) => (
              <Sequence key={`bz${i}`} from={w.from} durationInFrames={Math.max(1, w.to - w.from)} layout="none">
                <Audio src={staticFile("sfx/buzz_crisp_loop.wav")} loop volume={(fr) => buzzVolume * Math.min(1, fr / 12) * Math.min(1, (w.to - w.from - fr) / 15)} />
              </Sequence>
            ))}
            {ch.hookClicks.map((c, i) => (
              <Sequence key={`hk${c.frame}`} from={c.frame} durationInFrames={9} layout="none">
                <Audio src={staticFile(crispTick(i))} volume={c.vol} />
              </Sequence>
            ))}
            {ch.ticks.map((t, i) => (
              <Sequence key={i} from={t} durationInFrames={12} layout="none">
                <Audio src={staticFile(crispTick(i + 3))} volume={tickVolume} />
              </Sequence>
            ))}
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};

/** Every hub sound of Ep02 is the "crisp" tick (sfx/freehub_crisp_1..6.wav, scripts/make-sfx.py): click index -> variant, deterministic, so repeated clicks are never identical. */
const crispTick = (i: number): string => `sfx/freehub_crisp_${(i % 6) + 1}.wav`;

/** One soft tick per tooth that passes a pawl (coast + backpedal only). Ep01's teaser used 0.30 (about -16 dBFS, 13 dB under the voice peak); there are more ticks per second here, so a bit lower. */
const tickVolume = 0.11;

/** The soft synthesized buzz under the fast part of `buzz` and the `loud` comparison: well under the voice (about -26 dBFS), faded in and out. */
const buzzVolume = 0.1;
