// Episode 4 ("The gear math") choreography: everything the scene needs, as pure functions of the frame, built from the narration timing.
//
// Same machinery as ep03/choreo.ts (read its header): every beat starts when its narration starts and the actions inside a beat hang on the spoken
// words (`cue`). The scene is the reference bike with the detailed rear derailleur (Bike `rdDetail`); no part moves on its own here, the episode is about
// numbers: which ring and cog the chain is on (`steps`), how far the cranks have turned (`pedal`) and what that does to the rear wheel.
//
// Physics. One pedal track drives everything: wheel turns = cranks turns x ring / cog. The road scrolls 2.1 m per wheel turn (canon; the treadmill keeps the
// bike in place), so the rulers, the spoke markers and the cog marker all come from the same `wheel` integral and cannot disagree. The crank speed is kept
// low (0.25 turns/s in close-ups, 0.5 in the riding shots): faster, the chain links and teeth alias and seem to run backwards.
import {
  cueFrame,
  fitOrbit,
  lerpOrbit,
  orbitPose,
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
import { chainPoint } from "../../../../shared/chain";
import { pitchRadiusMm } from "../../../../shared/gear";
import { BIKE_POINTS, DIMS, DRIVETRAIN_POINTS, PART_IDS_ALL, PART_TAGS, chainAdvance, drivetrainAngles, getDrive, type DriveSpec, type PartId } from "../bike";
import type { BuildOptions, CalloutSpec, CameraMove, CardSpec } from "../../../../shared/choreoTypes";
import { clamp01, ease, lerp, prog, smooth, track, type Key } from "../../../../shared/tracks";
import { WHEEL_M, type Gear } from "./overlays";

export const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);

/** The bike stands centred on the road slab (see Ep01/Ep02 BIKE_X): the rear tyre contact point. */
export const BIKE_X = -0.88;
export const FOV = 24;
const REAR_X = DIMS.REAR_AXLE[0] * DIMS.MM;
const MMU = DIMS.MM;
const [AX, AY] = DIMS.REAR_AXLE;
const [BBX, BBY] = DIMS.BB;
/** World units one wheel turn covers on the road (2.1 m, the number the episode says). */
export const TURN_U = WHEEL_M * 10;
/** Z of the ruler on the road, beside the bike (world units). */
export const RULER_Z = 1.6;

// --- part sets ---------------------------------------------------------------------------------------------------------
const ids = (...keys: string[]): PartId[] => PART_IDS_ALL.filter((id) => keys.includes(id) || (PART_TAGS[id] as readonly string[]).some((t) => keys.includes(t)));
const uniq = <T,>(a: T[]): T[] => [...new Set(a)];
const minus = <T,>(a: T[], b: T[]): T[] => a.filter((x) => !b.includes(x));
const WHOLE = [...PART_IDS_ALL];
const COGS = ids("cassette");
const RINGS: PartId[] = ["chainring_big", "chainring_small"];
const RD: PartId[] = ids("derailleur");
const CRANK_R: PartId[] = ["crank_right", "pedal_right"];
const CRANKS: PartId[] = ["crank_right", "crank_left", "pedal_right", "pedal_left"];
const REAR_WHEEL = ids("wheel_rear");
const NO_SPOKES: PartId[] = ["spokes_rear"];
const DRIVE: PartId[] = uniq([...RINGS, ...CRANKS, ...COGS, "chain", ...RD, "derailleur_front"]);

// --- gears --------------------------------------------------------------------------------------------------------------
type Cog = DriveSpec["cog"];
const g = (ring: 34 | 50, cog: Cog): DriveSpec => ({ ring, cog, rd: true, swing: true });
const ratioOf = (s: DriveSpec): number => s.ring / s.cog;

export interface SceneState {
  pedalTurns: number;
  rollAngle: number;
  cogAngle: number;
  ringAngle: number | undefined;
  wheelBlur: number;
  drive: DriveSpec;
  driveTo?: DriveSpec;
  blend: number;
  /** One marked spoke on the rear wheel. */
  spoke: { alpha: number; angle: number; r0: number; r1: number; w?: number; z?: number };
}

export interface FrameState extends SceneState {
  /** 0..1: the road slab sinks out of the views that do not want it. */
  roadDrop: number;
  /** Treadmill: how far the road has moved under the bike (world units). */
  scroll: number;
  /** The turn marker on the cog (`ratio`). */
  cogMark: { alpha: number; angle: number; flash: number; at: Vec3 };
  /** The distance ruler on the road: from the start mark `x0` to the rear contact `x1` (world). */
  ruler: { alpha: number; x0: number; x1: number; color: "pair_a" | "pair_b" } | null;
  /** The teaser's lit link: the two pin centres (world), the pin's wobble (mm) and the glow pulse. */
  link: { alpha: number; a: Vec3; b: Vec3; wobble: [number, number]; pulse: number };
}

export interface RulerTag {
  /** World point the label hangs on, and its offset in px (down = positive). */
  at: Vec3;
  dy: number;
  text: string;
  alpha: number;
}
export interface DimBar {
  from: Vec3;
  to: Vec3;
  dy: number;
  color: "pair_a" | "pair_b";
  alpha: number;
}

export interface LadderState {
  alpha: number;
  reveal: number;
  lit: Gear[];
  litKs: number[];
  current?: Gear;
  focusRow?: { ring: number; k: number };
  left: number;
  top: number;
  width: number;
}

/** The chain line of `overlap` in the world: the cog end and ring end of the upper run, the frame centre line and the parallel to it. */
export interface AngleMark {
  alpha: number;
  straight: number;
  cog: Vec3;
  ring: Vec3;
  centre: [Vec3, Vec3];
  parallel: Vec3;
}

export interface Ep04Choreo {
  focus: FocusKeyframe[];
  highlights: HighlightSpan[];
  topHighlights: HighlightSpan[];
  cards: CardSpec[];
  callouts: CalloutSpec[];
  progress: { segments: { startFrame: number; endFrame: number }[]; startFrame: number; endFrame: number };
  /** Frames where the chain changes gear on screen (not the cuts): the composition puts the quiet lever click on them. */
  shifts: { frame: number; beat: string }[];
  /** Key frames of the actions (for the review scripts / storyboard). */
  marks: Record<string, number>;
  frame: (f: number) => FrameState;
  /** The top panel of the hook's split screen (50x19). */
  topFrame: (f: number) => SceneState;
  camera: (f: number, width: number, height: number) => CameraPose;
  topCamera: (f: number, width: number, height: number) => CameraPose;
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  cameraPlan: (width: number, height: number) => CameraMove[];
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  toWorld: (p: Vec3, f?: number) => Vec3;
  closerStart: number;
  split: { from: number; to: number; y: number };
  counter: (f: number) => { alpha: number; n: number; of: number; pop: number };
  rulerTags: (f: number) => RulerTag[];
  dimBars: (f: number) => DimBar[];
  ladder: (f: number, width: number, height: number) => LadderState | null;
  angleMark: (f: number) => AngleMark | null;
  /** The points that must be on screen for the beat at frame f (for the framing check). */
  subject: (f: number) => Vec3[];
}

export const buildChoreo = ({ timing, bible, cards: cardData, callouts: calloutData, endHoldS = 0 }: BuildOptions): Ep04Choreo => {
  const total = timing.totalFrames;
  const B = (id: string) => timing.byId[id];
  const cue = (id: string, re: RegExp, frac: number, nth = 0) => cueFrame(B(id), re, frac, FPS, nth);
  const end = (id: string) => B(id).endFrame;
  const speechEnd = (id: string) => B(id).speechEndFrame;
  const closerStart = total - sec(endHoldS);

  // ---- cues (the words of the real narration as the ASR wrote them) ---------------------------------------------------------
  const c = {
    hkBig: cue("hook", /^big$/i, 0.12),
    hkSmall: cue("hook", /^small$/i, 0.3),
    hkDifferent: cue("hook", /^different$/i, 0.45),
    hkSame: cue("hook", /^same$/i, 0.75),
    hkWhy: cue("hook", /^why$/i, 0.9),
    ttBuild: cue("hook-title", /^build$/i, 0.15),
    raTeeth: cue("ratio", /^(34|thirty-four)$/i, 0.11),
    raBack: cue("ratio", /^(17|seventeen)$/i, 0.25),
    raOne: cue("ratio", /^one$/i, 0.37),
    raLinks: cue("ratio", /^links$/i, 0.52),
    raChain: cue("ratio", /^chain$/i, 0.56),
    raTwice: cue("ratio", /^twice$/i, 0.76),
    raThats: cue("ratio", /^that's$/i, 0.84),
    diTwo: cue("distance", /^two$/i, 0.0),
    diOur: cue("distance", /^our$/i, 0.14),
    diMetres: cue("distance", /^metres$/i, 0.31),
    diSo: cue("distance", /^so$/i, 0.4),
    diAbout4: cue("distance", /^4$/i, 0.55),
    diMetres2: cue("distance", /^metres$/i, 0.63, 1),
    diDev: cue("distance", /^development$/i, 0.87),
    rgEasiest: cue("range", /^easiest$/i, 0.21),
    rgSmall: cue("range", /^small$/i, 0.3),
    rgBiggest: cue("range", /^biggest$/i, 0.37),
    rgTwo: cue("range", /^2$/i, 0.46),
    rgHardest: cue("range", /^hardest$/i, 0.58),
    rgBig: cue("range", /^big$/i, 0.64),
    rgSmallest: cue("range", /^smallest$/i, 0.71),
    rgNine: cue("range", /^9$/i, 0.78),
    rgFurther: cue("range", /^further$/i, 0.92),
    caWhy: cue("cadence", /^why$/i, 0.03),
    caTypical: cue("cadence", /^typical$/i, 0.29),
    caPedal: cue("cadence", /^pedal$/i, 0.49),
    caHold: cue("cadence", /^hold$/i, 0.59),
    caGears: cue("cadence", /^gears$/i, 0.68),
    ca12: cue("cadence", /^(12|twelve)$/i, 0.77),
    ca50: cue("cadence", /^(50|fifty)$/i, 0.84),
    ldNow: cue("ladder", /^now$/i, 0.0),
    ldScale: cue("ladder", /^scale$/i, 0.14),
    ldSmall: cue("ladder", /^small$/i, 0.21),
    ldBig: cue("ladder", /^big$/i, 0.32),
    ldTop: cue("ladder", /^top$/i, 0.41),
    ldOverlap: cue("ladder", /^overlap$/i, 0.55),
    ld34: cue("ladder", /^(34|thirty-four)$/i, 0.61),
    ld50: cue("ladder", /^(50|fifty)$/i, 0.74),
    ldLess: cue("ladder", /^less$/i, 0.85),
    ovDropping: cue("overlap", /^dropping$/i, 0.13),
    ovThird: cue("overlap", /^third$/i, 0.37),
    ovWith: cue("overlap", /^with$/i, 0.46),
    ovTwin: cue("overlap", /^twin$/i, 0.63),
    ovSo: cue("overlap", /^so$/i, 0.74),
    ovKeeps: cue("overlap", /^keeps$/i, 0.83),
    poBuilt: cue("payoff", /^built$/i, 0.18),
    po22: cue("payoff", /^(22|twenty-two)$/i, 0.36),
    poHow: cue("payoff", /^how$/i, 0.66),
    reTeeth: cue("recap", /^teeth$/i, 0.12),
    reTimes: cue("recap", /^times$/i, 0.37),
    reMetres: cue("recap", /^metres$/i, 0.48),
    reGears: cue("recap", /^gears$/i, 0.64),
    rePace: cue("recap", /^pace$/i, 0.73),
    reAnd: cue("recap", /^and$/i, 0.79),
    reRings: cue("recap", /^rings$/i, 0.83),
    reOverlap: cue("recap", /^overlap$/i, 0.85),
    tzChains: cue("teaser", /^chains$/i, 0.18),
    tzStretch: cue("teaser", /^stretch$/i, 0.41),
    tzReally: cue("teaser", /^really$/i, 0.58),
    tzSo: cue("teaser", /^so$/i, 0.72),
  };

  // ---- cuts and actions -------------------------------------------------------------------------------------------------------
  /** The split screen ends (hard cut to the wide shot) on "Why?". */
  const whyCut = c.hkWhy;
  const split = { from: 0, to: whyCut };
  const easyCut = c.rgEasiest - sec(0.15);
  const hardCut = c.rgHardest - sec(0.45);
  const overlapCut = B("overlap").startFrame;
  const payoffCut = B("payoff").startFrame;
  // the exact crank turns: one pedal turn each in ratio, distance and the two layouts of range
  const ratioA = c.raOne - sec(0.1);
  const ratioB = c.raTwice + sec(0.35);
  const distA = c.diTwo + sec(1.3);
  const distB = c.diMetres2 + sec(0.25);
  const easyA = c.rgSmall - sec(0.05);
  const easyB = c.rgTwo + sec(0.55);
  const hardA = c.rgBig + sec(0.35);
  const hardB = c.rgFurther + sec(0.25);
  const ovShiftA = c.ovKeeps - sec(0.55);
  const ovShiftDur = sec(0.9);

  // ---- which ring and cog the chain is on --------------------------------------------------------------------------------------
  interface Step {
    at: number;
    spec: DriveSpec;
    /** Frames the chain takes to move there (0 = a cut / off screen). */
    dur: number;
  }
  /** `cadence`: up through the gears while "the gears take you from about twelve to almost fifty". */
  const CADENCE_GEARS = [g(34, 24), g(34, 19), g(34, 15), g(50, 19), g(50, 15), g(50, 13), g(50, 11)];
  const caFrom = c.caHold + sec(0.1);
  const caTo = c.ca50 - sec(0.1);
  const PAYOFF_GEARS = [g(34, 17), g(34, 14), g(50, 19), g(50, 15), g(50, 13), g(50, 17)];
  const poFrom = c.po22 + sec(0.1);
  const poTo = speechEnd("payoff") - sec(0.2);
  const steps: Step[] = [
    { at: 0, spec: g(34, 13), dur: 0 }, // hook: the bottom panel
    { at: whyCut, spec: g(34, 17), dur: 0 },
    { at: easyCut, spec: g(34, 30), dur: 0 },
    { at: hardCut, spec: g(50, 11), dur: 0 },
    { at: B("cadence").startFrame + sec(0.3), spec: g(34, 30), dur: sec(0.7) },
    ...CADENCE_GEARS.map((spec, k): Step => ({ at: Math.round(lerp(caFrom, caTo, k / (CADENCE_GEARS.length - 1))), spec, dur: sec(0.35) })),
    { at: c.ld34 - sec(0.1), spec: g(34, 13), dur: sec(0.5) },
    { at: c.ld50 - sec(0.1), spec: g(50, 19), dur: sec(0.5) },
    { at: overlapCut, spec: g(50, 30), dur: 0 },
    { at: ovShiftA, spec: g(34, 21), dur: ovShiftDur },
    ...PAYOFF_GEARS.map((spec, k): Step => ({ at: Math.round(lerp(poFrom, poTo, k / (PAYOFF_GEARS.length - 1))), spec, dur: sec(0.35) })),
    { at: B("recap").startFrame + sec(0.2), spec: g(34, 30), dur: sec(0.6) },
  ];
  for (let i = 1; i < steps.length; i++) if (steps[i].at <= steps[i - 1].at) throw new Error(`ep04: gear steps out of order at ${i}`);
  // every layout the scene can show must close (getDrive throws otherwise)
  for (const s of steps) getDrive(s.spec);
  getDrive(g(50, 19));

  const driveAt = (f: number): { drive: DriveSpec; driveTo?: DriveSpec; blend: number } => {
    let k = 0;
    while (k + 1 < steps.length && steps[k + 1].at <= f) k++;
    const s = steps[k];
    if (k > 0 && s.dur > 0 && f < s.at + s.dur) return { drive: steps[k - 1].spec, driveTo: s.spec, blend: ease("inout", (f - s.at) / s.dur) };
    return { drive: s.spec, blend: 0 };
  };
  const specAt = (f: number): DriveSpec => {
    const d = driveAt(f);
    return d.driveTo && d.blend > 0.5 ? d.driveTo : d.drive;
  };
  const ratioAt = (f: number): number => {
    const d = driveAt(f);
    return d.driveTo ? lerp(ratioOf(d.drive), ratioOf(d.driveTo), d.blend) : ratioOf(d.drive);
  };
  const shifts = steps.filter((s) => s.dur > 0).map((s) => ({ frame: s.at, beat: timing.beats.find((b) => s.at >= b.startFrame && s.at < b.endFrame)?.id ?? "" }));

  // ---- the pedals: cruising speed (turns/s) plus the exact one-turn blocks -------------------------------------------------------
  const V = 0.25;
  const V_RIDE = 0.5;
  const speedKeys: Key[] = [
    [0, V],
    [B("ratio").startFrame - sec(0.1), V],
    [ratioA - sec(0.5), 0, "inout"],
    [B("cadence").startFrame, 0],
    [B("cadence").startFrame + sec(0.8), V_RIDE, "inout"],
    [B("ladder").startFrame, V_RIDE],
    [B("ladder").startFrame + sec(0.8), 0.2, "inout"],
    [payoffCut - 1, 0.2],
    [payoffCut, V_RIDE],
    [B("recap").startFrame, V_RIDE],
    [B("recap").startFrame + sec(0.8), 0.2, "inout"],
    [B("teaser").startFrame, 0.2],
    [B("teaser").startFrame + sec(0.9), 0, "inout"],
  ];
  const N = total + 2;
  const speed = new Float64Array(N);
  for (let f = 0; f < N; f++) speed[f] = track(speedKeys, f) / FPS;
  /** Exactly `turns` crank turns between frames a and b, with 0.4 s ramps. */
  const block = (a: number, b: number, turns = 1) => {
    const ramp = sec(0.4);
    const w: number[] = [];
    for (let f = a; f < b; f++) w.push(smooth((f - a + 0.5) / ramp) * smooth((b - f - 0.5) / ramp));
    const sum = w.reduce((s, x) => s + x, 0);
    w.forEach((x, i) => (speed[a + i] += (turns * x) / sum));
  };
  block(ratioA, ratioB);
  block(distA, distB);
  block(easyA, easyB);
  block(hardA, hardB);

  const pedal = new Float64Array(N);
  /** Rear wheel turns so far (the canon physics: crank turns x ring / cog). */
  const wheel = new Float64Array(N);
  for (let f = 1; f < N; f++) {
    const dp = speed[f - 1];
    pedal[f] = pedal[f - 1] + dp;
    wheel[f] = wheel[f - 1] + dp * ratioAt(f - 1);
  }
  const idx = (f: number) => Math.min(N - 1, Math.max(0, Math.round(f)));

  // Cog + chainring angle: ONE continuous rotation that relaxes towards the tooth alignment (see ep01/choreo.ts `trackGear`).
  const RELAX = 0.07;
  const trackGear = (spec: (f: number) => DriveSpec, which: "cog" | "ring"): Float64Array => {
    const out = new Float64Array(N);
    for (let f = 0; f < N; f++) {
      const s = spec(f);
      const raw = drivetrainAngles(pedal[f], s)[which];
      if (f === 0) {
        out[f] = raw;
        continue;
      }
      const pred = out[f - 1] + (raw - drivetrainAngles(pedal[f - 1], s)[which]);
      const pitch = (2 * Math.PI) / (which === "cog" ? s.cog : s.ring);
      let err = raw - pred;
      err -= pitch * Math.round(err / pitch);
      out[f] = pred + RELAX * err;
    }
    return out;
  };
  const cogAt = trackGear(specAt, "cog");
  const ringAt = trackGear(specAt, "ring");
  const TOP = g(50, 19);
  const topCog = trackGear(() => TOP, "cog");
  const topRing = trackGear(() => TOP, "ring");

  // ---- space transforms -------------------------------------------------------------------------------------------------------
  const toWorld = (p: Vec3, _f?: number): Vec3 => [BIKE_X + (p[0] - REAR_X), p[1], p[2]];
  const mm = (x: number, y: number, z = 0): Vec3 => [x * MMU, y * MMU, z * MMU];

  // ---- Focus (L1): what is solid / Ghost / hidden ---------------------------------------------------------------------------------
  const focus: FocusKeyframe[] = [];
  const state = (solid: PartId[], ghost: PartId[]): Record<string, FocusState> => {
    const s: Record<string, FocusState> = { "*": "hidden" };
    for (const id of ghost) s[id] = "ghost";
    for (const id of solid) s[id] = "solid";
    return s;
  };
  const show = (frame: number, solid: PartId[], ghost: PartId[] = [], fadeS = 0.5) => focus.push({ frame, states: state(uniq(solid), minus(uniq(ghost), solid)), fadeS });
  const rest = (solid: PartId[], hidden: PartId[] = []) => minus(minus(WHOLE, solid), hidden);
  // hook: the close panels leave both wheels out (they filled the foreground); the marker over the cassette shows the turning
  show(0, minus(WHOLE, ids("wheel_rear", "wheel_front").filter((id) => id !== "hub_rear")), [], 0.05);
  show(whyCut, WHOLE, [], 0.05);
  // hook-title / ratio: one ring, one cog, the chain and the rear wheel; everything else steps back as Ghost (the other cogs are hidden: stacked ghost cogs read as noise)
  const BASIC: PartId[] = ["chainring_small", "cog_17", "chain", ...minus(REAR_WHEEL, NO_SPOKES)];
  const OTHER_COGS: PartId[] = minus<PartId>(COGS, ["cog_17"]);
  // (also hidden: the big ring, which would sit as a Ghost disc in front of the small one, the front derailleur, the cables and the rear derailleur's
  // small parts, whose stacked Ghosts read as a white blob under the cog; its cage and pulleys stay, the chain runs round them)
  const CLUTTER: PartId[] = ["chainring_big", "derailleur_front", "cable_shift", "cable_brake", "rd_springs", "limit_screws", "rd_knuckles", "rd_parallelogram"];
  show(c.ttBuild - sec(0.2), BASIC, rest(BASIC, [...OTHER_COGS, ...NO_SPOKES, ...CLUTTER]), 0.9);
  // "one pedal turn": the crank that makes it turns solid
  show(c.raOne - sec(0.2), [...BASIC, ...CRANK_R], rest([...BASIC, ...CRANK_R], [...OTHER_COGS, ...NO_SPOKES, ...CLUTTER]), 0.4);
  // distance: the whole rear wheel with its spokes rolls
  const ROLL: PartId[] = [...BASIC, ...CRANK_R, ...NO_SPOKES];
  show(B("distance").startFrame - sec(0.2), ROLL, rest(ROLL, [...OTHER_COGS, ...CLUTTER]), 0.4);
  // range: both rings and the whole cassette
  const ALL_GEAR: PartId[] = [...DRIVE, ...minus(REAR_WHEEL, NO_SPOKES)];
  show(B("range").startFrame - sec(0.1), ALL_GEAR, rest(ALL_GEAR, NO_SPOKES), 0.7);
  // cadence: the whole bike rides
  show(B("cadence").startFrame - sec(0.3), WHOLE, [], 1.0);
  // ladder: the drivetrain small, Ghost, behind the ladder
  const LADDER_GHOST: PartId[] = [...DRIVE, "hub_rear", ...ids("frame")];
  show(B("ladder").startFrame, [], LADDER_GHOST, 0.8);
  // overlap (cut): top view of the chain line; the front derailleur, pedals, tyre and rim would sit over the chain, so they are out
  const TOPSOLID: PartId[] = [...RINGS, ...COGS, "chain", ...RD, "hub_rear"];
  show(overlapCut, TOPSOLID, ["chain_stays", "bb_shell"], 0.05);
  show(payoffCut, WHOLE, [], 0.05);
  const RECAP_SOLID: PartId[] = [...DRIVE, ...REAR_WHEEL];
  // the drivetrain close-ups leave the rear spokes out (they fill the frame and smear); they are back while the wheel rolls out its ruler
  const RECAP_CLOSE = minus(RECAP_SOLID, NO_SPOKES);
  show(B("recap").startFrame - sec(0.1), RECAP_CLOSE, rest(RECAP_CLOSE, NO_SPOKES), 0.6);
  show(c.reMetres, RECAP_SOLID, rest(RECAP_SOLID), 0.6);
  show(c.rePace + sec(0.2), RECAP_CLOSE, rest(RECAP_CLOSE, NO_SPOKES), 0.6);
  const TEASE: PartId[] = [...RINGS, ...COGS, "chain"];
  show(B("teaser").startFrame - sec(0.1), TEASE, rest(TEASE), 1.0);

  // ---- Highlights (orange rim on the part being named) -----------------------------------------------------------------------------
  const hl = (idList: string | string[], from: number, to?: number, color?: string): HighlightSpan => ({ ids: idList, from, to, color });
  const topHighlights: HighlightSpan[] = [hl("chainring_big", c.hkBig - sec(0.1), c.hkSmall - sec(0.2)), hl("cog_19", c.hkDifferent - sec(0.05), c.hkSame + sec(0.5))];
  const highlights: HighlightSpan[] = [
    hl("chainring_small", c.hkSmall - sec(0.1), c.hkDifferent - sec(0.2)),
    hl("cog_13", c.hkDifferent - sec(0.05), c.hkSame + sec(0.5)),
    hl("chainring_small", c.raTeeth - sec(0.1), c.raBack - sec(0.2)),
    hl("cog_17", c.raBack - sec(0.1), c.raOne - sec(0.3)),
    hl("crank_right", c.raOne, c.raLinks - sec(0.2)),
    hl("chain", c.raLinks, c.raChain + sec(0.4)),
    hl("cog_17", c.raTwice - sec(0.6), c.raTwice + sec(0.5)),
    hl("chainring_small", c.rgSmall, c.rgBiggest - sec(0.1)),
    hl("cog_30", c.rgBiggest, c.rgTwo + sec(0.2)),
    hl("chainring_big", c.rgBig, c.rgSmallest - sec(0.1)),
    hl("cog_11", c.rgSmallest, c.rgNine + sec(0.2)),
    // recap: each checklist item lights its part as it lands
    hl(["chainring_small", "cog_30"], c.reTeeth - sec(0.05), c.reTimes - sec(0.2)),
    hl(["tire_rear"], c.reTimes, c.reGears - sec(0.4)),
    hl(["crank_right", "crank_left", "pedal_right", "pedal_left"], c.reGears, c.reAnd - sec(0.2)),
  ];

  // ---- Spec tags and callouts (text from episode.yaml) -------------------------------------------------------------------------------
  const MR = bible.cards.min_read ?? { min_s: 1.5, per_word_s: 0.3, plus_s: 0.5 };
  const readFrames = (text: string): number => {
    const words = text.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
    return Math.ceil(Math.max(MR.min_s, MR.per_word_s * words + MR.plus_s) * FPS);
  };
  const ratioCard = c.raThats - sec(0.15);
  const cardPlan: Record<string, { start: number; end?: number; countUp?: number[] }> = {
    "hook-title": { start: B("hook-title").startFrame + 2 },
    ratio: { start: ratioCard },
    distance: { start: c.diAbout4 - sec(0.25), end: end("distance") - sec(0.2) },
    range: { start: c.rgNine - sec(0.3), end: end("range") - sec(0.2) },
    cadence: { start: c.ca12 - sec(0.45), end: end("cadence") - sec(0.15), countUp: [1, 2] },
    ladder: { start: c.ldLess - sec(0.3) },
    overlap: { start: c.ovThird - sec(0.5), end: c.ovTwin - sec(0.6) },
    payoff: { start: B("payoff").startFrame + 3, end: end("payoff") - sec(0.1) },
    recap: { start: B("recap").startFrame + sec(0.2), end: end("recap") - sec(0.12) },
    teaser: { start: c.tzReally - sec(0.15), end: closerStart },
  };
  const cards: CardSpec[] = [];
  for (const bt of timing.beats) {
    const cs = cardData[bt.id];
    const plan = cardPlan[bt.id];
    if (!cs || cs.length === 0 || !plan) continue;
    const read = readFrames(cs[0].text);
    const stop = Math.max(plan.end ?? plan.start + read, plan.start + read);
    const items = cs[0].type === "recap" ? cs[0].text.split("|").map((x) => x.trim()).filter(Boolean) : undefined;
    const landFrames = items ? [c.reTeeth, c.reTimes, c.reGears, c.reAnd].slice(0, items.length) : undefined;
    cards.push({ variant: cs[0].type, text: cs[0].text, start: plan.start, end: stop, countUp: plan.countUp, items, landFrames });
  }

  const calloutPlan: Record<string, { part: string; anchor: string; start: number; end: number; offset: [number, number] }[]> = {
    overlap: [{ part: "chain", anchor: "chain", start: c.ovWith, end: ovShiftA - sec(0.1), offset: [0, 190] }],
  };
  const callouts: CalloutSpec[] = [];
  for (const bt of timing.beats) {
    for (const p of calloutPlan[bt.id] ?? []) {
      const label = calloutData[bt.id]?.[p.part];
      if (!label) continue;
      callouts.push({ anchor: p.anchor, label, start: p.start, end: Math.max(p.end, p.start + readFrames(label)), offset: p.offset, marker: false });
    }
  }

  // ---- the overlap's chain line (the real upper run: ring end and cog end) ------------------------------------------------------
  const lineOf = (s: DriveSpec): { ring: Vec3; cog: Vec3 } => {
    const d = getDrive(s);
    return { ring: mm(BBX, BBY + pitchRadiusMm(s.ring), d.ringZ), cog: mm(AX, AY + pitchRadiusMm(s.cog), d.cogZ) };
  };
  const chainLine = (f: number): { ring: Vec3; cog: Vec3 } => {
    const d = driveAt(f);
    const a = lineOf(d.drive);
    if (!d.driveTo) return a;
    const b = lineOf(d.driveTo);
    const l = (p: Vec3, q: Vec3): Vec3 => [lerp(p[0], q[0], d.blend), lerp(p[1], q[1], d.blend), lerp(p[2], q[2], d.blend)];
    return { ring: l(a.ring, b.ring), cog: l(a.cog, b.cog) };
  };
  const onChain = (f: number, k: number): Vec3 => {
    const l = chainLine(f);
    return [lerp(l.cog[0], l.ring[0], k), lerp(l.cog[1], l.ring[1], k), lerp(l.cog[2], l.ring[2], k)];
  };
  const angleMark: Ep04Choreo["angleMark"] = (f) => {
    if (f < overlapCut || f >= payoffCut) return null;
    const l = chainLine(f);
    const alpha = smooth(prog(f, overlapCut + sec(0.3), overlapCut + sec(0.8)));
    const y = l.ring[1];
    return {
      alpha,
      straight: prog(f, ovShiftA, ovShiftA + ovShiftDur),
      cog: toWorld(l.cog),
      ring: toWorld(l.ring),
      centre: [toWorld(mm(AX - 70, AY, 0)), toWorld(mm(BBX + 120, y / MMU, 0))],
      parallel: toWorld([l.ring[0], l.ring[1], l.cog[2]]),
    };
  };

  // ---- the teaser's link: an outer link on the upper run, picked while the chain stands still -----------------------------------
  const TEASE_SPEC = g(34, 30);
  const teaseStill = B("teaser").startFrame + sec(1.5);
  const linkJ = (() => {
    const d = getDrive(TEASE_SPEC);
    const u0 = chainAdvance(pedal[idx(teaseStill)], TEASE_SPEC);
    let best = 1;
    let err = Infinity;
    for (let j = 1; j < d.path.links; j += 2) {
      const p = chainPoint(d.path, j + u0);
      const q = chainPoint(d.path, j + 1 + u0);
      if ((p[1] + q[1]) / 2 < AY * MMU) continue;
      const e = Math.abs((p[0] + q[0]) / 2 - -170 * MMU);
      if (e < err) [best, err] = [j, e];
    }
    return best;
  })();
  /** The link's two pin centres (bike frame, world units) at frame f, on the outboard face. */
  const linkPins = (f: number): [Vec3, Vec3] => {
    const d = getDrive(TEASE_SPEC);
    const u0 = chainAdvance(pedal[idx(f)], TEASE_SPEC);
    const at = (j: number): Vec3 => {
      const p = chainPoint(d.path, j + u0);
      const t = clamp01((BBX * MMU - p[0]) / ((BBX - AX) * MMU));
      return [p[0], p[1], (d.ringZ + (d.cogZ - d.ringZ) * t + 4.4) * MMU];
    };
    return [at(linkJ), at(linkJ + 1)];
  };
  const linkCentre = ((): Vec3 => {
    const [a, b] = linkPins(teaseStill);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]];
  })();

  // ---- Frame state ------------------------------------------------------------------------------------------------------------------
  /** Wheel turns since frame `a`. */
  const turnsSince = (a: number, f: number) => wheel[idx(Math.max(a, f))] - wheel[a];
  const rulerAt = (f: number): FrameState["ruler"] => {
    const x1 = BIKE_X;
    const run = (from: number, color: "pair_a" | "pair_b", alpha: number) => ({ alpha, x0: x1 - turnsSince(from, f) * TURN_U, x1, color });
    if (f >= distA && f < easyCut) return run(distA, "pair_b", smooth(prog(f, distA, distA + 6)));
    if (f >= easyCut && f < hardCut) return run(easyA, "pair_b", f >= easyA ? 1 : 0);
    if (f >= hardCut && f < B("cadence").startFrame + sec(1.0)) return run(hardA, "pair_a", (f >= hardA ? 1 : 0) * (1 - smooth(prog(f, B("cadence").startFrame + sec(0.4), B("cadence").startFrame + sec(1.0)))));
    // recap: the ruler of one pedal turn in 34x30 rolls out behind the wheel
    const a = c.reTimes;
    const b = c.reGears - sec(0.9);
    if (f >= a && f < c.reAnd) return { alpha: 1 - smooth(prog(f, b, b + sec(0.6))), x0: x1 - (34 / 30) * TURN_U * smooth(prog(f, a + sec(0.3), a + sec(1.5))), x1, color: "pair_b" };
    return null;
  };

  /** The hook's marker: the wheel is hidden there, so it sits outboard of the cassette and the stays (or they hide it) and reaches past the largest (30) cog; it turns with the wheel. */
  const HOOK_SPOKE = { r0: 18, r1: 96, w: 12, z: DIMS.REAR_AXLE_HALF + 8 };
  const spokeAt = (f: number, angle: number): SceneState["spoke"] => {
    if (f < whyCut) return { alpha: 1, angle, ...HOOK_SPOKE };
    const wideA = smooth(prog(f, B("distance").startFrame, B("distance").startFrame + sec(0.5)));
    const off = smooth(prog(f, B("cadence").startFrame, B("cadence").startFrame + sec(0.6)));
    return { alpha: wideA * (1 - off), angle, r0: 30, r1: 300 };
  };
  const UP = Math.PI / 2;
  /** The marker's angle: it starts upright at the frame `from` and turns exactly with the wheel. */
  const markerAngle = (f: number): number => {
    const from = f < whyCut ? 0 : f < easyCut ? distA : f < hardCut ? easyA : hardA;
    return UP - 2 * Math.PI * turnsSince(from, f);
  };

  const sceneState = (f: number): SceneState => {
    const i = idx(f);
    const d = driveAt(i);
    return {
      pedalTurns: pedal[i],
      rollAngle: cogAt[i],
      cogAngle: cogAt[i],
      ringAngle: i >= 1 ? ringAt[i] : undefined,
      wheelBlur: i > 0 ? Math.abs(cogAt[i] - cogAt[i - 1]) : 0,
      drive: d.drive,
      driveTo: d.driveTo,
      blend: d.blend,
      spoke: spokeAt(f, markerAngle(f)),
    };
  };
  const topFrame = (f: number): SceneState => {
    const i = idx(f);
    return {
      pedalTurns: pedal[i],
      rollAngle: topCog[i],
      cogAngle: topCog[i],
      ringAngle: i >= 1 ? topRing[i] : undefined,
      wheelBlur: i > 0 ? Math.abs(topCog[i] - topCog[i - 1]) : 0,
      drive: TOP,
      blend: 0,
      spoke: { alpha: 1, angle: UP - 2 * Math.PI * pedal[i] * ratioOf(TOP), ...HOOK_SPOKE },
    };
  };

  /** The frames where the cog has made 1 and 2 full turns since the crank started (`ratio`). */
  const flashFrames = [1, 2].map((n) => {
    let f = ratioA;
    while (f < N - 1 && wheel[f] - wheel[ratioA] < n - 0.004) f++;
    return f;
  });
  const roadKeys: Key[] = [
    [0, 0],
    [B("ladder").startFrame, 0],
    [B("ladder").startFrame + sec(1.2), 1, "inout"],
    [payoffCut - 1, 1],
    [payoffCut, 0],
    [B("recap").startFrame + sec(9), 0],
    [B("teaser").startFrame, 0],
    [B("teaser").startFrame + sec(1.6), 1, "inout"],
  ];

  const frame = (f: number): FrameState => {
    const i = idx(f);
    const base = sceneState(f);
    const flash = Math.max(0, ...flashFrames.map((t) => (f >= t ? 1 - prog(f, t, t + sec(0.55)) : 0)));
    const [a, b] = linkPins(f);
    const k = (f - c.tzStretch) / FPS;
    return {
      ...base,
      roadDrop: clamp01(track(roadKeys, f)),
      scroll: wheel[i] * TURN_U,
      cogMark: {
        alpha: smooth(prog(f, c.raBack, c.raBack + sec(0.3))) * (1 - smooth(prog(f, end("ratio") - sec(0.3), end("ratio")))),
        angle: UP - 2 * Math.PI * turnsSince(ratioA, f),
        flash,
        at: mm(AX, AY, DIMS.cogZ(4) + 2),
      },
      ruler: rulerAt(f),
      link: {
        alpha: smooth(prog(f, c.tzStretch - sec(0.4), c.tzStretch)),
        a: toWorld(a),
        b: toWorld(b),
        wobble: [0.85 * Math.sin(k * 2 * Math.PI * 2.3), 0.75 * Math.sin(k * 2 * Math.PI * 1.7 + 1)],
        pulse: 0.5 + 0.5 * Math.sin((f / FPS) * Math.PI * 2 * 0.8),
      },
    };
  };

  // ---- Overlays ---------------------------------------------------------------------------------------------------------------------
  const counter: Ep04Choreo["counter"] = (f) => {
    const p = clamp01(pedal[idx(f)] - pedal[ratioA]);
    const of = 34;
    const nOf = (q: number) => Math.min(of, Math.max(1, Math.ceil(q * of - 1e-6)));
    const n = nOf(p);
    let changed = idx(f);
    while (changed > ratioA && nOf(clamp01(pedal[changed - 1] - pedal[ratioA])) === n) changed--;
    return {
      alpha: smooth(prog(f, ratioA, ratioA + sec(0.3))) * (1 - smooth(prog(f, ratioCard - sec(0.35), ratioCard - sec(0.05)))),
      n,
      of,
      pop: p > 0 && p < 1 ? Math.max(0, 1 - (f - changed) / 4) : n === of ? Math.max(0, 1 - (f - changed) / 8) : 0,
    };
  };

  const roadY = (x: number): Vec3 => [x, -0.4, RULER_Z];
  const rulerTags: Ep04Choreo["rulerTags"] = (f) => {
    const out: RulerTag[] = [];
    const r = rulerAt(f);
    if (r && f < easyCut) {
      const len = r.x1 - r.x0;
      const tag = (k: number, text: string) => out.push({ at: roadY(r.x0 + k * TURN_U), dy: 62, text, alpha: r.alpha * smooth(clamp01((len - k * TURN_U + 1.2) / 1.2)) });
      tag(0, "0");
      tag(1, "2.1 M");
      tag(2, "4.2 M");
    }
    if (r && f >= c.reTimes && f < c.reAnd) out.push({ at: roadY((r.x0 + r.x1) / 2), dy: 70, text: "2.4 M", alpha: r.alpha * smooth(prog(f, c.reTimes + sec(1.3), c.reTimes + sec(1.7))) });
    return out;
  };
  /** `range`: the two distances as bars under the road, from the same start line, so "four times further" is a picture. */
  const dimBars: Ep04Choreo["dimBars"] = (f) => {
    const out: DimBar[] = [];
    const r = rulerAt(f);
    if (!r || f < easyCut || f >= B("cadence").startFrame + sec(1.0)) return out;
    const easy = (34 / 30) * TURN_U;
    if (f < hardCut) {
      out.push({ from: roadY(r.x0), to: roadY(r.x1), dy: 100, color: "pair_b", alpha: r.alpha });
      return out;
    }
    const fade = 1 - smooth(prog(f, B("cadence").startFrame + sec(0.2), B("cadence").startFrame + sec(0.8)));
    // the short bar joins once the long one has run past its length (before that it would reach beyond the start of the ride, off the frame)
    out.push({ from: roadY(r.x0), to: roadY(r.x0 + easy), dy: 100, color: "pair_b", alpha: smooth(clamp01((r.x1 - r.x0 - easy) / 6)) * fade });
    out.push({ from: roadY(r.x0), to: roadY(r.x1), dy: 230, color: "pair_a", alpha: r.alpha * fade });
    return out;
  };

  const ladder: Ep04Choreo["ladder"] = (f, width, height) => {
    const full = width - 2 * Math.round(bible.safe_zones.side_margin * width);
    const box = (w: number, yBottom: number) => ({ width: w, left: Math.round((width - w) / 2), top: Math.round(yBottom * height - (390 * w) / 950) });
    const inBeat = (id: string) => f >= B(id).startFrame && f < end(id);
    const k = (a: number, dur = 0.35) => smooth(prog(f, a, a + sec(dur)));
    if (inBeat("ladder")) {
      const row =
        f >= c.ldSmall && f < c.ldBig
          ? { ring: 34, k: k(c.ldSmall, 0.3) }
          : f >= c.ldBig && f < c.ldOverlap
            ? { ring: 50, k: 1 - k(c.ldOverlap - sec(0.4), 0.4) }
            : undefined;
      return {
        alpha: k(B("ladder").startFrame + sec(0.1), 0.4),
        reveal: prog(f, c.ldNow + sec(0.2), c.ldScale + sec(0.5)),
        lit: [[34, 13], [50, 19]],
        litKs: [k(c.ld34), k(c.ld50)],
        focusRow: row,
        ...box(full, 0.47),
      };
    }
    if (inBeat("overlap")) {
      return { alpha: 1, reveal: 1, lit: [[50, 30], [34, 21]], litKs: [1, k(c.ovTwin)], ...box(640, 0.652) };
    }
    if (inBeat("payoff")) {
      const s = specAt(idx(f));
      return { alpha: k(B("payoff").startFrame + sec(1.2), 0.4), reveal: 1, lit: [], litKs: [], current: [s.ring, s.cog], ...box(760, 0.655) };
    }
    if (inBeat("recap") && f >= c.reAnd) {
      return { alpha: k(c.reAnd, 0.35), reveal: prog(f, c.reAnd, c.reAnd + sec(1.0)), lit: [[34, 13], [50, 19]], litKs: [k(c.reRings + sec(0.3)), k(c.reRings + sec(0.3))], ...box(640, 0.652) };
    }
    return null;
  };

  // ---- Camera --------------------------------------------------------------------------------------------------------------------------
  interface Shot {
    at: number;
    move: number;
    pts: () => Vec3[];
    az: number;
    el: number;
    fov?: number;
    drift?: number;
    hold?: number;
    fill?: number;
    top?: number;
    bottom?: number;
    /** A cut (no camera move) at `at`, on a sentence or beat boundary. */
    cut?: boolean;
  }
  const bikeShot = (pts: Vec3[]) => (): Vec3[] => pts.map((p) => toWorld(p));
  const ring = (cx: number, cy: number, r: number, z: number, n = 20): Vec3[] => Array.from({ length: n }, (_, k) => mm(cx + r * Math.cos((k / n) * Math.PI * 2), cy + r * Math.sin((k / n) * Math.PI * 2), z));
  /** Hook panels: tight on the drivetrain (50 ring, cassette, rear derailleur cage). */
  const HOOK_PTS: Vec3[] = [...ring(BBX, BBY, 106, 45), ...ring(AX, AY, 64, 30), ...ring(AX - 18, AY - 120, 25, 45, 8)];
  /** `ratio`: the small ring (with its crank sweep) and the 17 cog. */
  const RATIO_PTS: Vec3[] = [...ring(BBX, BBY, 180, 45), ...ring(AX, AY, 62, 30)];
  /** The rear wheel and the chainring (`distance` and `range` close starts). */
  const WHEEL_RING: Vec3[] = [...ring(AX, AY, DIMS.TIRE_R, 0, 32), ...ring(BBX, BBY, 110, 45)];
  /** The whole bike and a ruler of `m` metres behind the rear contact. */
  const withRuler = (m: number) => (): Vec3[] => [...BIKE_POINTS.map((p) => toWorld(p)), [BIKE_X - m * 10, 0, RULER_Z], [BIKE_X - m * 10, 1.2, RULER_Z]];
  /** Top view: the upper run of the chain from the cog to the ring, the whole ring and the centre line. */
  const TOP_PTS: Vec3[] = [mm(AX - 45, AY, -6), mm(AX - 45, AY, 62), mm(BBX + 112, BBY, -6), mm(BBX + 112, BBY, 62)];
  const DRIVE_CLOSE: Vec3[] = [...ring(BBX, BBY, 185, 60), ...ring(AX, AY, 75, 30), ...ring(AX - 18, AY - 120, 25, 45, 8)];
  const MACRO: Vec3[] = [-1, 1].flatMap((dx) => [-1, 1].map((dy): Vec3 => [linkCentre[0] + dx * 34 * MMU, linkCentre[1] + dy * 20 * MMU, linkCentre[2]]));

  const SPLIT_Y = bible.overlays?.split_screen?.y ?? 0.335;
  /** Both panels use the same framing (same rect height), so only the gear differs. */
  const PANEL = 0.25;
  /** Drivetrain width = 80 % of the frame (the fit rect is the frame minus the side margins). */
  const HOOK_FILL = 0.8 / (1 - 2 * bible.safe_zones.side_margin);
  const topShots: Shot[] = [{ at: 0, move: 0, cut: true, pts: bikeShot(HOOK_PTS), az: -6, el: 7, fill: HOOK_FILL, top: 0.065, bottom: 0.065 + PANEL }];

  const shots: Shot[] = [
    { at: 0, move: 0, pts: bikeShot(HOOK_PTS), az: -6, el: 7, fill: HOOK_FILL, top: 0.39, bottom: 0.39 + PANEL },
    // "Why?": hard cut to the whole bike
    { at: whyCut, move: 0, cut: true, pts: bikeShot(BIKE_POINTS), az: -34, el: 15, fill: 0.95, drift: 2 },
    // title -> ratio: push in on the drivetrain
    { at: B("ratio").startFrame + sec(0.9), move: 3.4, pts: bikeShot(RATIO_PTS), az: -7, el: 6, fill: 0.97, drift: 0.8 },
    // distance: the whole rear wheel, then one pull-back to the full 4.2 m (framed at its final length from the start)
    { at: c.diTwo + sec(0.5), move: 1.2, pts: bikeShot(WHEEL_RING), az: 0, el: 8, fill: 0.95 },
    { at: c.diSo + sec(0.7), move: 3.7, pts: withRuler(4.2), az: 0, el: 9, fill: 0.96 },
    // range: cut to the easiest layout, pull back to its ruler; cut to the hardest, the long pull-back
    { at: easyCut, move: 0, cut: true, pts: bikeShot(WHEEL_RING), az: 0, el: 9, fill: 0.92, top: 0.24, bottom: 0.55 },
    { at: c.rgTwo + sec(0.5), move: 2.4, pts: withRuler(2.38), az: 0, el: 9, fill: 0.95, top: 0.24, bottom: 0.55 },
    // (cut with room for the first metre already, so the longer ruler does not outrun the pull-back)
    { at: hardCut, move: 0, cut: true, pts: withRuler(1.2), az: 0, el: 9, fill: 0.95, top: 0.24, bottom: 0.55 },
    { at: c.rgFurther + sec(0.2), move: 4.4, pts: withRuler(9.55), az: 0, el: 10, fov: 46, fill: 0.98, top: 0.24, bottom: 0.55 },
    // cadence: back to the whole bike, riding. The move leaves as the long ruler fades, so the bike is not a speck at the frame edge while it is talked about
    { at: B("cadence").startFrame + sec(0.3) + sec(3.9), move: 3.9, pts: bikeShot(BIKE_POINTS), az: -28, el: 12, fill: 0.95, drift: 1.5 },
    // ladder: the drivetrain small under the ladder
    { at: c.ldSmall, move: 2.2, pts: bikeShot(DRIVETRAIN_POINTS), az: -8, el: 8, fill: 0.8, top: 0.49, bottom: 0.66 },
    // overlap: cut to near straight down over the chain line
    { at: overlapCut, move: 0, cut: true, pts: bikeShot(TOP_PTS), az: 0, el: 88, fill: 0.98, top: 0.25, bottom: 0.5 },
    // payoff: cut to the drivetrain, pull back to the whole bike riding
    { at: payoffCut, move: 0, cut: true, pts: bikeShot(DRIVE_CLOSE), az: -12, el: 10, fill: 0.95, top: 0.25, bottom: 0.52 },
    { at: c.po22 + sec(0.2), move: 2.2, pts: bikeShot(BIKE_POINTS), az: -22, el: 12, fill: 0.96, top: 0.25, bottom: 0.482, drift: 3 },
    // recap: drivetrain, out to the ruler, back
    { at: c.reTeeth, move: 2.3, pts: bikeShot(DRIVE_CLOSE), az: -16, el: 9, fill: 0.95, top: 0.28, bottom: 0.6, drift: 2 },
    { at: c.reMetres, move: 3.4, pts: withRuler(2.38), az: 0, el: 8, fill: 0.95, top: 0.25, bottom: 0.55 },
    { at: c.rePace - sec(0.1), move: 3.0, pts: bikeShot(DRIVE_CLOSE), az: -20, el: 9, fill: 0.95, top: 0.28, bottom: 0.5, drift: 2 },
    // teaser: dive to the chain
    { at: c.tzReally + sec(0.3), move: 4.5, pts: bikeShot(MACRO), az: -10, el: 12, fill: 0.9, top: 0.3, bottom: 0.56, drift: 1 },
    // brand closer: the same view stepped up so the link sits above the closer text stack
    { at: closerStart + sec(0.6), move: 1.7, pts: bikeShot(MACRO), az: -10, el: 12, fill: 0.95, top: 0.27, bottom: 0.425 },
  ];

  const CAM = {
    maxDeg: bible.look.camera?.max_deg_per_s ?? 20,
    maxZoom: bible.look.camera?.max_zoom_per_s ?? 0.6,
    maxPan: bible.look.camera?.max_pan_per_s ?? 0.5,
    minMove: bible.look.camera?.min_move_s ?? 0.9,
    hold: bible.look.camera?.hold_s ?? 0.6,
    ramp: bible.look.camera?.drift_ramp_s ?? 0.8,
  };
  const camEase = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
  const PEAK = Math.PI / 2;
  const DRIFT_S = 4;
  /** Half height of the view at the target per unit of distance: what the viewer sees as zoom (distance alone lies when the fov changes). */
  const tanOf = (fov: number | undefined) => Math.tan(((fov ?? FOV) * Math.PI) / 360);

  const cameraOf = (list: Shot[]) => {
    const fitCache = new Map<string, OrbitParams>();
    const orbitOf = (sh: Shot, f: number, width: number, height: number): OrbitParams => {
      const u = (f - sh.at) / FPS - (sh.hold ?? CAM.hold);
      const r = CAM.ramp;
      const T = DRIFT_S;
      const drift = sh.drift && u > 0 ? sh.drift * (u < r ? (u * u) / (2 * r) : u < T - r ? u - r / 2 : u < T ? T - 1.5 * r + (u - (T - r)) - ((u - (T - r)) ** 2) / (2 * r) : T - r) : 0;
      const key = `${list.indexOf(sh)}:${drift.toFixed(4)}:${width}x${height}`;
      let o = fitCache.get(key);
      if (!o) {
        const rect: PixelRect = stageRect(bible.safe_zones, width, height);
        if (sh.top !== undefined) rect.y0 = sh.top * height;
        if (sh.bottom !== undefined) rect.y1 = sh.bottom * height;
        o = fitOrbit({ points: sh.pts(), azimuth: sh.az + drift, elevation: sh.el, fov: sh.fov ?? FOV, rect, width, height, fill: sh.fill ?? 0.95 });
        fitCache.set(key, o);
      }
      return o;
    };
    const moveNeeds = (k: number, width: number, height: number) => {
      const sh = list[k];
      const a = orbitOf(list[k - 1], sh.at, width, height);
      const bb = orbitOf(sh, sh.at, width, height);
      const deg = Math.hypot(bb.azimuth - a.azimuth, bb.elevation - a.elevation);
      const zoom = Math.abs(Math.log((bb.distance * tanOf(bb.fov)) / (a.distance * tanOf(a.fov))));
      const pan = Math.hypot(bb.target[0] - a.target[0], bb.target[1] - a.target[1], bb.target[2] - a.target[2]) / Math.min(a.distance, bb.distance);
      return { deg, zoom, pan, needS: PEAK * Math.max(deg / CAM.maxDeg, zoom / CAM.maxZoom, pan / CAM.maxPan) };
    };
    const planCache = new Map<string, number[]>();
    const movePlan = (width: number, height: number): number[] => {
      const key = `${width}x${height}`;
      let p = planCache.get(key);
      if (!p) {
        p = list.map((sh, k) => (k === 0 || sh.cut ? 0 : sec(Math.max(sh.move, CAM.minMove, moveNeeds(k, width, height).needS))));
        planCache.set(key, p);
      }
      return p;
    };
    const cameraOrbit = (f: number, width: number, height: number): OrbitParams => {
      const plan = movePlan(width, height);
      let k = 0;
      for (let i = 1; i < list.length; i++) if (f >= list[i].at - plan[i]) k = i;
      const cur = list[k];
      let orbit = orbitOf(cur, f, width, height);
      if (k > 0 && plan[k] > 0) {
        const t = prog(f, cur.at - plan[k], cur.at);
        if (t < 1) {
          const a = orbitOf(list[k - 1], f, width, height);
          const e = camEase(t);
          const lin = lerpOrbit(a, orbit, e);
          // what is seen (distance x tan(fov/2)) moves geometrically; the pan follows the view size, so it moves evenly on screen: a pull-back pans late
          // (the subject it leaves stays in frame), a dive pans early (the destination stays in frame)
          const va = a.distance * tanOf(a.fov);
          const vb = orbit.distance * tanOf(orbit.fov);
          const v = va * Math.pow(vb / va, e);
          const wgt = Math.abs(vb - va) < 1e-6 ? e : (v - va) / (vb - va);
          orbit = { ...lin, distance: v / tanOf(lin.fov), target: [0, 1, 2].map((q) => a.target[q] + (orbit.target[q] - a.target[q]) * wgt) as [number, number, number] };
        }
      }
      return orbit;
    };
    const camera = (f: number, width: number, height: number): CameraPose => orbitPose(cameraOrbit(f, width, height));
    const cameraPlan = (width: number, height: number): CameraMove[] => {
      const plan = movePlan(width, height);
      return list.map((sh, k) => {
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
          holdBeforeS: k === 0 ? 0 : (startFrame - list[k - 1].at) / FPS,
          az: sh.az,
          el: sh.el,
        };
      });
    };
    return { cameraOrbit, camera, cameraPlan };
  };
  const { cameraOrbit, camera, cameraPlan } = cameraOf(shots);
  const topCamera = cameraOf(topShots).camera;

  // ---- callout anchors ---------------------------------------------------------------------------------------------------------------
  const calloutAnchor: Ep04Choreo["calloutAnchor"] = (_key, f, width, height) => {
    const pose = camera(f, width, height);
    const at = toWorld(onChain(f, 0.62));
    return { screen: projectToScreen(at, pose, width, height), radius: Math.max(14, projectedRadius(at, 0.2, pose, width, height)) };
  };

  /** What must be in the frame per beat (the framing check: the named subject, not the whole scene). */
  const subject: Ep04Choreo["subject"] = (f) => {
    const id = timing.beats.find((b) => f >= b.startFrame && f < b.endFrame)?.id;
    const world = (pts: Vec3[]) => pts.map((p) => toWorld(p));
    if (f < whyCut) return world(HOOK_PTS);
    if (id === "cadence" || id === "payoff" || (f >= whyCut && id === "hook")) return world(BIKE_POINTS);
    if (id === "ratio") return world(RATIO_PTS);
    if (id === "overlap") return world(TOP_PTS);
    const r = rulerAt(f);
    if (r && (id === "distance" || id === "range")) return [...world(ring(AX, AY, DIMS.TIRE_R, 0, 32)), [r.x0, 0, RULER_Z]];
    if (id === "teaser") return world(MACRO);
    return world(DRIVE_CLOSE);
  };

  const marks: Record<string, number> = {
    ...c,
    whyCut, easyCut, hardCut, ratioA, ratioB, distA, distB, easyA, easyB, hardA, hardB, ovShiftA, flash1: flashFrames[0], flash2: flashFrames[1], closerStart,
  };

  // progress bar: one segment per build beat (ratio ... overlap); it fades in with the title card and out under the closer
  const buildIds = ["ratio", "distance", "range", "cadence", "ladder", "overlap"];
  const progress = { segments: buildIds.map((id) => ({ startFrame: B(id).startFrame, endFrame: B(id).endFrame })), startFrame: B("hook-title").startFrame + 2, endFrame: closerStart };

  return {
    focus, highlights, topHighlights, cards, callouts, progress, shifts, marks, frame, topFrame, camera, topCamera, cameraOrbit, cameraPlan, calloutAnchor, toWorld, closerStart,
    split: { ...split, y: SPLIT_Y },
    counter,
    rulerTags,
    dimBars,
    ladder,
    angleMark,
    subject,
  };
};
