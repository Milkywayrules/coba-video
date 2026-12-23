// RoadBike-Ep04: "How Bike Gears Really Work", episode 4 of the road-bike series, in English.
//
// Same machinery as Ep01-Ep03 (read their headers): `calculateMetadata` reads the TTS manifest (out/road-bike/ep04-the-gear-math/en/paced_manifest.json),
// every beat starts when its narration starts and the visuals hang on the spoken words (ep04/choreo.ts). The scene is the finished bike with the
// detailed derailleur; over it the episode draws its numbers: the link counter, the rulers, the gear ladder and the chain angle.
// Render: `npm run render:ep -- --ep=road-bike/ep04`.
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
  projectToScreen,
  withOverride,
  type BibleOverride,
  type CameraPose,
  type EpisodeTiming,
  type HighlightSpan,
  type Vec3,
} from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { Bike, DIMS } from "../bike";
import { BIKE_X, FPS, RULER_Z, TURN_U, buildChoreo, type Ep04Choreo, type SceneState } from "./choreo";
import { beatScript, cardText, episode } from "./episode";
import { ChainAngle, DimensionBar, GearLadder, LinkCounter, RulerLabel } from "./overlays";
import { CogMarker, GlowLink, Ruler, SpokeMarker } from "./props3d";
import { EP04_END_HOLD_S, TAIL_S } from "./module";

const baseBible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

export const EP04_FPS = FPS;
export const EP04_ID = "RoadBike-Ep04";
/** Narration folder inside the Remotion public dir (see scripts/render-episode.ts). */
export const EP04_NARRATION_DIR = "narration/road-bike/ep04-the-gear-math/en";

export type Ep04Props = {
  /** Folder (inside the public dir) with manifest.json and beats/*.wav. */
  narrationDir: string;
  /** Resolved by calculateMetadata from the manifest. Absent = estimated from the script. */
  timing?: EpisodeTiming;
  /** Debug: flat unique color per part id, no overlays (scripts/part-ids.ts). */
  idPass?: boolean;
  /** Cover only: the real 3D scene with no overlays, captions or audio. */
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
  buildTiming({ script: beatScript("en"), manifest, fps: EP04_FPS, pauseMs: pauseMs(), tailS: TAIL_S });

export const ep04Metadata: CalculateMetadataFunction<Ep04Props> = async ({ props }) => {
  const manifest = await loadManifest(props.narrationDir);
  const timing = timingFor(manifest);
  return { durationInFrames: timing.totalFrames, props: { ...props, timing } };
};

const cardsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: cardText(c.text.en) }))]));
const calloutsByBeat = Object.fromEntries(episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, cardText(c.text.en)]))]));

/** The aligner writes a spoken decimal as three words ("2", "point", ".1"): the captions show it as the number "2.1" (the choreography keeps the raw words). */
const joinDecimals = <T extends { word: string; end: number }>(words: T[]): T[] => {
  const out: T[] = [];
  for (let i = 0; i < words.length; i++) {
    const [a, p, d] = [words[i], words[i + 1], words[i + 2]];
    if (/^\d+$/.test(a.word) && p?.word === "point" && d && /^\.\d/.test(d.word)) {
      out.push({ ...a, word: `${a.word}${d.word}`, end: d.end });
      i += 2;
    } else out.push(a);
  }
  return out;
};

const choreoCache = new Map<string, Ep04Choreo>();
const choreoFor = (timing: EpisodeTiming): Ep04Choreo => {
  const key = `${timing.totalFrames}:${timing.beats.map((b) => b.startFrame).join(",")}:${timing.beats.map((b) => b.words.length).join(",")}`;
  let c = choreoCache.get(key);
  if (!c) {
    c = buildChoreo({ timing, bible: baseBible, cards: cardsByBeat, callouts: calloutsByBeat, endHoldS: EP04_END_HOLD_S });
    choreoCache.set(key, c);
  }
  return c;
};

const ROAD_X0 = -140;
const ROAD_X1 = 70;
const ROAD_DEPTH = 7;
const STAGE = { depth: ROAD_DEPTH, dashLength: 6, dashGap: 4.5, dashWidth: 0.45, cornerRadius: 0.02 } as const;
const GRID_Y = -0.402;
const AXLE: [number, number, number] = [DIMS.REAR_AXLE[0] * DIMS.MM, DIMS.REAR_AXLE[1] * DIMS.MM, 0];

export const Ep04: React.FC<Ep04Props> = ({ narrationDir, timing: timingProp, idPass = false, sceneOnly = false, bibleOverride, brandTagline: taglineVariant }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const timing = useMemo(() => timingProp ?? timingFor(null), [timingProp]);
  const ch = choreoFor(timing);
  const closerStart = ch.closerStart;
  const words = useMemo(() => timing.beats.flatMap((b) => joinDecimals(b.words)), [timing]);

  const f = frame;
  const bible = useMemo(() => withOverride(baseBible, bibleOverride), [bibleOverride]);
  const st = ch.frame(f);
  const pose = ch.camera(f, width, height);
  const inSplit = f >= ch.split.from && f < ch.split.to;
  const splitY = Math.round(ch.split.y * height);
  const divider = bible.overlays?.split_screen?.divider_px ?? 6;
  /** World units one screen pixel covers at the camera target: props that must keep their size on screen use it. */
  const upp = (2 * Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]) * Math.tan((pose.fov * Math.PI) / 360)) / height;
  const screen = (p: Vec3): [number, number] => projectToScreen(p, pose, width, height);

  /** The 3D scene seen through one camera (the hook's split screen draws it twice: two gears, one framing). */
  const scene = (p: CameraPose, s: SceneState, highlight: HighlightSpan[]) => (
    <Scene3D width={width} height={height} pose={p} shadowExtent={16} lightTarget={[ch.toWorld([0, 0, 0])[0], 0, 0]}>
      <FloorGrid y={GRID_Y} centerX={BIKE_X} />
      {/* not drawn once it has sunk: the top view would still see it far below */}
      {st.roadDrop < 0.999 ? (
        <group position={[0, -60 * st.roadDrop, 0]}>
          <Stage {...STAGE} xMin={ROAD_X0} xMax={ROAD_X1} grid={false} scrollX={-st.scroll} />
        </group>
      ) : null}
      {st.ruler ? <Ruler x0={st.ruler.x0} x1={st.ruler.x1} z={RULER_Z} step={TURN_U} color={st.ruler.color} upp={upp} alpha={st.ruler.alpha} /> : null}
      <group position={[BIKE_X, 0, 0]}>
        <group position={[-DIMS.REAR_AXLE[0] * DIMS.MM, 0, 0]}>
          <Bike
            pedalTurns={s.pedalTurns}
            timeline={ch.focus}
            highlight={highlight}
            idPass={idPass}
            rollAngle={s.rollAngle}
            cogAngle={s.cogAngle}
            ringAngle={s.ringAngle}
            wheelBlur={s.wheelBlur}
            drive={s.drive}
            driveTo={s.driveTo}
            blend={s.blend}
            chainReveal={1}
            rdDetail
          />
          <SpokeMarker axle={[AXLE[0], AXLE[1], (s.spoke.z ?? 0) * DIMS.MM]} angle={s.spoke.angle} r0={s.spoke.r0} r1={s.spoke.r1} w={s.spoke.w} alpha={s.spoke.alpha} />
          <CogMarker at={st.cogMark.at} angle={st.cogMark.angle} alpha={st.cogMark.alpha} flash={st.cogMark.flash} />
        </group>
      </group>
      <GlowLink a={st.link.a} b={st.link.b} alpha={st.link.alpha} wobble={st.link.wobble} pulse={st.link.pulse} />
    </Scene3D>
  );

  const ladder = ch.ladder(f, width, height);
  const angle = ch.angleMark(f);
  const counter = ch.counter(f);

  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        {inSplit ? (
          <>
            <div style={{ position: "absolute", left: 0, top: 0, width, height: splitY, overflow: "hidden" }}>{scene(ch.topCamera(f, width, height), ch.topFrame(f), ch.topHighlights)}</div>
            <div style={{ position: "absolute", left: 0, top: splitY + divider, width, height: height - splitY - divider, overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: -(splitY + divider), width, height }}>{scene(pose, st, ch.highlights)}</div>
            </div>
            <div style={{ position: "absolute", left: 0, top: splitY, width, height: divider, background: bible.palette.card_text, opacity: 0.85 }} />
          </>
        ) : (
          scene(pose, st, ch.highlights)
        )}

        {idPass || sceneOnly ? null : (
          <>
            {ch.dimBars(f).map((b, i) => {
              const a = screen(b.from);
              const z = screen(b.to);
              return <DimensionBar key={i} x0={a[0]} x1={z[0]} y={a[1] + b.dy} color={b.color} alpha={b.alpha} />;
            })}
            {ch.dimBars(f).map((b, i) => {
              // the number sits under the middle of its bar; it counts the metres the bar has covered
              const a = screen(b.from);
              const z = screen(b.to);
              const metres = (b.to[0] - b.from[0]) / 10;
              return <RulerLabel key={`d${i}`} at={[(a[0] + z[0]) / 2, a[1] + b.dy + 58]} text={`${metres.toFixed(1)} M`} alpha={b.alpha} />;
            })}
            {ch.rulerTags(f).map((t, i) => {
              const a = screen(t.at);
              return <RulerLabel key={i} at={[a[0], a[1] + t.dy]} text={t.text} alpha={t.alpha} />;
            })}
            {angle ? (
              <ChainAngle cog={screen(angle.cog)} ring={screen(angle.ring)} centre={[screen(angle.centre[0]), screen(angle.centre[1])]} parallel={screen(angle.parallel)} straight={angle.straight} alpha={angle.alpha} />
            ) : null}
            {ladder ? <GearLadder {...ladder} /> : null}
            <LinkCounter {...counter} />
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
            <ProgressBar segments={ch.progress.segments} startFrame={ch.progress.startFrame} endFrame={ch.progress.endFrame} />
            <Captions words={words} />
            <Watermarks closerStartFrame={closerStart} />
            <BrandCloser startFrame={closerStart} tagline={brandTagline(taglineVariant)} cta={episode.closer_cta} />
            <NarrationAudio timing={timing} narrationDir={narrationDir} />
            {/* the quiet lever click of each real shift on screen (bible sfx shift_click) */}
            {ch.shifts.map((sh) =>
              sh.beat === "cadence" || sh.beat === "overlap" || sh.beat === "payoff" ? (
                <Sequence key={`sh${sh.frame}`} from={sh.frame} durationInFrames={15} layout="none">
                  <Audio src={staticFile("sfx/shift_click.wav")} volume={0.15} />
                </Sequence>
              ) : null,
            )}
          </>
        )}
      </AbsoluteFill>
    </BibleProvider>
  );
};
