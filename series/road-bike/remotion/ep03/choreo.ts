// Episode 3 ("The shift") choreography: everything the scene needs, as pure functions of the frame, built from the narration timing.
//
// Same machinery as ep02/choreo.ts (read its header): every beat starts when its narration starts and the actions inside a beat hang on the spoken
// words (`cue`). Vocabulary: docs/GLOSSARY.md. The subject is the detailed rear derailleur (Bike `rdDetail`, bike/RearDerailleur.tsx): a build-from-zero where
// each beat adds one part (guide pulley -> slanted parallelogram -> cage + tension pulley -> cable + shifter -> limit screws).
//
// The shift. One number drives the whole drivetrain: `s`, the (fractional) cog index of the chain, 0 = the 11, 10 = the 30, chainring always the 50.
// A whole number is a plain layout (`getDrive`, 108-link chain through the swinging parallelogram); between two whole numbers the Drive morphs the chain
// between the two neighbouring cogs (Bike `drive` / `driveTo` / `blend`) while the derailleur follows the same blend (RearDerailleur `usePose`).
// `s` is a keyed track (`shiftKeys`); everything else (cage angle, the chain, the guide pulley) comes out of it. The chain only climbs while the cranks turn:
// the pedals have their own speed track (`pedalKeys`), still in the guide beat's "ghost replay", slow in the beat break.
//
// The cog / chainring angles are one continuous rotation (integrated increments that relax towards the tooth alignment), because the chain layout's
// absolute angle jumps whenever a new cog is under the chain (same trick as ep01/choreo.ts `trackGear`).
import {
  cueFrame,
  fitOrbit,
  lerpOrbit,
  orbitPose,
  pacedOffsetS,
  projectToScreen,
  projectedRadius,
  stageRect,
  type CameraPose,
  type EpisodeTiming,
  type FocusKeyframe,
  type FocusState,
  type HighlightSpan,
  type OrbitParams,
  type PixelRect,
  type Vec3,
} from "../../../../shared";
import { BIKE_POINTS, DIMS, DRIVETRAIN_POINTS, PART_ANCHORS, PART_IDS_ALL, PART_TAGS, drivetrainAngles, getDrive, type BikeMotion, type DriveSpec, type PartId } from "../bike";
import { rdLinkAt } from "../bike/driveline";
import { LIMIT_SCREWS_AT } from "../bike/RearDerailleur";
import { tipRadiusMm as tipRadius } from "../../../../shared/gear";
import type { BuildOptions, CalloutSpec, CameraMove, CardSpec } from "../../../../shared/choreoTypes";
import { clamp01, dropK, ease, lerp, prog, smooth, track, type Key } from "../../../../shared/tracks";

export const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);

/** The bike stands centred on the road slab (see Ep01/Ep02 BIKE_X): the rear tyre contact point. */
export const BIKE_X = -0.88;
export const FOV = 24;
const TIRE_R_U = DIMS.TIRE_R * DIMS.MM;
const REAR_X = DIMS.REAR_AXLE[0] * DIMS.MM;
const MMU = DIMS.MM;
const [AX, AY] = DIMS.REAR_AXLE;
const Z_CH = DIMS.Z_CHAIN;
/** Index of the biggest cog (30). */
const LAST = DIMS.CASSETTE.length - 1;

// --- part sets ---------------------------------------------------------------------------------------------------------
const ids = (...keys: string[]): PartId[] => PART_IDS_ALL.filter((id) => keys.includes(id) || (PART_TAGS[id] as readonly string[]).some((t) => keys.includes(t)));
const uniq = <T,>(a: T[]): T[] => [...new Set(a)];
const minus = <T,>(a: T[], b: T[]): T[] => a.filter((x) => !b.includes(x));
const WHOLE = [...PART_IDS_ALL];
const COGS = ids("cassette");
const CHAIN: PartId[] = ["chain"];
const REAR_WHEEL_FULL = ids("wheel_rear");
/** Close-up beats show the rear wheel without its spokes (they smear into white streaks near the lens). */
const REAR_WHEEL = REAR_WHEEL_FULL.filter((id) => id !== "spokes_rear");
/** The Ghost context of a close-up: only the frame, the chainrings and the cranks (not the whole bike). */
const CLOSE_CTX: PartId[] = ids("frame", "chainring_big", "chainring_small", "crank_right", "crank_left");
const CRANKSET = ids("chainring_big", "chainring_small", "crank_right", "crank_left", "pedal_right", "pedal_left");
/** The detailed derailleur, in the order the beats build it. */
const RD_GUIDE: PartId[] = ["guide_pulley"];
const RD_PARALLELOGRAM: PartId[] = ["rd_parallelogram", "rd_knuckles"];
const RD_CAGE: PartId[] = ["rd_cage", "tension_pulley", "rd_springs"];
const RD_SCREWS: PartId[] = ["limit_screws"];
const RD_ALL: PartId[] = [...RD_GUIDE, ...RD_PARALLELOGRAM, ...RD_CAGE, ...RD_SCREWS];
const CABLE: PartId[] = ["cable_shift", "shifter_right"];

// --- the drivetrain ----------------------------------------------------------------------------------------------------
/** Layout of cog `i` (0 = 11 .. 10 = 30) on the 50 ring, chain through the swinging parallelogram (108 links). */
const cogSpec = (i: number): DriveSpec => ({ ring: DIMS.RING_BIG, cog: DIMS.CASSETTE[i], rd: true, swing: true });
const driveOf = (s: number): { drive: DriveSpec; driveTo?: DriveSpec; blend: number } => {
  const c = Math.min(LAST, Math.max(0, s));
  const i = Math.min(LAST, Math.floor(c + 1e-9));
  const t = c - i;
  return i >= LAST || t < 1e-4 ? { drive: cogSpec(Math.min(LAST, Math.round(c))), blend: 0 } : { drive: cogSpec(i), driveTo: cogSpec(i + 1), blend: t };
};

export interface Fx {
  /** `cogs`: the sideways arrow beside the chain (0..1). */
  push: number;
  /** `cable`: the cable pull arrow (orange, inboard) and the spring arrow (teal, outboard) at the parallelogram (0..1 each). */
  pull: number;
  spring: number;
  /** `limits`: 0..1 red stop mark (the stop is hit) and where (screen px is computed by `stopAnchor`). */
  stop: number;
}

export interface ArrowSpec {
  from: [number, number, number];
  to: [number, number, number];
  alpha: number;
  color: "accent" | "pair_b";
  /** Shaft thickness (mm), default 3. */
  width?: number;
}

export interface FrameState {
  pedalTurns: number;
  rollAngle: number;
  cogAngle: number;
  ringAngle: number | undefined;
  wheelBlur: number;
  drive: DriveSpec;
  driveTo?: DriveSpec;
  blend: number;
  /** The fractional cog index of the chain (0 = 11 .. 10 = 30). */
  shift: number;
  motion: BikeMotion;
  /** 0..1: how far the right brake lever is swung inward (cable pulled: bigger cog). */
  shifterPull: number;
  /** 0..1: how far the small shift lever behind it is pushed (cable let go: smaller cog). */
  shifterRelease: number;
  /** 0..1: the road slab sinks out of the close-ups. */
  roadDrop: number;
  /** Treadmill: how far the road has moved under the bike (world units). */
  scroll: number;
  fx: Fx;
  /** The 3D arrows on screen now (bike frame, mm): the sideways push of `cogs`, the cable pull and the spring pull of `cable`. */
  arrows: ArrowSpec[];
}

export interface Ep03Choreo {
  focus: FocusKeyframe[];
  /** Motion-free Ghost copy of the bike: the unbuilt derailleur parts stay in place as Ghost while their solid twin drops in (Bike `placeholders`). */
  placeholders: FocusKeyframe[];
  highlights: HighlightSpan[];
  cards: CardSpec[];
  callouts: CalloutSpec[];
  /** Segments of the build progress bar (one per build beat: cogs ... limits) and where the bar fades in / out. */
  progress: { segments: { startFrame: number; endFrame: number }[]; startFrame: number; endFrame: number };
  /** Frames of every real shift of the chain, its slow-motion flag, its direction (+1 = to a bigger cog) and its beat: the composition puts the bible `sfx` on them. */
  shifts: { frame: number; slow: boolean; dir: 1 | -1; beat: string }[];
  /** Key frames of the actions (for the review scripts / storyboard): cues and shift starts. */
  marks: Record<string, number>;
  frame: (f: number) => FrameState;
  camera: (f: number, width: number, height: number) => CameraPose;
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  cameraPlan: (width: number, height: number) => CameraMove[];
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  /** Screen position (px) of the limit screws (where the red stop mark is drawn) at frame f. */
  stopAnchor: (f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  /** Bike frame -> world. */
  toWorld: (p: Vec3, f?: number) => Vec3;
  /** First frame of the closer (the progress bar leaves, the watermarks fade). */
  closerStart: number;
  /** Frames where the straight-path guide demo (parallelogram beat) is on: used by the composition to hide the real chain. */
  demo: { from: number; to: number };
  /** The split screen of `cable` + `index` (frames [from, to)), its divider (fraction of the height) and the lever panel's camera. */
  split: { from: number; to: number; y: number };
  topCamera: (f: number, width: number, height: number) => CameraPose;
  /** The gear counter of the split screen: its opacity, the cog the chain is on (1 = smallest, 11 = biggest) and how lit the EASIER / HARDER halves are. */
  counter: (f: number) => { alpha: number; cog: number; up: number; down: number };
}

export const buildChoreo = ({ timing, bible, cards: cardData, callouts: calloutData, endHoldS = 0 }: BuildOptions): Ep03Choreo => {
  const total = timing.totalFrames;
  const B = (id: string) => timing.byId[id];
  const rel = (id: string, s: number) => B(id).startFrame + sec(pacedOffsetS(B(id), s));
  const cue = (id: string, re: RegExp, frac: number, nth = 0) => cueFrame(B(id), re, frac, FPS, nth);
  const end = (id: string) => B(id).endFrame;
  const speechEnd = (id: string) => B(id).speechEndFrame;
  const closerStart = total - sec(endHoldS);

  // ---- cues (the words of the real narration as the ASR wrote them) ---------------------------------------------------------
  const c = {
    hkChain: cue("hook", /^chain$/i, 0.3),
    hkJumps: cue("hook", /^jumps$/i, 0.6),
    hkBigger: cue("hook", /^bigger$/i, 0.75),
    hkHow: cue("hook", /^how$/i, 0.95),
    titleBuild: cue("hook-title", /^build$/i, 0.15),
    titleThrows: cue("hook-title", /^throws$/i, 0.6),
    cgCogs: cue("cogs", /^cogs$/i, 0.05),
    cgSits: cue("cogs", /^sits$/i, 0.3),
    cgSideways: cue("cogs", /^sideways$/i, 0.85),
    cgPush: cue("cogs", /^push$/i, 0.75),
    gdGuide: cue("guide", /^guide$/i, 0.05),
    gdNudges: cue("guide", /^nudges$/i, 0.2),
    gdCog: cue("guide", /^cog$/i, 0.3),
    gdTrick: cue("guide", /^trick$/i, 0.38),
    gdClimbs: cue("guide", /^climbs$/i, 0.45),
    gdMoving: cue("guide", /^moving$/i, 0.5),
    gdShift: cue("guide", /^shift$/i, 0.58),
    gdTeeth: cue("guide", /^teeth$/i, 0.75),
    gdCatch: cue("guide", /^catch$/i, 0.8),
    gdLift: cue("guide", /^lift$/i, 0.9),
    pgBut: cue("parallelogram", /^but$/i, 0.0),
    pgSize: cue("parallelogram", /^size$/i, 0.12),
    pgThirty: cue("parallelogram", /^(30|thirty)$/i, 0.18),
    pgEleven: cue("parallelogram", /^(11|eleven)$/i, 0.3),
    pgSlanted: cue("parallelogram", /^slanted$/i, 0.45),
    pgParallelogram: cue("parallelogram", /^parallelogram$/i, 0.5),
    pgSideways: cue("parallelogram", /^sideways$/i, 0.65),
    pgUpDown: cue("parallelogram", /^down$/i, 0.78),
    pgEvery: cue("parallelogram", /^every$/i, 0.9),
    slSmall: cue("slack", /^small$/i, 0.03),
    slShift: cue("slack", /^shift$/i, 0.25),
    slGo: cue("slack", /^go$/i, 0.4),
    slSecond: cue("slack", /^second$/i, 0.5),
    slArm: cue("slack", /^arm$/i, 0.62),
    slSwings: cue("slack", /^swings$/i, 0.7),
    slTight: cue("slack", /^tight$/i, 0.97),
    cbWho: cue("cable", /^who$/i, 0.0),
    cbSideways: cue("cable", /^sideways$/i, 0.25),
    cbPull: cue("cable", /^pulls$/i, 0.32),
    cbClimbs: cue("cable", /^climbs$/i, 0.42),
    cbSmall: cue("cable", /^small$/i, 0.62),
    cbLet: cue("cable", /^lets$/i, 0.72),
    cbSpring: cue("cable", /^spring$/i, 0.8),
    ixClick: cue("index", /^click$/i, 0.1),
    ixFixed: cue("index", /^fixed$/i, 0.5),
    ixOneClick: cue("index", /^click$/i, 0.7, 1),
    ixCog: cue("index", /^cog$/i, 0.88),
    lmScrews: cue("limits", /^screws$/i, 0.08),
    lmSmallest: cue("limits", /^smallest$/i, 0.32),
    lmFrame: cue("limits", /^frame$/i, 0.6),
    lmBiggest: cue("limits", /^biggest$/i, 0.73),
    lmSpokes: cue("limits", /^spokes$/i, 0.95),
    poCongrats: cue("payoff", /^congratulations$/i, 0.0),
    poBuilt: cue("payoff", /^built$/i, 0.5),
    reGuide: cue("recap", /^guide$/i, 0.12),
    reSlanted: cue("recap", /^slanted$/i, 0.33),
    reSpring: cue("recap", /^spring-loaded$/i, 0.55),
    reCable: cue("recap", /^cable$/i, 0.72),
    reClick: cue("recap", /^click/i, 0.85),
    tzNext: cue("teaser", /^next$/i, 0.0),
    tzGears: cue("teaser", /^gears$/i, 0.15),
    tzAlmost: cue("teaser", /^almost$/i, 0.55),
    tzSame: cue("teaser", /^same$/i, 0.65),
  };

  // ---- the shift track `s` and the pedals ------------------------------------------------------------------------------------
  // cold open (the 1 s with no voice): the chain climbs one cog (21 -> 24) with the cranks turning; on "jumps" it climbs once more (24 -> 27)
  const hk0 = sec(0.12);
  const hk1 = sec(0.9);
  const jump0 = c.hkJumps - sec(0.12);
  const jump1 = jump0 + sec(0.85);
  // guide: the ghost replay (cranks still): the guide pulley pushes the chain sideways but the chain stays put (it never completes the shift); the real climb is the beat break
  const nudge0 = c.gdNudges - sec(0.15);
  const nudge1 = c.gdNudges + sec(1.05);
  const nudge2 = c.gdNudges + sec(2.0);
  const nudgeTo = 0.5; // how far the chain is pushed (fraction of one cog pitch): never a completed shift
  // the cranks are still from "nudges" until "moving" ("the chain only climbs while it's moving")
  const stillA = nudge0 - sec(0.2);
  const stillB = c.gdMoving - sec(0.1);
  // the beat break: slow motion, the climb 27 -> 30 starts right after "lift it up" (speech end) and takes ~1.5 s
  const climb0 = speechEnd("guide") + sec(0.1);
  const climb1 = climb0 + sec(1.6);
  const slowA = climb0 - sec(0.5);
  const slowB = climb1 + sec(0.35);
  // parallelogram: the straight-path demo (guide pulley alone, set for the big cog) then the real sweeps
  const demoA = B("parallelogram").startFrame + sec(0.1);
  const demoMid = c.pgThirty + sec(0.25);
  const demoB = c.pgParallelogram - sec(0.9);
  const dropPg = c.pgSlanted - sec(0.15);
  const swA = c.pgSideways - sec(0.35);
  const swB = c.pgUpDown + sec(0.35);
  const swC = c.pgEvery + sec(0.05);
  const swD = speechEnd("parallelogram") + sec(0.15);
  // slack: shift down (the big cog needs more chain, the small cog less), then the cage swings: small -> big -> small
  const slA = c.slShift - sec(0.1);
  const slB = c.slGo + sec(0.3);
  const cgA = c.slSwings - sec(0.1);
  const cgB = cgA + sec(1.4);
  const cgC = cgB + sec(0.2);
  const cgD = Math.min(cgC + sec(1.4), end("slack") - sec(0.3));
  // cable (told from the rider, human 2026-12-22): the brake lever pushed sideways pulls the cable, the chain climbs ONE cog on "climbs";
  // the small lever lets the cable go, the spring drops the chain ONE cog on "spring"
  const cbA = c.cbClimbs - sec(0.1);
  const cbB = cbA + sec(0.55);
  const cbC = c.cbSpring + sec(0.1);
  const cbD = cbC + sec(0.55);
  // index: three clicks, one cog each
  const ixT = [c.ixClick - sec(0.1), c.ixFixed + sec(0.05), c.ixOneClick - sec(0.1)];
  const IX_DUR = sec(0.55);
  /** The chain starts to climb a little after the click (cable travel + the derailleur's reaction), so a cut from the shifter to the derailleur sees the whole step. */
  const IX_LAG = sec(0.25);
  /** After the three clicks of the brake lever, one click of the small lever drops the chain one cog (layout 20, human 2026-12-22), in the beat's 2 s tail. */
  const ixE = end("index") - sec(1.0);
  // limits: sweep to the small end, stop; sweep to the big end, stop
  // the beat opens on the screws (cut, ~1.8 s), then a cut to the derailleur for the two sweeps
  const lmCut = B("limits").startFrame + sec(1.8);
  const lmA = lmCut + sec(0.1);
  const lmB = c.lmSmallest + sec(0.35);
  const lmD = c.lmBiggest;
  const lmC = lmD - sec(1.7);
  // payoff: the finished bike pedals along and shifts up and down the cassette
  const poA = B("payoff").startFrame + sec(0.9);
  const poB = poA + sec(1.0);
  const poC = rel("payoff", 2.4);

  const S0 = 7;
  const sKeys: Key[] = [
    [0, S0],
    [hk0, S0],
    [hk1, S0 + 1, "inout"],
    [jump0, S0 + 1],
    [jump1, S0 + 2, "inout"],
    // guide ghost replay
    [nudge0, S0 + 2],
    [nudge1, S0 + 2 + nudgeTo, "inout"],
    [nudge2, S0 + 2, "inout"],
    // the real climb (beat break)
    [climb0, S0 + 2],
    [climb1, LAST, "inout"],
    // parallelogram: the demo sweeps to the small cog and back (chain hidden), then the real sweeps
    [demoA, LAST],
    [demoMid, 0, "inout"],
    [demoB, LAST, "inout"],
    [swA, LAST],
    [swB, 0, "inout"],
    [swC, 0],
    [swD, LAST, "inout"],
    // slack: shift down, then the cage swings small -> big -> small (the 30 -> 19 range: the cage turns 44 degrees)
    [slA, LAST],
    [slB, 6, "inout"],
    [cgA, 6],
    [cgB, LAST, "inout"],
    [cgC, LAST],
    [cgD, 6, "inout"],
    // cable: pull climbs, release falls
    [cbA, 6],
    [cbB, 7, "inout"],
    [cbC, 7],
    [cbD, 6, "inout"],
    // index: three clicks
    [ixT[0] + IX_LAG, 6],
    ...ixT.flatMap((t, k): Key[] => [[t + IX_LAG + IX_DUR, 7 + k, "inout"], ...(k < 2 ? ([[ixT[k + 1] + IX_LAG, 7 + k]] as Key[]) : [])]),
    [ixE, 9],
    [ixE + sec(0.45), 8, "inout"],
    // limits: to the small end, to the big end
    [lmA, 8],
    [lmB, 0, "inout"],
    [lmC, 0],
    [lmD, LAST, "inout"],
    // payoff
    [poA, LAST],
    [poB, 6, "inout"],
    [poC, 9, "inout"],
    [rel("payoff", 3.0), 9],
    [B("recap").startFrame, 8, "inout"],
    // "one click, one cog": one real shift, down one cog (the teaser then shifts on from 7, so the chain never creeps back)
    [c.reClick, 8],
    [c.reClick + sec(0.45), 7, "inout"],
    [B("teaser").startFrame, 7],
    [B("teaser").startFrame + sec(1.0), 6, "inout"],
  ];
  // keys must be strictly increasing in frame for `track`: nudge a key that lands on the same frame as the one before
  for (let i = 1; i < sKeys.length; i++) if (sKeys[i][0] <= sKeys[i - 1][0]) sKeys[i] = [sKeys[i - 1][0] + 1, sKeys[i][1], sKeys[i][2]];
  const sAt = (f: number): number => track(sKeys, f);

  // pedal speed (turns/s). 0.25 = about 15 rpm: slow enough that the 11-tooth cog (0.9 teeth per frame at 0.5 turn/s) never aliases.
  const V = 0.25;
  const pedalKeys: Key[] = [
    [0, 0.3],
    [B("hook-title").startFrame, 0.3],
    [B("hook-title").startFrame + sec(0.8), V, "inout"],
    [stillA, V],
    [stillA + sec(0.35), 0, "inout"],
    [stillB, 0],
    [stillB + sec(0.5), V, "inout"],
    [slowA, V],
    [slowA + sec(0.45), 0.06, "inout"],
    [slowB, 0.06],
    [slowB + sec(0.5), V, "inout"],
    [B("payoff").startFrame, V],
    [B("payoff").startFrame + sec(0.8), 0.32, "inout"],
    [B("recap").startFrame, 0.32],
    [B("recap").startFrame + sec(0.8), 0.2, "inout"],
  ];
  const N = total + 2;
  const sArr = new Float64Array(N);
  const pedal = new Float64Array(N);
  for (let f = 0; f < N; f++) {
    sArr[f] = sAt(f);
    pedal[f] = f === 0 ? 0 : pedal[f - 1] + track(pedalKeys, f) / FPS;
  }
  const idx = (f: number) => Math.min(N - 1, Math.max(0, Math.round(f)));
  // every layout the scene can show must close (getDrive throws otherwise)
  for (let i = 0; i <= LAST; i++) getDrive(cogSpec(i));

  // Cog + chainring angle: ONE continuous rotation (see the header and ep01/choreo.ts `trackGear`).
  const RELAX = 0.07;
  const cogAt = new Float64Array(N);
  const ringAt = new Float64Array(N);
  const specAt = (f: number): DriveSpec => cogSpec(Math.min(LAST, Math.max(0, Math.round(sArr[idx(f)]))));
  const trackGear = (f: number, prev: number, which: "cog" | "ring"): number => {
    const spec = specAt(f);
    const raw = drivetrainAngles(pedal[idx(f)], spec)[which];
    if (f === 0) return raw;
    const rawPrev = drivetrainAngles(pedal[idx(f - 1)], spec)[which];
    const pred = prev + (raw - rawPrev);
    const pitch = (2 * Math.PI) / (which === "cog" ? spec.cog : spec.ring);
    let err = raw - pred;
    err -= pitch * Math.round(err / pitch);
    return pred + RELAX * err;
  };
  const scroll = new Float64Array(N);
  for (let f = 0; f < N; f++) {
    cogAt[f] = trackGear(f, f > 0 ? cogAt[f - 1] : 0, "cog");
    ringAt[f] = trackGear(f, f > 0 ? ringAt[f - 1] : 0, "ring");
    const dRoll = f > 0 ? Math.abs(cogAt[f] - cogAt[f - 1]) : 0;
    scroll[f] = (f > 0 ? scroll[f - 1] : 0) + (dRoll < 0.6 ? dRoll * TIRE_R_U : 0);
  }

  // the real shifts (for the clunk and the review): every time `s` climbs or falls through a whole number step
  const shifts: Ep03Choreo["shifts"] = [];
  {
    let lastCog = Math.round(sArr[0]);
    for (let f = 1; f < N; f++) {
      const cogNow = Math.round(sArr[f]);
      if (cogNow !== lastCog && Math.abs(sArr[f] - sArr[f - 1]) > 1e-4)
        shifts.push({ frame: f, slow: f >= slowA && f <= slowB, dir: cogNow > lastCog ? 1 : -1, beat: timing.beats.find((b) => f >= b.startFrame && f < b.endFrame)?.id ?? "" });
      lastCog = cogNow;
    }
  }

  // ---- space transforms -------------------------------------------------------------------------------------------------------
  const toWorld = (p: Vec3, _f?: number): Vec3 => [BIKE_X + (p[0] - REAR_X), p[1], p[2]];

  // ---- Focus (L1): what is solid / Ghost / hidden ---------------------------------------------------------------------------------
  const L1: { frame: number; states: Record<string, FocusState>; fadeS?: number }[] = [];
  const state = (solid: PartId[], ghost: PartId[]): Record<string, FocusState> => {
    const s: Record<string, FocusState> = { "*": "hidden" };
    for (const id of ghost) s[id] = "ghost";
    for (const id of solid) s[id] = "solid";
    return s;
  };
  const push = (frame: number, solid: PartId[], ghost: PartId[], fadeS = 0.5) => L1.push({ frame, states: state(uniq(solid), minus(uniq(ghost), solid)), fadeS });
  /** The Ghost context of a beat: the finished bike without the parts that are not built yet (they hang as Ghost in the placeholder copy) and without what is solid. */
  const ctx = (solid: PartId[], unbuilt: PartId[], wide = false) => minus(minus(wide ? WHOLE : [...CLOSE_CTX, ...REAR_WHEEL, ...COGS, ...CHAIN, ...RD_ALL, ...CABLE], unbuilt), solid);

  /** Close-ups of the derailleur (parallelogram, slack) hide the rear tyre and rim: they fill the foreground and the derailleur is the subject. */
  const noRim = (a: PartId[]): PartId[] => minus(a, ["tire_rear", "rim_rear"]);
  const noSpokes = (a: PartId[]): PartId[] => minus(a, ["spokes_rear"]);
  const pushN = (frame: number, solid: PartId[], unbuilt: PartId[], fadeS = 0.5) => push(frame, noRim(solid), noRim(ctx(solid, unbuilt)), fadeS);
  const BUILT0: PartId[] = [...COGS, ...CHAIN, ...REAR_WHEEL];
  const BUILT_GUIDE = [...BUILT0, ...RD_GUIDE];
  const BUILT_PG = [...BUILT_GUIDE, ...RD_PARALLELOGRAM];
  const BUILT_CAGE = [...BUILT_PG, ...RD_CAGE];
  const BUILT_CABLE = [...BUILT_CAGE, ...CABLE];
  const BUILT_ALL = [...BUILT_CABLE, ...RD_SCREWS];
  const UNBUILT_RD = (built: PartId[]) => minus(RD_ALL, built);
  const UNBUILT_ALL = (built: PartId[]) => minus([...RD_ALL, ...CABLE], built);

  // the cold open is a close-up: the rear spokes would smear into white streaks, they fade in with the pull-out
  push(0, minus(WHOLE, ["spokes_rear"]), [], 0.1);
  push(c.hkBigger, WHOLE, [], 1.2);
  // hook-title: everything except the cassette and the chain turns Ghost
  push(c.titleBuild - sec(0.5), [...COGS, ...CHAIN], minus(WHOLE, [...COGS, ...CHAIN]), 0.9);
  // cogs: + the rear wheel; the not-yet-built derailleur parts and the cable hang in the placeholder copy as Ghost, the rest of the bike is Ghost context
  push(B("cogs").startFrame - sec(0.1), BUILT0, ctx(BUILT0, UNBUILT_ALL(BUILT0)), 0.6);
  push(c.gdGuide - sec(0.3), BUILT_GUIDE, ctx(BUILT_GUIDE, UNBUILT_ALL(BUILT_GUIDE)), 0.4);
  // parallelogram: the straight-path demo is the guide pulley alone over the cogs (no chain: it would not follow the pulley), then the chain and the real parts come back
  pushN(B("parallelogram").startFrame - sec(0.2), [...COGS, ...REAR_WHEEL, ...RD_GUIDE], [...UNBUILT_ALL(BUILT_GUIDE), ...CHAIN], 0.4);
  pushN(demoB, BUILT_GUIDE, UNBUILT_ALL(BUILT_GUIDE), 0.5);
  pushN(dropPg, BUILT_PG, UNBUILT_ALL(BUILT_PG), 0.3);
  pushN(c.slSmall - sec(0.2), BUILT_PG, UNBUILT_ALL(BUILT_PG), 0.3);
  const dropCage = c.slSecond - sec(0.2);
  pushN(dropCage, BUILT_CAGE, UNBUILT_ALL(BUILT_CAGE), 0.3);
  const dropCable = B("cable").startFrame - sec(0.1);
  // cable / index: the split screen (lever on top, derailleur below); the ghost context is the whole bike without the spokes (they smear into white streaks in the swing)
  // the right brake lever is the rider's shifter: solid in the split screen (it is the lever panel's subject)
  const SPLIT_SOLID: PartId[] = [...BUILT_CABLE, "brake_lever_right"];
  push(dropCable, SPLIT_SOLID, noSpokes(ctx(SPLIT_SOLID, UNBUILT_ALL(BUILT_CABLE), true)), 0.3);
  const dropScrews = c.lmScrews - sec(0.6);
  push(dropScrews, BUILT_ALL, ctx(BUILT_ALL, []), 0.3);
  // payoff: the whole bike solid (the Ghost context turns solid)
  push(B("payoff").startFrame - sec(0.4), WHOLE, [], 1.2);
  // recap: the derailleur (+ cassette, chain) solid, the rest of the bike steps back as Ghost
  push(B("recap").startFrame - sec(0.05), [...RD_ALL, ...COGS, ...CHAIN], minus(WHOLE, [...RD_ALL, ...COGS, ...CHAIN, ...REAR_WHEEL_FULL]), 0.3);
  // teaser: both chainrings and the cassette (+ chain) solid, the rest Ghost
  push(B("teaser").startFrame - sec(0.4), [...COGS, ...CHAIN, "chainring_big", "chainring_small"], minus(WHOLE, [...COGS, ...CHAIN, "chainring_big", "chainring_small", ...REAR_WHEEL_FULL]), 1.2);
  const focus: FocusKeyframe[] = L1.map((e) => ({ frame: e.frame, states: e.states, fadeS: e.fadeS }));

  // placeholders: the unbuilt derailleur parts (and the cable + shifter) as Ghost where they will land, until their solid twin has dropped in
  const PL: FocusKeyframe[] = [];
  const placeAt = (frame: number, ghost: PartId[], fadeS = 0.4) => PL.push({ frame, states: state([], ghost), fadeS });
  placeAt(0, []);
  placeAt(B("cogs").startFrame - sec(0.1), UNBUILT_ALL(BUILT0), 0.6);
  placeAt(c.gdGuide + sec(0.8), UNBUILT_ALL(BUILT_GUIDE), 0.3);
  placeAt(B("parallelogram").startFrame - sec(0.2), [], 0.3); // the straight-path demo has nothing else in it
  placeAt(demoB, UNBUILT_ALL(BUILT_GUIDE), 0.5);
  placeAt(dropPg + sec(0.8), UNBUILT_ALL(BUILT_PG), 0.3);
  placeAt(dropCage + sec(0.8), UNBUILT_ALL(BUILT_CAGE), 0.3);
  placeAt(dropCable + sec(0.8), UNBUILT_ALL(BUILT_CABLE), 0.3);
  placeAt(dropScrews + sec(0.8), [], 0.3);
  placeAt(B("payoff").startFrame - sec(0.4), [], 0.4);
  const placeholders = PL;

  // ---- Highlights (orange rim on the part being named) -----------------------------------------------------------------------------
  const hl = (idList: string | string[], from: number, to?: number, color?: string): HighlightSpan => ({ ids: idList, from, to, color });
  const palette = bible.palette;
  const highlights: HighlightSpan[] = [
    hl("guide_pulley", c.gdGuide - sec(0.05), c.gdCog),
    hl("rd_parallelogram", c.pgParallelogram - sec(0.1), c.pgSideways - sec(0.2)),
    hl("tension_pulley", c.slSecond + sec(0.05), c.slArm + sec(0.9)),
    // the lever the rider pushes lights up while it is pushed (the brake lever = bigger cog, the small lever = smaller cog); the cable while it is named
    hl("brake_lever_right", c.cbSideways - sec(0.15), cbB + sec(0.3)),
    hl("cable_shift", c.cbPull - sec(0.1), cbB + sec(0.3)),
    hl("shifter_right", c.cbSmall - sec(0.15), cbD + sec(0.3)),
    hl("brake_lever_right", ixT[0] - sec(0.2), ixT[2] + IX_DUR + sec(0.3)),
    hl("shifter_right", ixE - IX_LAG - sec(0.2), ixE + sec(0.75)),
    hl("limit_screws", c.lmScrews - sec(0.05), speechEnd("limits") - sec(0.1)),
    // recap: each checklist item lights its part as it lands (human 2026-12-22: "the recap is not showing anything, just a checklist and a voice")
    hl(RD_GUIDE, c.reGuide - sec(0.05), c.reSlanted - sec(0.15)),
    hl(RD_PARALLELOGRAM, c.reSlanted - sec(0.05), c.reSpring - sec(0.15)),
    hl(["rd_cage", "tension_pulley"], c.reSpring - sec(0.05), c.reCable - sec(0.15)),
    hl("cable_shift", c.reCable - sec(0.05), speechEnd("recap") - sec(0.1)),
    // teaser: both chainrings and the cassette light up, then two pairs of combinations with nearly the same ratio glow in the same colour (the closest two of the 22:
    // 34x13 = 2.615 and 50x19 = 2.632 (0.6 % apart) in orange; 34x14 = 2.429 and 50x21 = 2.381 (2 % apart) in teal). Never a count on screen (episode.yaml research notes).
    hl(["chainring_big", "chainring_small", "cassette"], c.tzGears - sec(0.1), c.tzAlmost - sec(0.5)),
    hl(["chainring_small", "cog_13", "chainring_big", "cog_19"], c.tzAlmost - sec(0.3), c.tzSame - sec(0.1), palette.accent),
    hl(["chainring_small", "cog_14", "chainring_big", "cog_21"], c.tzSame, speechEnd("teaser") - sec(0.3), palette.pair_b),
  ];

  // ---- Motion: drop-ins of the new parts, the straight-path guide demo -----------------------------------------------------------------
  const DROP = 1.8; // world units above the landing spot
  const DROP_S = sec(0.8);
  const guideAtS = (s: number) => {
    const d = driveOf(s);
    const a = getDrive(d.drive);
    const b = d.driveTo ? getDrive(d.driveTo) : a;
    return { x: lerp(a.guide[0], b.guide[0], d.blend), y: lerp(a.guide[1], b.guide[1], d.blend) };
  };
  /** In the demo the guide pulley slides sideways at the height that is right for the BIG cog: it has no parallelogram yet. The offset cancels the real guide's move. */
  const demoK = (f: number): number => smooth(prog(f, demoA - sec(0.2), demoA + sec(0.1))) * (1 - smooth(prog(f, dropPg, dropPg + sec(0.9))));
  const guideBig = guideAtS(LAST);
  const motionAt = (f: number): BikeMotion => {
    const m: BikeMotion = {};
    const drop = (start: number, list: PartId[]) => {
      const k = dropK(f, start, DROP_S);
      if (k > 0) for (const id of list) m[id] = { dy: DROP * k };
    };
    drop(c.gdGuide, RD_GUIDE);
    drop(dropPg + sec(0.1), RD_PARALLELOGRAM);
    drop(dropCage + sec(0.1), RD_CAGE);
    drop(dropCable + sec(0.1), CABLE);
    drop(dropScrews + sec(0.1), RD_SCREWS);
    const k = demoK(f);
    if (k > 0.001) {
      const g = guideAtS(sArr[idx(f)]);
      m.guide_pulley = { ...(m.guide_pulley ?? {}), dx: (guideBig.x - g.x) * MMU * k, dy: ((guideBig.y - g.y) * MMU * k) + (m.guide_pulley?.dy ?? 0) };
    }
    return m;
  };

  // ---- Spec tags and callouts (text from episode.yaml) -------------------------------------------------------------------------------
  const MR = bible.cards.min_read ?? { min_s: 1.5, per_word_s: 0.3, plus_s: 0.5 };
  const readFrames = (text: string): number => {
    const words = text.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
    return sec(Math.max(MR.min_s, MR.per_word_s * words + MR.plus_s));
  };
  const cardStart: Record<string, number> = {
    "hook-title": rel("hook-title", 0.05),
    cogs: c.cgCogs - sec(0.1),
    guide: c.gdClimbs - sec(0.35),
    slack: c.slSecond - sec(0.2),
    limits: rel("limits", 0.05),
    payoff: rel("payoff", 0.05),
    recap: rel("recap", 0.2),
    teaser: rel("teaser", 0.3),
  };
  const CARD_EXTRA = sec(0.2);
  const cards: CardSpec[] = [];
  for (const bt of timing.beats) {
    const cs = cardData[bt.id];
    if (!cs || cs.length === 0 || cardStart[bt.id] === undefined) continue;
    const start = cardStart[bt.id];
    const read = readFrames(cs[0].text);
    const last = bt.id === "teaser" ? bt.endFrame - sec(endHoldS) : bt.id === "payoff" ? bt.endFrame - sec(0.1) : bt.id === "recap" ? bt.endFrame - sec(0.12) : bt.endFrame - sec(0.22);
    const holdsWholeBeat = ["hook-title", "payoff", "recap", "teaser"].includes(bt.id);
    const stop = holdsWholeBeat ? last : start + read + CARD_EXTRA;
    const recapItems = cs[0].type === "recap" ? cs[0].text.split("|").map((x) => x.trim()).filter(Boolean) : undefined;
    const recapLand = recapItems ? [c.reGuide, c.reSlanted, c.reSpring, c.reCable].slice(0, recapItems.length) : undefined;
    cards.push({ variant: cs[0].type, text: cs[0].text, start, end: Math.max(stop, start + read), items: recapItems, landFrames: recapLand });
  }

  const calloutPlan: Record<string, { part: string; anchor: string; start: number; end?: number; offset: [number, number] }[]> = {
    guide: [{ part: "guide_pulley", anchor: "guide_pulley", start: c.gdGuide + sec(0.9), end: c.gdCog + sec(0.5), offset: [250, 250] }],
    parallelogram: [{ part: "rd_parallelogram", anchor: "rd_parallelogram", start: c.pgParallelogram, end: c.pgSideways - sec(0.1), offset: [-200, -250] }],
    slack: [{ part: "tension_pulley", anchor: "tension_pulley", start: c.slArm - sec(0.5), end: c.slSwings - sec(0.2), offset: [-250, 250] }],
    limits: [{ part: "limit_screws", anchor: "limit_screws", start: c.lmScrews + sec(0.7), end: c.lmSmallest - sec(0.1), offset: [150, -230] }],
  };
  const callouts: CalloutSpec[] = [];
  for (const bt of timing.beats) {
    for (const p of calloutPlan[bt.id] ?? []) {
      const label = calloutData[bt.id]?.[p.part];
      if (!label) continue;
      const cEnd = Math.max(p.end ?? bt.endFrame - sec(0.1), p.start + readFrames(label));
      const ringed = highlights.some((h) => (Array.isArray(h.ids) ? h.ids : [h.ids]).includes(p.part) && h.from < cEnd && (h.to ?? Infinity) > p.start);
      callouts.push({ anchor: p.anchor, label, start: p.start, end: cEnd, offset: p.offset, marker: !ringed });
    }
  }

  // ---- Frame state ------------------------------------------------------------------------------------------------------------------
  /** One push of a lever (0..1): in over 0.35 s from `from`, held, back over 0.35 s from `to`. */
  const pushHeld = (f: number, from: number, to: number): number => ease("inout", prog(f, from, from + sec(0.35))) * (1 - ease("inout", prog(f, to, to + sec(0.35))));
  const releaseOf = (f: number): number =>
    Math.max(pushHeld(f, c.cbSmall - sec(0.1), cbD + sec(0.1)), Math.sin(Math.PI * clamp01((f - (ixE - IX_LAG - sec(0.1))) / (IX_DUR + sec(0.2)))));
  const pullOf = (f: number): number => {
    // cable beat: the brake lever is pushed on "sideways" and held while the chain climbs
    const held = pushHeld(f, c.cbSideways - sec(0.1), cbB + sec(0.1));
    // index: one pulse per click
    let clicks = 0;
    for (const t of ixT) clicks = Math.max(clicks, Math.sin(Math.PI * clamp01((f - (t - sec(0.1))) / (IX_DUR + sec(0.2)))));
    return Math.max(held, clicks);
  };
  const fxAt = (f: number): Fx => ({
    push: smooth(prog(f, c.cgSideways - sec(0.9), c.cgSideways - sec(0.5))) * (1 - smooth(prog(f, end("cogs") - sec(0.6), end("cogs") - sec(0.2)))),
    // ends once the chain has climbed: still on when the small lever lets the cable go, it said "pull" over "let go" (rough cut r22)
    pull: smooth(prog(f, c.cbPull - sec(0.1), c.cbPull + sec(0.3))) * (1 - smooth(prog(f, cbB + sec(0.4), cbB + sec(0.8)))),
    spring: smooth(prog(f, c.cbSpring - sec(0.1), c.cbSpring + sec(0.3))) * (1 - smooth(prog(f, end("cable") - sec(0.6), end("cable") - sec(0.2)))),
    stop: Math.max(
      Math.max(0, 1 - Math.abs(f - (lmB + sec(0.15))) / sec(0.7)),
      Math.max(0, 1 - Math.abs(f - (lmD + sec(0.15))) / sec(0.7)),
    ),
  });
  const roadKeys: Key[] = [
    [0, 1],
    [c.hkJumps + sec(0.5), 1],
    [c.hkHow, 0, "inout"],
    [c.titleBuild - sec(0.3), 0],
    [c.titleBuild + sec(1.5), 1, "inout"],
    [B("payoff").startFrame - sec(0.3), 1],
    [B("payoff").startFrame + sec(1.2), 0, "inout"],
    [B("recap").startFrame, 0],
    [B("recap").startFrame + sec(0.8), 1, "inout"],
    [B("teaser").startFrame - sec(0.4), 1],
    [B("teaser").startFrame + sec(1.2), 0, "inout"],
  ];
  const roadDropAt = (f: number): number => track(roadKeys, f);

  const arrowsAt = (f: number, fx: Fx): ArrowSpec[] => {
    const out: ArrowSpec[] = [];
    if (fx.push > 0.01) {
      // cogs: from the chain's cog, inboard to the next one (the 30): beside the chain where it leaves the top of the cog
      const i0 = 9;
      const y = AY + tipRadius(DIMS.CASSETTE[i0]) + 24;
      out.push({ from: [AX + 6, y, DIMS.cogZ(i0) + 22], to: [AX + 6, y, DIMS.cogZ(i0 + 1) - 20], alpha: fx.push, color: "accent", width: 7 });
    }
    if (fx.pull > 0.01 || fx.spring > 0.01) {
      const s = sArr[idx(f)];
      const g = rdAt(s);
      const p = rdLinkAt(g.z - Z_CH).pins[2];
      // along the cable, not along z: from the derailleur close-up (az about -52) a z arrow points at the lens and reads as a blob (rough cut r01).
      // The cable pull runs forward (+x, towards the shifter) above the cable; the spring's pull back runs rearward below it.
      if (fx.pull > 0.01) out.push({ from: [p[0] + 35, p[1] + 4, p[2]], to: [p[0] + 105, p[1] + 4, p[2]], alpha: fx.pull, color: "accent", width: 7 });
      if (fx.spring > 0.01) out.push({ from: [p[0] + 105, p[1] - 34, p[2]], to: [p[0] + 35, p[1] - 34, p[2]], alpha: fx.spring, color: "pair_b", width: 7 });
    }
    // the chain's way (z, across the cogs) at the guide pulley: up to the bigger cogs on the cable pull and each click, down on the small lever's click.
    // Only where the camera looks from behind (the cable climb, the index beat): from the side a z arrow points at the lens. Two cogs are only ~8 mm
    // apart, so the arrow is longer than the step (76 mm) to read.
    const g = rdAt(sArr[idx(f)]);
    const sg = Math.sign(DIMS.cogZ(LAST) - DIMS.cogZ(0));
    const A: Vec3 = [g.guide[0] - 30, g.guide[1], g.z - 38 * sg];
    const Bz: Vec3 = [g.guide[0] - 30, g.guide[1], g.z + 38 * sg];
    const pulse = (t: number): number => Math.sin(Math.PI * clamp01((f - (t - sec(0.2))) / sec(1.2)));
    let up = fx.pull;
    for (const t of ixT) up = Math.max(up, pulse(t));
    if (up > 0.01) out.push({ from: A, to: Bz, alpha: up, color: "accent", width: 7 });
    const dn = pulse(ixE);
    if (dn > 0.01) out.push({ from: Bz, to: A, alpha: dn, color: "pair_b", width: 7 });
    return out;
  };

  const frame = (f: number): FrameState => {
    const i = idx(f);
    const d = driveOf(sArr[i]);
    const fx = fxAt(f);
    return {
      pedalTurns: pedal[i],
      rollAngle: cogAt[i],
      cogAngle: cogAt[i],
      ringAngle: f >= 1 ? ringAt[i] : undefined,
      wheelBlur: i > 0 ? Math.abs(cogAt[i] - cogAt[i - 1]) : 0,
      drive: d.drive,
      driveTo: d.driveTo,
      blend: d.blend,
      shift: sArr[i],
      motion: motionAt(f),
      shifterPull: pullOf(f),
      shifterRelease: releaseOf(f),
      roadDrop: Math.min(1, roadDropAt(f)),
      scroll: scroll[i],
      fx,
      arrows: arrowsAt(f, fx),
    };
  };

  // ---- Camera --------------------------------------------------------------------------------------------------------------------------
  interface Shot {
    at: number;
    move: number;
    pts: (f: number) => Vec3[];
    az: number;
    el: number;
    drift?: number;
    hold?: number;
    fill?: number;
    top?: number;
    bottom?: number;
    /** Right edge of the subject zone (fraction of the width): the lever panel keeps the lever left of the gear counter. */
    right?: number;
    panLead?: boolean;
    panAhead?: number;
    /** A cut (no camera move) at `at`, on a sentence boundary: used where the camera limits cannot reach the next framing in time. */
    cut?: boolean;
    /** A swing of the split screen's derailleur panel: may turn at the bible's `swing_max_deg_per_s` (human 2026-12-22: "current is too shy"). */
    swing?: boolean;
  }
  const mm = (x: number, y: number, z = 0): Vec3 => [x * MMU, y * MMU, z * MMU];
  const bikeShot = (pts: Vec3[]) => (f: number): Vec3[] => pts.map((p) => toWorld(p, f));
  const ring = (cx: number, cy: number, r: number, z: number, n = 16): Vec3[] => Array.from({ length: n }, (_, k) => mm(cx + r * Math.cos((k / n) * Math.PI * 2), cy + r * Math.sin((k / n) * Math.PI * 2), z));
  /** Guide / tension pulley positions (bike frame, mm) of cog index s, and the z of its chain plane. */
  const rdAt = (s: number) => {
    const d = driveOf(s);
    const a = getDrive(d.drive);
    const b = d.driveTo ? getDrive(d.driveTo) : a;
    const l = (p: [number, number], q: [number, number]): [number, number] => [lerp(p[0], q[0], d.blend), lerp(p[1], q[1], d.blend)];
    return { guide: l(a.guide, b.guide), tension: l(a.tension, b.tension), pivot: l(a.pivot, b.pivot), z: lerp(a.cogZ, b.cogZ, d.blend) };
  };
  /** The cassette with air round it. */
  const CASS = (r: number): Vec3[] => [...ring(AX, AY, r, -2, 20), ...ring(AX, AY, r, Z_CH + 14, 20)];
  /** The cassette and the guide pulley (the cold open, the guide close-ups): the guide is below the cassette, the chain climbs between them. */
  const cassGuide = (s: number, r = 56): Vec3[] => {
    const g = rdAt(s);
    return [...CASS(r), ...ring(g.guide[0], g.guide[1], 20, g.z - 8, 8), ...ring(g.guide[0], g.guide[1], 20, g.z + 14, 8)];
  };
  /** The cassette and the whole derailleur (guide, tension, P-knuckle, B-knuckle) at cog `s`. */
  const cassRd = (s: number, r = 52): Vec3[] => {
    const g = rdAt(s);
    const l = rdLinkAt(g.z - Z_CH);
    return [
      ...CASS(r),
      ...ring(g.guide[0], g.guide[1], 20, g.z - 8, 8),
      ...ring(g.tension[0], g.tension[1], 20, g.z - 8, 8),
      ...ring(g.tension[0], g.tension[1], 20, g.z + 14, 8),
      mm(l.pins[0][0], l.pins[0][1], l.pins[0][2] + 14),
      mm(l.pins[2][0], l.pins[2][1], l.pins[2][2] + 14),
    ];
  };
  /** Everything the derailleur can reach: both ends of its travel. */
  const RD_TRAVEL: Vec3[] = [...cassRd(0), ...cassRd(LAST)];
  const dyn = (make: (f: number) => Vec3[]) => (f: number): Vec3[] => make(f).map((p) => toWorld(p, f));
  /** The hook's cold open: the cassette and the guide pulley, the chain climbs between cogs (both ends of the two cold-open / `jumps` shifts in frame). */
  const COLD_OPEN: Vec3[] = [...cassGuide(7, 62), ...cassGuide(9, 62)];
  /** The finished bike's drivetrain side. */
  const DRIVE_WIDE: Vec3[] = DRIVETRAIN_POINTS;
  /** The B-knuckle / P-knuckle / limit screw block (the limits close-up): both ends of the travel. */
  const RD_BODY: Vec3[] = [
    ...[0, LAST].flatMap((s) => {
      const g = rdAt(s);
      const l = rdLinkAt(g.z - Z_CH);
      return [...l.pins.map((p) => mm(p[0], p[1], p[2] + 12)), ...ring(g.guide[0], g.guide[1], 18, g.z + 10, 6)];
    }),
    mm(AX - 38, AY - 13, 76),
  ];

  /** The right brake/shift lever (hood, brake lever, small lever, and where both swing to): a box from the anchor (bike frame, mm offsets). */
  const SHIFTER_PTS: Vec3[] = (() => {
    const a = PART_ANCHORS.shifter_right!.at;
    return [-120, 0].flatMap((dx) => [-65, 100].flatMap((dy) => [-45, 25].map((dz): Vec3 => [a[0] + dx * MMU, a[1] + dy * MMU, a[2] + dz * MMU])));
  })();
  /** The derailleur and the cassette over the range the cable / index beats use (19T..30T). */
  const RD_CABLE: Vec3[] = [...cassRd(6), ...cassRd(9)];
  /** Slack: cassette, both ends of the cage swing and the first stretch of the lower chain run. */
  const SLACK_PTS: Vec3[] = [...cassRd(6), ...cassRd(LAST), mm(AX + 190, AY - 85, Z_CH), mm(AX + 190, AY - 5, Z_CH)];
  /** The two limit screws (15 mm) with the derailleur body round them: tight enough to read the pair, wide enough that the low-poly body does not fill the frame. */
  const SCREWS_PTS: Vec3[] = [-1, 1].flatMap((dx) => [-1, 1].flatMap((dy) => [-1, 1].map((dz): Vec3 => mm(LIMIT_SCREWS_AT[0] + dx * 45, LIMIT_SCREWS_AT[1] + dy * 45, LIMIT_SCREWS_AT[2] + dz * 30))));

  /** The split screen of `cable` + `index` (bible `overlays.split_screen`): lever panel above `SPLIT_Y`, derailleur panel below; each panel's subject zone. */
  const SPLIT_Y = bible.overlays?.split_screen?.y ?? 0.335;
  const SPLIT_LOW = { top: SPLIT_Y + 0.025, bottom: bible.safe_zones.stage_zone[1] + 0.02 };
  const split = { from: B("cable").startFrame, to: B("limits").startFrame };
  /** The lever panel: the rider's view of the right lever from behind the bar, looking down at the brake lever and the small lever behind it. */
  const topShots: Shot[] = [{ at: split.from, move: 0, cut: true, pts: bikeShot(SHIFTER_PTS), az: -95, el: 22, fill: 0.92, top: 0.075, bottom: SPLIT_Y - 0.015, right: 0.66 }];

  const shots: Shot[] = [
    // hook: COLD OPEN, close on the cassette and the guide pulley (the chain climbs one cog); the camera pulls out to the wide three-quarter on "How?"
    { at: 0, move: 0, pts: dyn(() => COLD_OPEN), az: -38, el: 9, hold: 0, fill: 0.95 },
    { at: B("hook").endFrame - sec(0.1), move: 3.8, pts: bikeShot(BIKE_POINTS), az: -34, el: 15, fill: 0.95 },
    // hook-title: push in towards the cassette (arrives as the title card lands)
    { at: B("cogs").startFrame + sec(2.0), move: 3.8, pts: dyn(() => cassGuide(9, 58)), az: -40, el: 11, fill: 0.95 },
    // cogs: rear three-quarter, the cassette centred with the chain on it (it holds for the sideways arrow)
    // cogs: the camera swings round to the side so the sideways arrow lies across the cogs (z runs across the picture)
    { at: c.cgSideways - sec(0.9), move: 2.0, pts: dyn(() => cassGuide(9, 58)), az: -62, el: 14, fill: 0.95 },
    // guide: close on the cog and the pulley, then a slow orbit round to the front (the beat break watches the climb from the side)
    { at: c.gdGuide + sec(1.2), move: 2.5, pts: dyn(() => cassGuide(9, 50)), az: -30, el: 6, fill: 0.95, drift: 0 },
    { at: c.gdMoving - sec(0.4), move: 3.0, pts: dyn(() => cassGuide(9.5, 46)), az: -62, el: 12, fill: 0.95 },
    { at: climb0 - sec(0.1), move: 1.2, pts: dyn(() => [...CASS(46), ...cassGuide(10, 46)]), az: -70, el: 14, fill: 0.95 },
    // parallelogram: from behind, level with the cassette, so the slant reads
    { at: B("parallelogram").startFrame + sec(0.5), move: 2.4, pts: bikeShot(RD_TRAVEL), az: -72, el: 6, fill: 0.95 },
    // slack: the drive side (a cut at the beat start: the camera limits cannot swing from behind the cassette to the side in time), tight on cassette + derailleur + the lower chain run
    { at: B("slack").startFrame, move: 0, cut: true, pts: bikeShot(SLACK_PTS), az: -14, el: 6, fill: 0.88 },
    // cable + index: the SPLIT SCREEN's derailleur panel (layout 17 "tilt-up", human 2026-12-22): side -> up and round to the rear for the climb ->
    // side for the drop -> rear for the clicks, each arrival ~0.3 s before the chain moves so it holds while the chain moves. The lever panel: `topShots`.
    { at: B("cable").startFrame, move: 0, cut: true, pts: bikeShot(RD_CABLE), az: -15, el: 5, fill: 0.85, ...SPLIT_LOW },
    { at: cbA - sec(0.6), move: 3.0, swing: true, pts: bikeShot(RD_CABLE), az: -82, el: 30, fill: 1.05, ...SPLIT_LOW },
    { at: cbC - sec(0.3), move: 2.6, swing: true, pts: bikeShot(RD_CABLE), az: -15, el: 5, fill: 0.9, ...SPLIT_LOW },
    { at: ixT[0] + IX_LAG - sec(0.3), move: 2.0, swing: true, pts: bikeShot(RD_CABLE), az: -65, el: 22, fill: 1.0, ...SPLIT_LOW },
    { at: ixT[1] + IX_LAG - sec(0.3), move: 1.5, swing: true, pts: bikeShot(RD_CABLE), az: -80, el: 28, fill: 1.15, ...SPLIT_LOW },
    { at: ixT[2] + IX_LAG - sec(0.3), move: 1.5, swing: true, pts: bikeShot(RD_CABLE), az: -70, el: 18, fill: 1.3, ...SPLIT_LOW },
    // limits: the beat opens on the two screws, then a cut to the derailleur for the sweeps
    { at: B("limits").startFrame, move: 0, cut: true, pts: bikeShot(SCREWS_PTS), az: -55, el: 10, fill: 0.95 },
    { at: lmCut, move: 0, cut: true, pts: bikeShot(RD_TRAVEL), az: -52, el: 12, fill: 0.95 },
    // payoff: pull back to the whole bike, slow orbit
    { at: rel("payoff", 2.3), move: 3.2, pts: bikeShot(BIKE_POINTS), az: -22, el: 12, fill: 0.92, drift: 4 },
    // recap: the derailleur close-up. It opens from the rear three-quarter, where the guide wheel shows (from -36 it hides behind the cassette;
    // human r22: "the recap is not showing anything"), and turns to the drive side as the parallelogram is named
    { at: B("recap").startFrame, move: 0, cut: true, pts: bikeShot(RD_TRAVEL), az: -62, el: 12, fill: 0.92 },
    { at: c.reSlanted + sec(1.9), move: 1.6, pts: bikeShot(RD_TRAVEL), az: -36, el: 10, fill: 0.92, drift: 6 },
    // teaser: wide on the drivetrain
    { at: B("teaser").startFrame + sec(1.2), move: 3.0, pts: bikeShot(DRIVE_WIDE), az: -18, el: 8, fill: 0.95, top: 0.26, bottom: 0.66 },
    // brand closer: the same view stepped back so the drivetrain sits above the closer text stack
    { at: closerStart + sec(0.6), move: 1.7, pts: bikeShot(DRIVE_WIDE), az: -18, el: 8, fill: 0.92, top: 0.29, bottom: 0.425 },
  ];

  const CAM = {
    maxDeg: bible.look.camera?.max_deg_per_s ?? 20,
    maxDegSwing: bible.look.camera?.swing_max_deg_per_s ?? bible.look.camera?.max_deg_per_s ?? 20,
    maxZoom: bible.look.camera?.max_zoom_per_s ?? 0.6,
    maxPan: bible.look.camera?.max_pan_per_s ?? 0.5,
    minMove: bible.look.camera?.min_move_s ?? 0.9,
    hold: bible.look.camera?.hold_s ?? 0.6,
    ramp: bible.look.camera?.drift_ramp_s ?? 0.8,
  };
  const camEase = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
  const PEAK = Math.PI / 2;
  const DRIFT_S = 4;

  /** The camera of one shot list (the main camera, and the split screen's lever panel). */
  const cameraOf = (shots: Shot[]) => {
    const orbitOf = (sh: Shot, f: number, width: number, height: number) => {
      const rect: PixelRect = stageRect(bible.safe_zones, width, height);
      if (sh.top !== undefined) rect.y0 = sh.top * height;
      if (sh.bottom !== undefined) rect.y1 = sh.bottom * height;
      if (sh.right !== undefined) rect.x1 = sh.right * width;
      const u = (f - sh.at) / FPS - (sh.hold ?? CAM.hold);
      const r = CAM.ramp;
      const T = DRIFT_S;
      const drift = sh.drift && u > 0 ? sh.drift * (u < r ? (u * u) / (2 * r) : u < T - r ? u - r / 2 : u < T ? T - 1.5 * r + (u - (T - r)) - ((u - (T - r)) ** 2) / (2 * r) : T - r) : 0;
      return fitOrbit({ points: sh.pts(f), azimuth: sh.az + drift, elevation: sh.el, fov: FOV, rect, width, height, fill: sh.fill ?? 0.95 });
    };

    const moveNeeds = (k: number, width: number, height: number) => {
      const sh = shots[k];
      const a = orbitOf(shots[k - 1], sh.at, width, height);
      const bb = orbitOf(sh, sh.at, width, height);
      const deg = Math.hypot(bb.azimuth - a.azimuth, bb.elevation - a.elevation);
      const zoom = Math.abs(Math.log(bb.distance / a.distance));
      const pan = Math.hypot(bb.target[0] - a.target[0], bb.target[1] - a.target[1], bb.target[2] - a.target[2]) / Math.min(a.distance, bb.distance);
      const needS = PEAK * Math.max(deg / (sh.swing ? CAM.maxDegSwing : CAM.maxDeg), zoom / CAM.maxZoom, pan / CAM.maxPan);
      return { deg, zoom, pan, needS };
    };
    const planCache = new Map<string, number[]>();
    const movePlan = (width: number, height: number): number[] => {
      const key = `${width}x${height}`;
      let p = planCache.get(key);
      if (!p) {
        p = shots.map((sh, k) => (k === 0 || sh.cut ? 0 : sec(Math.max(sh.move, CAM.minMove, moveNeeds(k, width, height).needS))));
        planCache.set(key, p);
      }
      return p;
    };

    const cameraOrbit = (f: number, width: number, height: number): OrbitParams => {
      const plan = movePlan(width, height);
      let k = 0;
      for (let i = 1; i < shots.length; i++) if (f >= shots[i].at - plan[i]) k = i;
      const cur = shots[k];
      let orbit = orbitOf(cur, f, width, height);
      if (k > 0 && plan[k] > 0) {
        const t = prog(f, cur.at - plan[k], cur.at);
        if (t < 1) {
          const a = orbitOf(shots[k - 1], f, width, height);
          const e = camEase(t);
          const lin = lerpOrbit(a, orbit, e);
          const d = a.distance * Math.pow(orbit.distance / a.distance, e);
          let wgt = Math.abs(1 / orbit.distance - 1 / a.distance) < 1e-9 ? e : (1 / d - 1 / a.distance) / (1 / orbit.distance - 1 / a.distance);
          if (cur.panLead && Math.abs(orbit.distance - a.distance) > 1e-9) wgt = (a.distance - d) / (a.distance - orbit.distance);
          if (cur.panAhead) wgt = wgt + cur.panAhead * wgt * (1 - wgt);
          orbit = { ...lin, distance: d, target: [0, 1, 2].map((q) => a.target[q] + (orbit.target[q] - a.target[q]) * wgt) as [number, number, number] };
        }
      }
      return orbit;
    };
    const camera = (f: number, width: number, height: number): CameraPose => orbitPose(cameraOrbit(f, width, height));

    const cameraPlan = (width: number, height: number): CameraMove[] => {
      const plan = movePlan(width, height);
      return shots.map((sh, k) => {
        const n = k === 0 || sh.cut ? { deg: 0, zoom: 0, pan: 0, needS: 0 } : moveNeeds(k, width, height);
        const startFrame = sh.at - plan[k];
        return {
          index: k,
          arriveFrame: sh.at,
          startFrame,
          authoredMoveS: sh.move,
          moveS: plan[k] / FPS,
          stretched: k > 0 && plan[k] > sec(sh.move) + 1,
          deg: n.deg,
          zoom: n.zoom,
          pan: n.pan,
          needS: n.needS,
          holdBeforeS: k === 0 ? 0 : (startFrame - shots[k - 1].at) / FPS,
          az: sh.az,
          el: sh.el,
        };
      });
    };
    return { orbitOf, cameraOrbit, camera, cameraPlan };
  };
  const { cameraOrbit, camera, cameraPlan } = cameraOf(shots);
  const topCamera = cameraOf(topShots).camera;

  // ---- callout anchors ---------------------------------------------------------------------------------------------------------------
  /** Where a part is NOW: the derailleur parts move with the chain, so their anchors come out of the shift state. */
  const anchorAt = (key: string, f: number): { at: Vec3; radius: number } => {
    const s = sArr[idx(f)];
    const g = rdAt(s);
    const l = rdLinkAt(g.z - Z_CH);
    switch (key) {
      case "guide_pulley":
        return { at: mm(g.guide[0], g.guide[1], g.z + 8), radius: 0.28 };
      case "tension_pulley":
        return { at: mm(g.tension[0], g.tension[1], g.z + 8), radius: 0.28 };
      case "limit_screws":
        return { at: mm(LIMIT_SCREWS_AT[0], LIMIT_SCREWS_AT[1], LIMIT_SCREWS_AT[2]), radius: 0.2 };
      case "rd_parallelogram": {
        const p = l.pins;
        return { at: mm((p[0][0] + p[3][0]) / 2, (p[0][1] + p[3][1]) / 2, (p[0][2] + p[3][2]) / 2), radius: 0.4 };
      }
      default: {
        const a = PART_ANCHORS[key as keyof typeof PART_ANCHORS];
        return a ? { at: a.at, radius: a.radius } : { at: mm(AX, AY, 30), radius: 0.3 };
      }
    }
  };
  const calloutAnchor: Ep03Choreo["calloutAnchor"] = (key, f, width, height) => {
    const pose = camera(f, width, height);
    const a = anchorAt(key, f);
    const at = toWorld(a.at, f);
    return { screen: projectToScreen(at, pose, width, height), radius: Math.max(14, projectedRadius(at, a.radius, pose, width, height)) };
  };
  const stopAnchor: Ep03Choreo["stopAnchor"] = (f, width, height) => calloutAnchor("limit_screws", f, width, height);

  const marks: Record<string, number> = {
    ...c,
    hk0, hk1, jump0, jump1, nudge0, nudge1, nudge2, stillA, stillB, climb0, climb1, slowA, slowB, demoA, demoMid, demoB, dropPg, swA, swB, swC, swD, slA, slB, cgA, cgB, cgC, cgD, cbA, cbB, cbC, cbD,
    ix1: ixT[0], ix2: ixT[1], ix3: ixT[2], ixE, lmA, lmB, lmC, lmD, poA, poB, poC, closerStart,
  };

  // progress bar: one segment per build beat (cogs ... limits); it fades in with the title card and out under the closer
  const buildIds = ["cogs", "guide", "parallelogram", "slack", "cable", "index", "limits"];
  const progress = { segments: buildIds.map((id) => ({ startFrame: B(id).startFrame, endFrame: B(id).endFrame })), startFrame: rel("hook-title", 0.05), endFrame: closerStart };

  // the gear counter: fades in with the split screen, lights EASIER / HARDER for a while after each shift of the chain in it
  const LIT = sec(1.6);
  const counter: Ep03Choreo["counter"] = (f) => {
    const alpha = smooth(prog(f, split.from + sec(0.2), split.from + sec(0.6))) * (1 - smooth(prog(f, split.to - sec(0.4), split.to - sec(0.1))));
    let up = 0;
    let down = 0;
    for (const sh of shifts) {
      if (sh.frame < split.from || sh.frame >= split.to || f < sh.frame) continue;
      const k = 1 - clamp01((f - sh.frame) / LIT);
      if (sh.dir > 0) up = Math.max(up, k);
      else down = Math.max(down, k);
    }
    return { alpha, cog: Math.round(sArr[idx(f)]) + 1, up, down };
  };

  return {
    focus, placeholders, highlights, cards, callouts, progress, shifts, marks, frame, camera, cameraOrbit, cameraPlan, calloutAnchor, stopAnchor, toWorld, closerStart,
    demo: { from: demoA, to: dropPg + sec(0.9) },
    split: { ...split, y: SPLIT_Y },
    topCamera,
    counter,
  };
};
