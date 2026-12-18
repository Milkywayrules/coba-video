// Episode 1 choreography: everything the scene needs, as pure functions of the frame, built from the narration timing.
//
// Timing comes from `EpisodeTiming` (real manifest or the estimate): every beat starts when its narration starts, and the
// actions inside a beat hang on the spoken words (`cue`), so the visuals stretch to any voice and any language.
//
// Vocabulary: docs/GLOSSARY.md (Ghost, Focus parts, Highlight, Callout, Spec tag, Captions, Drop-in, Isolate, Push-in...).
// Two Focus layers drive the bike (see bike/Bike.tsx):
//   L1 = the parts that are BUILT: solid, or Ghost when they are not the subject of the beat (Isolate); hidden before they land
//   L2 = placeholders: the Ghost of parts that are not built yet ("where will it go"); hidden once the part has landed
import {
  cueFrame,
  pacedOffsetS,
  fitOrbit,
  lerpOrbit,
  orbitPose,
  stageRect,
  type Bible,
  type CameraPose,
  type EpisodeTiming,
  type FocusKeyframe,
  type FocusState,
  type HighlightSpan,
  type OrbitParams,
  type PixelRect,
  type Vec3,
  projectToScreen,
  projectedRadius,
} from "../../../../shared";
import {
  BIKE_POINTS,
  CASSETTE_POINTS,
  PART_ANCHORS,
  DIMS,
  DRIVETRAIN_POINTS,
  FRONT_BRAKE_POINTS,
  PART_IDS,
  PART_TAGS,
  REAR_HUB_POINTS,
  REAR_WHEEL_POINTS,
  drivetrainAngles,
  type BikeMotion,
  type DriveSpec,
  type PartId,
} from "../bike";
import { CRANK_START } from "../bike/Drivetrain";
import { FRONT_CALIPER } from "../bike/Brakes";
import { CASSETTE } from "../bike/dims";
import { HW_R_GIANT, HW_R_NORMAL, HW_R_REAR, highWheelerPoints } from "../bike/HighWheeler";
import { PAWLS, RATCHET_STEP, RATCHET_TEETH } from "./props3d";
import { clamp01, dropK, ease, lerp, prog, smooth, track, type Key } from "./tracks";

export const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);

/** The bike stands centred on the road slab (its extremes are ~74 cm behind and ~92 cm ahead of the bottom bracket). */
export const BIKE_X = -0.88;
/** The hill: the road bends up by this angle (rad, 14.6 degrees) at a hinge AHEAD of the bike (`Choreo.hingeX`). */
export const HILL_TILT = 0.255;
/** Tyre radius in world units (700x25c: 336 mm). One wheel turn rolls 2 * pi * this = 2.11 m. */
const TIRE_R_U = DIMS.TIRE_R * DIMS.MM;
const BB_Y = DIMS.BB[1] * DIMS.MM;
/** Rear / front tyre contact points in the bike frame (the bike's pose is built from them: they stay ON the road). */
const REAR_X = DIMS.REAR_AXLE[0] * DIMS.MM;
const FRONT_X = DIMS.FRONT_AXLE[0] * DIMS.MM;
const WHEELBASE_U = FRONT_X - REAR_X;
export const FOV = 24;
/** The distance label on the ruler (digits, as on the Stat tag). */
export const RULER_LABEL = "~9.5 M";
/** The ruler lies on the road between the dashed line and the near edge. */
export const RULER_Z = 2.0;

// --- part sets ---------------------------------------------------------------------------------------------------------
const ids = (...keys: string[]): PartId[] => PART_IDS.filter((id) => keys.includes(id) || (PART_TAGS[id] as readonly string[]).some((t) => keys.includes(t)));
const WHEEL_REAR = ids("wheel_rear");
const WHEEL_FRONT = ids("wheel_front");
const REAR_TIRE_RIM_SPOKES = ids("tire_rear", "rim_rear", "spokes_rear");
/** The close-ups of the shift beats sit inside the rear wheel: its Ghost spokes would sweep across the cassette (white clutter, and a lot of frame-to-frame change), so only tyre + rim stay as the hint. */
const REAR_TIRE_RIM = ids("tire_rear", "rim_rear");
const HUB_REAR = ids("hub_rear");
const WHEELS = ids("wheels");
const FRAME = ids("frame");
const FORK = ids("fork");
const SADDLE = ids("saddle", "seatpost");
const BARS = ids("handlebar", "stem", "headset");
const CRANKSET = ids("chainring_big", "crank_right", "crank_left", "pedal_right", "pedal_left");
const COG11 = ids("cog_11");
const COGS_ALL = ids("cassette");
const COGS_MORE = COGS_ALL.filter((c) => c !== "cog_11");
const SMALL_RING = ids("chainring_small");
const CHAIN = ids("chain");
const RD = ids("derailleur_rear");
const CSHIFT = ids("cable_shift");
const FD = ids("derailleur_front");
const BRAKE_FRONT = ids("brake_front");
const BRAKE_REST = ids("brake_rear", "cable_brake", "brake_lever_left", "brake_lever_right");
const BRAKES_ALL = [...BRAKE_FRONT, ...BRAKE_REST];
const ALL = [...PART_IDS];
const uniq = <T,>(a: T[]): T[] => [...new Set(a)];
const minus = <T,>(a: T[], b: T[]): T[] => a.filter((x) => !b.includes(x));

// --- Focus timelines ---------------------------------------------------------------------------------------------------
interface Ev {
  frame: number;
  states: Partial<Record<PartId, FocusState>>;
  fadeS?: number;
}

const snapshot = (solid: PartId[], ghost: PartId[]): Record<string, FocusState> => {
  const s: Record<string, FocusState> = { "*": "hidden" };
  for (const id of ghost) s[id] = "ghost";
  for (const id of solid) s[id] = "solid";
  return s;
};

const toKeyframes = (evs: { frame: number; states: Record<string, FocusState>; fadeS?: number }[]): FocusKeyframe[] => {
  const sorted = evs.map((e, i) => ({ e, i })).sort((a, b) => a.e.frame - b.e.frame || a.i - b.i).map((x) => x.e);
  return sorted.map((e) => ({ frame: e.frame, states: e.states, fadeS: e.fadeS }));
};

// --- drive layouts -----------------------------------------------------------------------------------------------------
const S0: DriveSpec = { ring: 50, cog: 11, rd: false }; // plain taut chain: the beats before the derailleur
const S1: DriveSpec = { ring: 50, cog: 11, rd: true }; // chain re-routed through the rear derailleur
const S2: DriveSpec = { ring: 50, cog: 12, rd: true }; // shifted one cog
const S3: DriveSpec = { ring: 34, cog: 12, rd: true }; // front derailleur: onto the small ring

export interface FrameState {
  pedalTurns: number;
  rollAngle: number;
  frontRollAngle?: number;
  cogAngle: number;
  ringAngle?: number;
  wheelBlur: number;
  frontWheelBlur?: number;
  drive: DriveSpec;
  driveTo?: DriveSpec;
  blend: number;
  chainReveal: number;
  motion: BikeMotion;
  squeeze?: number;
  lever?: number;
  /** Problem-push: the high-wheeler (penny-farthing) of the "first pedal bikes" gag. `x`/`z`: where its front axle stands on the road, `dy`: drop-in height (world units). Absent = not on screen. */
  hw?: { R: number; roll: number; rearRoll: number; frontBlur: number; rearBlur: number; x: number; z: number; dy: number };
  /** Problem-push: the modern bike steps aside (world units, added to its position) while the high-wheeler is on screen. */
  side: { dx: number; dz: number };
  /** Treadmill: how far the road has moved under the bike (world units, positive = bike went forward). Frozen on the hill. */
  scroll: number;
  /** Ramp angle (rad) about the hinge. */
  tilt: number;
  /** Where the bike is: its rear tyre contact point on the road (world) and its pitch (rad, includes the little wobble after the stall). */
  bike: { x: number; y: number; pitch: number };
  ruler?: { x0: number; x1: number };
  sparkT: number;
  /** Teaser: the soft teal glow ring around the revealed ratchet (end hold, gentle pulse). */
  hubGlow?: { appear: number; pulse: number };
  /** Teaser ("the click was inside all along"): the ratchet ring + pawls inside the Ghost hub. `glow` per tooth, `kick` per pawl (see props3d FreehubCore). */
  ratchet?: { appear: number; phi: number; glow: number[]; kick: number[]; pulse: number };
}

export interface CardSpec {
  variant: "title" | "stat" | "alert";
  text: string;
  start: number;
  end: number;
}

export interface CalloutSpec {
  /** Key in PART_ANCHORS. */
  anchor: string;
  label: string;
  start: number;
  end: number;
  /** Where the tag sits relative to the anchor, px. */
  offset: [number, number];
  /** Ring around the part. False when a 3D Highlight rings the same part meanwhile: one ring at a time. */
  marker: boolean;
}

export interface CameraMove {
  index: number;
  arriveFrame: number;
  startFrame: number;
  authoredMoveS: number;
  /** Seconds the move really takes (>= authored, >= min_move_s, >= what the speed limits need). */
  moveS: number;
  /** True when the limits forced it to be longer than authored. */
  stretched: boolean;
  deg: number;
  zoom: number;
  pan: number;
  needS: number;
  /** Still time between the previous arrival and the start of this move. */
  holdBeforeS: number;
  az: number;
  el: number;
}

export interface Choreo {
  focus: FocusKeyframe[];
  placeholders: FocusKeyframe[];
  /** Focus timeline of the high-wheeler (its own part ids, bike/HighWheeler.tsx). */
  hwFocus: FocusKeyframe[];
  /** Teaser: the frame of every freehub tick (visual + sound, one per tick). */
  ticks: number[];
  /** From this frame on the ghost near-camera fade is off (the teaser's tight hub close-up is mostly Ghost). */
  noNearFadeFrom: number;
  highlights: HighlightSpan[];
  cards: CardSpec[];
  callouts: CalloutSpec[];
  frame: (f: number) => FrameState;
  camera: (f: number, width: number, height: number) => CameraPose;
  /** The same camera as orbit parameters (for measuring speeds). */
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  /** Every camera move with its limits check (review report). */
  cameraPlan: (width: number, height: number) => CameraMove[];
  /** Where a callout anchor (key in PART_ANCHORS, or "ruler_end") is on screen at frame `f`, and the radius of the ring drawn around it (px). */
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  /** Bike frame -> world (the bike's pose: it rides up the ramp on the hill). */
  toWorld: (p: Vec3, f: number) => Vec3;
  /** Road frame -> world (ramp tilt only: the part of the road beyond the hinge swings up). */
  rampToWorld: (p: Vec3, f: number) => Vec3;
  /** World X where the road bends up into the hill. */
  hingeX: number;
  dots: { from: number; to: number; end: number };
  counter: { start: number; end: number; turnsAt: (f: number) => number };
  rulerLabel: { start: number; end: number };
}

export interface BuildOptions {
  timing: EpisodeTiming;
  bible: Bible;
  cards: Record<string, { type: "title" | "stat" | "alert"; text: string }[]>;
  /** Callout text from episode.yaml: beat id -> part name (as written in the yaml) -> label. */
  callouts: Record<string, Record<string, string>>;
  /** Seconds at the end of the episode that belong to the brand closer (no narration): the last camera move keeps going, the teaser tag leaves when it starts. */
  endHoldS?: number;
}

export const buildChoreo = ({ timing, bible, cards: cardData, callouts: calloutData, endHoldS = 0 }: BuildOptions): Choreo => {
  const total = timing.totalFrames;
  const B = (id: string) => timing.byId[id];
  /**
   * Frame `s` seconds into the RAW narration of the beat (the TTS take, before the pacing step added silence), moved to the same spot in the
   * paced beat: a move written against a word still lands on that word. Spacings inside a sequence are written with `sec()` on top of one `rel`.
   */
  const rel = (id: string, s: number) => B(id).startFrame + sec(pacedOffsetS(B(id), s));
  /** Frame of a spoken word (first match, or the nth); falls back to a fraction of the beat. */
  const cue = (id: string, re: RegExp, frac: number, nth = 0) => cueFrame(B(id), re, frac, FPS, nth);
  const end = (id: string) => B(id).endFrame;

  // ---- cues (words of the real narration; digits as the ASR writes them) -------------------------------------------------
  const c = {
    hookRoad: cue("hook", /^road$/i, 0.3),
    hookBike: cue("hook", /^bike$/i, 0.4),
    skinny: cue("wheels", /^skinny$/i, 0.3),
    thin: cue("wheels", /^thin$/i, 0.5),
    around: cue("wheels", /^around$/i, 0.85),
    hub: cue("wheels", /^hub$/i, 0.92),
    triangles: cue("frame", /^triangles$/i, 0.3),
    flex: cue("frame", /^barely$/i, 0.5),
    pushFirst: cue("problem-push", /^first$/i, 0.2),
    pushBikes: cue("problem-push", /^bikes$/i, 0.3),
    pushOne: cue("problem-push", /^one$/i, 0.5),
    pushBuild: cue("problem-push", /^build$/i, 0.85),
    year: cue("chain", /^(1885|eighteen)/i, 0.1),
    chainPedals: cue("chain", /^pedals$/i, 0.5),
    chainSent: cue("chain", /^sent$/i, 0.68),
    chainBack: cue("chain", /^back$/i, 0.8),
    ratioTiny: cue("ratio", /^tiny$/i, 0.15),
    ratioFifty: cue("ratio", /^(fifty|50)$/i, 0.3),
    ratioEleven: cue("ratio", /^(eleven|11)$/i, 0.4),
    ratioEvery: cue("ratio", /^every$/i, 0.45),
    ratioHalf: cue("ratio", /^half$/i, 0.7),
    ratioAlmost: cue("ratio", /^almost$/i, 0.8),
    ratioMeters: cue("ratio", /^meters$/i, 0.86),
    hillFlat: cue("problem-hill", /^flat$/i, 0.15),
    hillHill: cue("problem-hill", /^hill$/i, 0.4),
    hillSame: cue("problem-hill", /^same$/i, 0.55),
    hillLegs: cue("problem-hill", /^legs$/i, 0.72),
    hillStop: cue("problem-hill", /^stop$/i, 0.84),
    cassCogs: cue("cassette", /^cogs$/i, 0.1),
    cassBack: cue("cassette", /^back$/i, 0.17),
    cassSmaller: cue("cassette", /^smaller$/i, 0.27),
    cass34: cue("cassette", /^(thirty-four|34)$/i, 0.43),
    cass30: cue("cassette", /^(thirty|30)$/i, 0.5),
    cassEasy: cue("cassette", /^easy$/i, 0.93),
    cassSlow: cue("cassette", /^slow$/i, 0.82),
    shChain: cue("problem-shift", /^chain$/i, 0.3),
    shStuck: cue("problem-shift", /^stuck$/i, 0.4),
    shJump: cue("problem-shift", /^(how|jump)$/i, 0.75),
    drMeet: cue("derailleur", /^derailleur$/i, 0.04),
    drPulleys: cue("derailleur", /^pulleys$/i, 0.28),
    drCable: cue("derailleur", /^cable$/i, 0.4),
    drSwings: cue("derailleur", /^swings$/i, 0.44),
    drCog: cue("derailleur", /^cog$/i, 0.72),
    drSpring: cue("derailleur", /^spring$/i, 0.81, 1),
    gcFront: cue("gears-count", /^front$/i, 0.2),
    gcTwo: cue("gears-count", /^two$/i, 0.3),
    gcEleven: cue("gears-count", /^(eleven|11)$/i, 0.47),
    gcTwenty: cue("gears-count", /^(twenty-two|22)$/i, 0.74),
    brLast: cue("brakes", /^last$/i, 0.05),
    brIt: cue("brakes", /^it$/i, 0.3), // "it has to stop": the brakes snap on here (the camera is still swinging round to the front)
    brPull: cue("brakes", /^pull$/i, 0.43),
    brPads: cue("brakes", /^pads$/i, 0.7),
    brSqueeze: cue("brakes", /^squeeze$/i, 0.76),
    tzWhy: cue("teaser", /^why$/i, 0.35),
    tzClick: cue("teaser", /^click$/i, 0.56),
  };

  /** Teaser ("the click was inside all along"): the wheel coasts as the question starts, the camera dives to the hub, the hub + cassette turn Ghost (x-ray) on "click", the ratchet
   * ring with its pawls appears inside, then it ticks (a tick lights one tooth and flicks one pawl). */
  const tzCoast = c.tzWhy - sec(0.1);
  const tzGhost = c.tzClick + sec(0.25);
  const tzRing = tzGhost + sec(0.75);
  const tzTick0 = tzGhost + sec(1.2);

  // ---- build events: (what lands when) -------------------------------------------------------------------------------------
  interface Drop {
    keys: string[]; // motion keys: part ids or groups ("wheel_rear")
    parts: PartId[]; // the parts that become solid when the drop starts
    start: number;
    dur: number;
    from: [number, number, number];
  }
  const drops: Drop[] = [];
  const addDrop = (keys: string[], parts: PartId[], start: number, dur: number, from: [number, number, number]) => drops.push({ keys, parts, start, dur, from });

  // hook: two wheels drop onto the slab
  addDrop(["wheel_rear"], WHEEL_REAR, c.hookRoad - sec(0.1), sec(0.8), [0, 7, 0]);
  addDrop(["wheel_front"], WHEEL_FRONT, c.hookBike - sec(0.05), sec(0.8), [0, 7, 0]);
  // frame: tubes drop in one by one (two triangles), then fork, saddle, handlebar snap on
  const tubes: [PartId, [number, number, number]][] = [
    ["seat_tube", [0, 8, 0]],
    ["bb_shell", [0, 8, 0]],
    ["down_tube", [6, 8, 0]],
    ["chain_stays", [-7, 6, 0]],
    ["seat_stays", [-4, 8, 0]],
    ["top_tube", [0, 9, 0]],
    ["head_tube", [5, 9, 0]],
  ];
  tubes.forEach(([id, from], i) => addDrop([id], [id], rel("frame", 0.35) + sec(0.27 * i), sec(0.55), from));
  addDrop(["fork"], FORK, rel("frame", 4.9), sec(0.55), [4, 8, 0]);
  addDrop(["saddle", "seatpost"], SADDLE, rel("frame", 5.45), sec(0.55), [0, 8, 0]);
  addDrop(["handlebar", "stem", "headset"], BARS, rel("frame", 6.0), sec(0.55), [3, 8, 0]);
  // chain beat: crankset drops into the bottom bracket, one cog slides onto the hub, the chain streams in
  addDrop(["chainring_big", "crank_right", "crank_left", "pedal_right", "pedal_left"], CRANKSET, c.chainPedals - sec(0.25), sec(0.7), [0, 7, 0]);
  addDrop(["cog_11"], COG11, c.chainSent, sec(0.6), [0, 0, 5]);
  // cassette: ten more cogs slide on in a cascade, the small chainring pops in (scale)
  COGS_MORE.forEach((id, i) => addDrop([id], [id], rel("cassette", 0.3) + sec(0.13 * i), sec(0.5), [0, 0, 5]));
  const popStart = c.cassSmaller - sec(0.05);
  const popDur = sec(0.5);
  // derailleur: assembles from behind the dropout; the shift cable comes with it
  addDrop(["derailleur_rear"], RD, rel("derailleur", 0.1), sec(0.7), [-5, 0, 0]);
  // front derailleur
  addDrop(["derailleur_front"], FD, rel("gears-count", 0.0), sec(0.6), [0, 6, 0]);
  // brakes
  addDrop(["brake_front", "brake_rear"], [...BRAKE_FRONT, "brake_rear"], c.brIt - sec(0.1), sec(0.6), [0, 6, 0]);
  addDrop(["brake_lever_left", "brake_lever_right"], ids("brake_lever_left", "brake_lever_right"), c.brIt + sec(0.15), sec(0.6), [0, 6, 0]);

  // ---- L1: built parts ------------------------------------------------------------------------------------------------------
  const L1: { frame: number; states: Record<string, FocusState>; fadeS?: number }[] = [];
  const BUILT = {
    chain: uniq([...WHEELS, ...FRAME, ...FORK, ...SADDLE, ...BARS]),
  };
  L1.push({ frame: 0, states: snapshot([], []) });

  // everything that has a drop appears (solid) when the drop starts; `solidNow` / `ghostNow` track the running state
  let solidNow: PartId[] = [];
  let ghostNow: PartId[] = [];
  const push = (frame: number, solid: PartId[], ghost: PartId[], fadeS = 0.5) => {
    solidNow = uniq(solid);
    ghostNow = minus(uniq(ghost), solidNow);
    L1.push({ frame, states: snapshot(solidNow, ghostNow), fadeS });
  };
  const addSolid = (frame: number, parts: PartId[], fadeS = 0.08) => push(frame, [...solidNow, ...parts], ghostNow, fadeS);
  // Events must be pushed in time order; the lists below are walked in that order.
  const timeline: { frame: number; run: () => void }[] = [];
  const at = (frame: number, run: () => void) => timeline.push({ frame, run });

  for (const d of drops.filter((x) => x.parts.length)) at(d.start, () => addSolid(d.start, d.parts));
  at(rel("derailleur", 0.8), () => addSolid(rel("derailleur", 0.8), CSHIFT, 0.5));
  at(c.chainBack, () => addSolid(c.chainBack, CHAIN, 0.2));
  at(popStart, () => addSolid(popStart, SMALL_RING));
  at(c.brIt + sec(0.1), () => addSolid(c.brIt + sec(0.1), ids("cable_brake"), 0.5));

  // isolate / un-isolate moves. Rule (bible ghost.focus_rule): the part the narrator talks about, or a card / callout points at, is ALWAYS
  // solid; Ghost is only for parts we are not talking about. problem-push: the built bike turns Ghost (the high-wheeler is the subject, with its own solid parts).
  // problem-push: the modern bike (built so far) turns Ghost and steps aside for the high-wheeler, then comes back solid in the pause before "Then, in 1885"
  // (hidden, NOT ghost: the high-wheeler stands alone, nothing overlaps; it rolls out as the modern bike fades back in)
  at(c.pushFirst - sec(0.1), () => push(c.pushFirst - sec(0.1), [], [], 0.45));
  at(B("chain").startFrame - sec(0.4), () => push(B("chain").startFrame - sec(0.4), [...WHEELS, ...FRAME, ...FORK, ...SADDLE, ...BARS], [], 0.7));
  at(c.chainPedals - sec(0.5), () => push(c.chainPedals - sec(0.5), [...FRAME, ...HUB_REAR], [...WHEEL_FRONT, ...REAR_TIRE_RIM_SPOKES, ...FORK, ...SADDLE, ...BARS], 0.7));
  at(rel("ratio", 0.1), () => push(rel("ratio", 0.1), [...WHEELS, ...CRANKSET, ...COG11, ...CHAIN], [...FRAME, ...FORK, ...SADDLE, ...BARS], 0.6));
  at(rel("problem-hill", 0.0), () => push(rel("problem-hill", 0.0), [...WHEELS, ...FRAME, ...FORK, ...SADDLE, ...BARS, ...CRANKSET, ...COG11, ...CHAIN], [], 0.6));
  // cassette: isolate the drivetrain; the gears are the subject (solid), the chain is context (Ghost: a drivetrain without its chain looks wrong), it is solid again in problem-shift
  at(rel("cassette", 0.1), () => push(rel("cassette", 0.1), [...HUB_REAR, ...CRANKSET, ...COG11], [...CHAIN, ...WHEEL_FRONT, ...REAR_TIRE_RIM_SPOKES, ...FRAME, ...FORK, ...SADDLE, ...BARS], 0.6));
  // "barely one wheel turn per pedal turn" + the 1.1 TURNS card: the rear wheel is the subject now
  at(c.cass34 - sec(0.3), () => push(c.cass34 - sec(0.3), [...solidNow, ...WHEEL_REAR], ghostNow, 0.6));
  at(rel("problem-shift", 0.0), () => push(rel("problem-shift", 0.0), [...HUB_REAR, ...CRANKSET, ...COGS_ALL, ...SMALL_RING, ...CHAIN], [...WHEEL_FRONT, ...REAR_TIRE_RIM, ...FRAME, ...FORK, ...SADDLE, ...BARS], 0.4));
  at(rel("derailleur", 0.0), () => push(rel("derailleur", 0.0), [...HUB_REAR, ...CRANKSET, ...COGS_ALL, ...SMALL_RING, ...CHAIN], [...WHEEL_FRONT, ...REAR_TIRE_RIM, ...FRAME, ...FORK, ...SADDLE, ...BARS], 0.4));
  // gears-count: the front derailleur clamps onto the seat tube, so the frame is solid again from the start of the beat
  at(rel("gears-count", 0.0), () => push(rel("gears-count", 0.0), [...ALL.filter((p) => !BRAKES_ALL.includes(p))], [], 0.9));
  at(c.brIt, () =>
    push(
      c.brIt,
      [...WHEEL_FRONT, ...FORK, ...BRAKES_ALL],
      ALL.filter((p) => !BRAKES_ALL.includes(p) && !WHEEL_FRONT.includes(p) && !FORK.includes(p)),
      0.6,
    ),
  );
  at(rel("payoff", 0.0), () => push(rel("payoff", 0.0), ALL, [], 0.6));
  {
    // Teaser: it continues from the payoff's solid bike (no wide all-ghost shot). On "click" the camera is already diving at the hub: everything except the rear tyre + rim
    // (the wheel we are asking about) becomes Ghost, a cutaway; the hub and the cassette let us see the ratchet ring inside (solid, teal).
    const wheelRim = [...REAR_TIRE_RIM];
    at(tzGhost, () => push(tzGhost, wheelRim, minus(ALL, [...wheelRim, ...ids("spokes_rear", "chain_stays", "seat_stays")]), 1.0)); // the stays pass right in front of the lens (a pale slab with hard window edges behind the closer): hidden; the coasting spokes would smear into streaks in the close-up: they are left out
  }
  timeline.sort((a, b) => a.frame - b.frame).forEach((t) => t.run());

  // ---- L2: placeholders (Ghost of parts that are not built yet) ------------------------------------------------------------
  const L2: { frame: number; states: Record<string, FocusState>; fadeS?: number }[] = [{ frame: 0, states: snapshot([], []) }];
  // Each event edits the set of placeholders. The Ghost is fluid: the whole bike is there in the hook (the series' signature), then it only
  // appears where it says "this goes here" for the parts of the beat at hand, and vanishes when it is not useful (the wheel close-up, the
  // giant-wheel gag, the ratio / hill beats). The rear derailleur's comes back on the question "how does it jump?".
  const phOps: { frame: number; fadeS: number; apply: (ph: PartId[]) => PartId[] }[] = [
    { frame: sec(0.15), fadeS: 0.9, apply: () => [...ALL] },
    ...drops.filter((d) => d.parts.length).map((d) => ({ frame: d.start + Math.round(d.dur * 0.55), fadeS: 0.35, apply: (ph: PartId[]) => minus(ph, d.parts) })),
    { frame: rel("wheels", 0.2), fadeS: 0.8, apply: () => [] }, // wheel close-up: no ghost bike around the hub
    { frame: rel("frame", 0.0), fadeS: 0.9, apply: () => uniq([...FRAME, ...FORK, ...SADDLE, ...BARS]) }, // "now connect them": where the frame goes
    { frame: rel("derailleur", 0.8), fadeS: 0.35, apply: (ph: PartId[]) => minus(ph, CSHIFT) },
    { frame: c.chainBack, fadeS: 0.35, apply: (ph: PartId[]) => minus(ph, CHAIN) },
    { frame: popStart, fadeS: 0.35, apply: (ph: PartId[]) => minus(ph, SMALL_RING) },
    { frame: c.brIt + sec(0.1), fadeS: 0.35, apply: (ph: PartId[]) => minus(ph, ids("cable_brake")) },
    { frame: rel("chain", 0.2), fadeS: 0.5, apply: () => [...CRANKSET, ...COG11, ...CHAIN] }, // "the pedals to the middle": where the crankset, the cog and the chain go
    { frame: rel("cassette", 0.0), fadeS: 0.5, apply: () => [...COGS_MORE, ...SMALL_RING] }, // "stack bigger cogs, add a smaller ring"
    { frame: c.shJump - sec(0.1), fadeS: 0.5, apply: (ph: PartId[]) => uniq([...ph, ...RD, ...CSHIFT]) },
  ];
  let ph: PartId[] = [];
  for (const op of phOps.map((o, i) => ({ o, i })).sort((x, y) => x.o.frame - y.o.frame || x.i - y.i).map((x) => x.o)) {
    ph = op.apply(ph);
    L2.push({ frame: op.frame, states: snapshot([], ph), fadeS: op.fadeS });
  }

  const focus = toKeyframes(L1);
  const placeholders = toKeyframes(L2);

  // ---- Highlights -----------------------------------------------------------------------------------------------------------
  const TEAL = bible.palette.pair_b;
  const hl = (idList: string | string[], from: number, to?: number, color?: string): HighlightSpan => ({ ids: idList, from, to, color });
  const highlights: HighlightSpan[] = [
    // wheels: tires, then spokes (tension), then hub
    hl(["tire_front", "tire_rear"], c.skinny - sec(0.1), c.skinny + sec(1.0)),
    hl(["spokes_front", "spokes_rear"], c.thin - sec(0.1), c.around),
    hl(["hub_front", "hub_rear"], c.around, end("wheels") + sec(0.3)),
    // frame: the two triangles flash orange and teal
    hl(["head_tube", "top_tube", "down_tube", "seat_tube"], c.triangles - sec(0.15), c.triangles + sec(0.95)),
    hl(["seat_stays", "chain_stays", "bb_shell"], c.triangles + sec(0.9), c.flex + sec(0.45), TEAL),
    // ratio
    hl(["chainring_big"], rel("ratio", 0.0), c.ratioTiny),
    hl(["cog_11"], c.ratioTiny, c.ratioEvery - sec(0.3)),
    // cassette beat
    hl(["cassette"], c.cassCogs, c.cassBack + sec(0.6)),
    hl(["chainring_small"], c.cass34 - sec(0.1), c.cass30),
    hl(["cog_30"], c.cass30 - sec(0.05), c.cass30 + sec(1.5)),
    // problem-shift: the chain sits on one cog
    // (one ring at a time: the chain first, then the cog it sits on)
    hl(["chain"], c.shChain, c.shStuck - sec(0.05)),
    hl(["cog_11"], c.shStuck, c.shJump - sec(0.3)),
    // derailleur: the body and cage, then (callout on the pulleys) nothing, then the cable, then the body again
    hl(["derailleur_rear"], c.drMeet - sec(0.1), c.drPulleys - sec(0.4)),
    hl(["cable_shift"], c.drCable - sec(0.05), c.drSwings + sec(0.6)),
    hl(["derailleur_rear"], c.drSpring, end("derailleur") - sec(0.1)),
    // gears-count
    hl(["derailleur_front"], rel("gears-count", 0.5), c.gcTwo),
    hl(["chainring_big", "chainring_small"], c.gcTwo - sec(0.05), c.gcEleven - sec(0.1)),
    hl(["cassette"], c.gcEleven - sec(0.05), c.gcEleven + sec(0.9)),
    // brakes
    hl(["brake_front", "brake_rear"], c.brPads - sec(0.1), end("brakes") - sec(0.05)),
  ];

  // Read time (bible cards.min_read): a spec tag or callout stays up at least max(min_s, per_word_s * words + plus_s); the words of both lines of a
  // spec tag count, symbols like "=" and "÷" do not.
  const MR = bible.cards.min_read ?? { min_s: 1.5, per_word_s: 0.3, plus_s: 0.5 };
  const readFrames = (text: string): number => {
    const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    return sec(Math.max(MR.min_s, MR.per_word_s * words + MR.plus_s));
  };

  // ---- Spec tags and Callouts (text from episode.yaml) -----------------------------------------------------------------
  const cardStart: Record<string, number> = {
    hook: rel("hook", 0.12),
    "problem-push": c.pushOne - sec(0.1),
    chain: c.year - sec(0.05),
    ratio: c.ratioFifty - sec(0.1),
    "problem-hill": c.hillHill,
    cassette: c.cass34 - sec(0.1),
    "problem-shift": c.shStuck - sec(0.1),
    "gears-count": c.gcTwo - sec(0.1),
    payoff: rel("payoff", 0.05),
    teaser: rel("teaser", 0.05),
  };
  const cards: CardSpec[] = [];
  for (const b of timing.beats) {
    const cs = cardData[b.id];
    if (!cs || cs.length === 0 || cardStart[b.id] === undefined) continue;
    const start = cardStart[b.id];
    cards.push({ variant: cs[0].type, text: cs[0].text, start, end: Math.max(b.endFrame - (b.id === "teaser" ? sec(endHoldS) : sec(0.22)), start + readFrames(cs[0].text)) });
  }

  // Which part (yaml name) points at which anchor (bike/anchors.ts), when, and where the tag sits relative to the part (px).
  const calloutPlan: Record<string, { part: string; anchor: string; start: number; end?: number; offset: [number, number] }[]> = {
    wheels: [
      { part: "spokes", anchor: "spokes_rear", start: c.thin + sec(0.1), end: c.around - sec(0.1), offset: [-300, -150] },
      { part: "hub", anchor: "hub_rear", start: c.around - sec(0.05), end: end("wheels") + sec(0.45), offset: [250, 190] },
    ],
    ratio: [
      { part: "chainring_big", anchor: "chainring_big", start: c.ratioFifty, end: c.ratioEvery - sec(0.15), offset: [170, -250] },
      { part: "cog_11", anchor: "cog_11", start: c.ratioEleven - sec(0.4), end: c.ratioEvery - sec(0.15), offset: [-170, -250] },
    ],
    cassette: [
      { part: "cassette", anchor: "cassette", start: c.cassCogs, end: c.cassSmaller + sec(0.1), offset: [200, -290] },
      { part: "chainring_small", anchor: "chainring_small", start: c.cassSmaller + sec(0.45), end: c.cass34 + sec(0.3), offset: [-150, -280] },
    ],
    "problem-shift": [{ part: "cassette", anchor: "cassette", start: c.shJump - sec(0.15), offset: [180, -270] }],
    derailleur: [
      { part: "rear_derailleur", anchor: "derailleur_rear", start: c.drMeet - sec(0.05), end: c.drPulleys - sec(0.4), offset: [-260, 270] },
      { part: "jockey_wheels", anchor: "jockey_wheels", start: c.drPulleys - sec(0.35), end: c.drCable - sec(0.1), offset: [-260, 280] },
    ],
    "gears-count": [{ part: "derailleur_front", anchor: "derailleur_front", start: c.gcFront, end: c.gcTwo - sec(0.3), offset: [-30, -170] }],
    brakes: [{ part: "brake_front", anchor: "brake_front", start: c.brPads, offset: [-230, -250] }],
  };
  const callouts: CalloutSpec[] = [];
  for (const b of timing.beats) {
    for (const p of calloutPlan[b.id] ?? []) {
      const label = calloutData[b.id]?.[p.part];
      if (!label) continue;
      const cEnd = Math.max(p.end ?? b.endFrame - sec(0.1), p.start + readFrames(label));
      // the 3D Highlight ring and the Callout ring never stack: a Callout over a part that is Highlighted meanwhile gets a dot instead
      const target = p.anchor === "jockey_wheels" ? "derailleur_rear" : p.anchor;
      const ringed = highlights.some((h) => (Array.isArray(h.ids) ? h.ids : [h.ids]).includes(target) && h.from < cEnd && (h.to ?? Infinity) > p.start);
      callouts.push({ anchor: p.anchor, label, start: p.start, end: cEnd, offset: p.offset, marker: !ringed });
    }
  }
  // Not in episode.yaml: the distance the ruler measures.
  callouts.push({ anchor: "ruler_end", label: RULER_LABEL, start: c.ratioMeters - sec(0.15), end: Math.max(B("problem-hill").startFrame + sec(0.2), c.ratioMeters - sec(0.15) + readFrames(RULER_LABEL)), offset: [0, -230], marker: true });

  // ---- Pedals ---------------------------------------------------------------------------------------------------------------
  const pk: Key[] = [[0, 0]];
  let turns = 0;
  const pHold = (to: number) => pk.push([to, turns]);
  const pSpin = (to: number, avgRps: number, e: "linear" | "in" | "out" | "inout" = "linear") => {
    const from = pk[pk.length - 1][0];
    turns += (avgRps * Math.max(0, to - from)) / FPS;
    pk.push([to, turns, e]);
  };
  const pTurn = (from: number, to: number, count: number, e: "inout" | "linear" = "inout") => {
    pHold(from);
    turns += count;
    pk.push([to, turns, e]);
  };
  pHold(c.chainBack);
  pSpin(end("chain"), 0.14, "in");
  pSpin(rel("ratio", 0.55), 0.14 / 3, "out"); // coast to a stop under the highlights
  pTurn(c.ratioEvery - sec(0.1), c.ratioAlmost + sec(0.3), 1);
  // Hill: the bike rolls forward on the flat, meets the ramp when the narration says "hill", then loses speed and stalls on "stop".
  // The speed is a smooth profile (rev/s) integrated per frame, so the pedals, the wheels and the distance travelled stay in sync.
  const HILL_V = 0.28; // pedal rev/s at cruise: about 27 units (2.7 m) per second
  const hillGo = rel("problem-hill", 0.15);
  const hillMeet = c.hillHill + sec(0.1); // the front tyre reaches the hinge
  const hillStop = c.hillStop + sec(0.3); // standing still
  const hillSpeed = (f: number): number => {
    if (f <= hillGo || f >= hillStop) return 0;
    const up = smooth(prog(f, hillGo, hillGo + sec(0.7)));
    const u = prog(f, hillMeet, hillStop);
    return HILL_V * up * (1 - u) ** 2.4; // from the meeting point on: gentle, ever-slower, ends with zero slope (the climb is ~18 units)
  };
  const hillTurns = new Float64Array(hillStop - hillGo + 2); // cumulative pedal turns since hillGo, per frame
  for (let k = 1; k < hillTurns.length; k++) hillTurns[k] = hillTurns[k - 1] + (hillSpeed(hillGo + k - 1) + hillSpeed(hillGo + k)) / 2 / FPS;
  pHold(hillGo);
  const hillBase = turns;
  turns += hillTurns[hillStop - hillGo];
  pk.push([hillStop, turns]);
  // Close-up beats: the whole cassette turns with the pedals, so its speed is capped by the 30-tooth cog (12 degree pitch):
  // at most about 1/3 of a tooth per frame, or the teeth strobe like a wagon wheel.
  const CAD_CASS = 0.25; // cassette beat: 34/30 -> the 30T cog turns 0.28 rev/s (3.4 deg/frame)
  const CAD_CLOSE = (CAD_CASS * (34 / 30)) / (50 / 11); // the same cog speed with the chain on the 11T cog (0.062 pedal rev/s)
  const CAD_RIDE = 0.15; // brakes beat: a slower roll keeps even the small cassette below half a tooth per frame
  const cassSpin = c.cass34 - sec(0.5);
  pHold(cassSpin);
  pSpin(cassSpin + sec(0.5), CAD_CASS / 3, "in");
  pSpin(end("cassette"), CAD_CASS);
  pSpin(end("gears-count"), CAD_CLOSE); // problem-shift, derailleur, gears-count
  {
    // smooth ramp up to the brakes beat's cadence (speed follows a smoothstep, the turns are its integral)
    const from = pk[pk.length - 1][0];
    const to = rel("brakes", 1.2);
    const t0 = turns;
    const n = Math.max(1, to - from);
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      pk.push([from + k, t0 + (n / FPS) * (CAD_CLOSE * u + (CAD_RIDE - CAD_CLOSE) * (u ** 3 - u ** 4 / 2))]);
    }
    turns = pk[pk.length - 1][1];
  }
  pSpin(c.brSqueeze - sec(0.1), CAD_RIDE);
  pSpin(c.brSqueeze + sec(0.5), CAD_RIDE / 3, "out");
  pHold(rel("payoff", 0.0));
  pSpin(end("payoff"), 0.75 / 3, "in"); // the finished bike rides off: accelerating
  pSpin(tzCoast, 0.95);
  pSpin(tzCoast + sec(0.45), 0.95 / 3, "out"); // the pedals stop; the wheel keeps spinning (coast, below)
  const pedalAt = (f: number) => {
    if (f > hillGo && f < hillStop) {
      const k = f - hillGo;
      const k0 = Math.floor(k);
      return hillBase + lerp(hillTurns[k0], hillTurns[Math.min(hillTurns.length - 1, k0 + 1)], k - k0);
    }
    return track(pk, f);
  };

  // ---- Drive layout sequence -------------------------------------------------------------------------------------------------
  const trans: { from: DriveSpec; to: DriveSpec; a: number; b: number }[] = [
    { from: S0, to: S1, a: rel("derailleur", 0.7), b: rel("derailleur", 0.7) + sec(0.9) },
    { from: S1, to: S2, a: c.drSwings - sec(0.1), b: c.drCog + sec(0.55) },
    { from: S2, to: S3, a: rel("gears-count", 0.95), b: rel("gears-count", 0.95) + sec(0.85) },
  ];
  const driveAt = (f: number): { drive: DriveSpec; driveTo?: DriveSpec; blend: number } => {
    let drive = S0;
    for (const t of trans) {
      if (f < t.a) return { drive, blend: 0 };
      if (f < t.b) return { drive: t.from, driveTo: t.to, blend: ease("inout", prog(f, t.a, t.b)) };
      drive = t.to;
    }
    return { drive, blend: 0 };
  };

  // ---- problem-push: the high-wheeler (penny-farthing) gag ------------------------------------------------------------------------
  // "The first pedal bikes...": the modern build-in-progress fades out completely (hidden: nothing overlaps), a simple historical high-wheeler ROLLS IN along the
  // road from the left (its wheels turn with the distance), pedals on the front hub; "Want more speed? Build a giant wheel": its front wheel grows to a giant one and it
  // stands alone for the beat; then it rolls out to the right while the modern bike fades back in at the same spot (the chain beat).
  const HW_AT: Vec3 = [5.0, 0, 0]; // front axle ground point (world), where it stands
  const HW_OFF_IN = -17; // rolls in from this far left (world units)
  const HW_OFF_OUT = 19; // rolls out this far right
  const hwIn = c.pushFirst + sec(0.2);
  const hwInDur = sec(1.3);
  const hwOut = B("chain").startFrame - sec(1.15);
  const hwOutDur = sec(0.9);
  const hwGrow = c.pushBuild - sec(0.05);
  const hwGrowEnd = hwGrow + sec(0.9);
  const hwOff = (f: number): number => (f < hwOut ? lerp(HW_OFF_IN, 0, ease("out", prog(f, hwIn, hwIn + hwInDur))) : lerp(0, HW_OFF_OUT, ease("inout", prog(f, hwOut, hwOut + hwOutDur))));
  const hwR = (f: number): number => lerp(HW_R_NORMAL, HW_R_GIANT, ease("outback", prog(f, hwGrow, hwGrowEnd)));
  const hwT1 = c.pushOne - sec(0.25);
  const hwTurns: Key[] = [
    [hwIn + hwInDur, 0],
    [hwT1, 0.25, "out"], // a slow stir while it settles
    [hwT1 + sec(2.4), 1.25, "inout"], // "One pedal turn, one wheel turn": exactly one turn of the wheel (the cranks are on its hub)
    [hwOut, 1.4, "inout"],
  ];
  const hwRollA = new Float64Array(total + 2);
  /** Distance the high-wheeler has rolled (mm): it drives the small rear wheel and the road treadmill. */
  const hwDist = new Float64Array(total + 2);
  /** Extra wheel angles from rolling in / out along the (static) road: front (radius R) and rear (small wheel), radians. */
  const hwFrontMove = new Float64Array(total + 2);
  const hwRearMove = new Float64Array(total + 2);
  for (let f = 0; f < total + 2; f++) {
    hwRollA[f] = -2 * Math.PI * track(hwTurns, f);
    hwDist[f] = f === 0 ? 0 : hwDist[f - 1] + Math.abs(hwRollA[f] - hwRollA[f - 1]) * hwR(f);
    const dOff = f === 0 ? 0 : (hwOff(f) - hwOff(f - 1)) / DIMS.MM; // mm moved forward this frame
    hwFrontMove[f] = (f === 0 ? 0 : hwFrontMove[f - 1]) - dOff / hwR(f);
    hwRearMove[f] = (f === 0 ? 0 : hwRearMove[f - 1]) - dOff / HW_R_REAR;
  }
  const hwFocus: FocusKeyframe[] = [
    { frame: 0, states: { "*": "hidden" } },
    { frame: hwIn, states: { "*": "hidden", highwheeler: "solid" }, fadeS: 0.1 },
    { frame: hwOut + hwOutDur, states: { "*": "hidden" }, fadeS: 0.1 },
  ];

  // ---- Wheels: roll angle, blur, road scroll -------------------------------------------------------------------------------------
  const cassStart = rel("cassette", 0);
  const shiftStart = rel("problem-shift", 0);
  const coastStart = tzCoast;
  const N = total + 2;
  const roll = new Float64Array(N);
  const cog = new Float64Array(N);
  const scroll = new Float64Array(N);
  /** How far the bike itself has ridden (only on the hill: everywhere else the road slides under a bike that stays put). */
  const travel = new Float64Array(N);
  const hillStart = B("problem-hill").startFrame;
  const ringFor = (t: number) => CRANK_START - Math.PI / 2 - 2 * Math.PI * t;
  const specAt = (f: number): DriveSpec => {
    const d = driveAt(f);
    return d.driveTo && d.blend > 0.5 ? d.driveTo : d.drive;
  };
  // Cassette + chainring angle: ONE continuous rotation. The chain layout's absolute angle jumps whenever the layout changes (a new cog or
  // ring under the chain), so we integrate its per-frame increments instead and only let the angle relax, smoothly, towards the
  // value that lines the teeth up with the chain (modulo one tooth: the teeth look the same one pitch later). No snap at a shift.
  const RELAX = 0.07;
  const cogAt = new Float64Array(N);
  const ringAt = new Float64Array(N);
  const trackGear = (f: number, prev: number, which: "cog" | "ring"): number => {
    const spec = specAt(f);
    const raw = drivetrainAngles(pedalAt(f), spec)[which];
    if (f === 0) return raw;
    // The first frame after the chain comes back (shiftStart) still sits in the last, faster interval of the cassette beat's pedal speed:
    // with the chain's 50/11 ratio that would be one frame of a 4x faster cog. Use the interval AHEAD there: the cog speed stays smooth.
    const rawPrev = drivetrainAngles(pedalAt(f - 1), spec)[which];
    const rawNext = drivetrainAngles(pedalAt(f + 1), spec)[which];
    const pred = prev + (f === shiftStart ? rawNext - raw : raw - rawPrev);
    const pitch = (2 * Math.PI) / (which === "cog" ? spec.cog : spec.ring);
    let err = raw - pred;
    err -= pitch * Math.round(err / pitch);
    return pred + RELAX * err;
  };
  let rollBase = 0;
  let coastV = 0;
  let coastR0 = 0;
  for (let f = 0; f < N; f++) {
    const turnsNow = pedalAt(f);
    if (f >= cassStart && f < shiftStart) {
      // the gears shown without a chain: 34 / 30 = 1.13 wheel turns per pedal turn
      if (f === cassStart) rollBase = roll[f - 1] - -2 * Math.PI * (34 / 30) * turnsNow;
      roll[f] = rollBase - 2 * Math.PI * (34 / 30) * turnsNow;
      cog[f] = roll[f];
      ringAt[f] = ringFor(turnsNow);
      cogAt[f] = cog[f];
    } else {
      cogAt[f] = trackGear(f, f > 0 ? cogAt[f - 1] : 0, "cog");
      ringAt[f] = trackGear(f, f > 0 ? ringAt[f - 1] : 0, "ring");
      if (f >= coastStart) {
        if (f === coastStart) {
          coastR0 = roll[f - 1];
          coastV = roll[f - 1] - roll[f - 2];
        }
        const t = (f - coastStart) / FPS;
        const tau = 2.2;
        roll[f] = coastR0 + (coastV * FPS) * tau * (1 - Math.exp(-t / tau));
        cog[f] = cogAt[f]; // the freehub lets go: cranks, chain and cassette stand still while the wheel keeps spinning
      } else {
        roll[f] = cogAt[f];
        cog[f] = roll[f];
      }
    }
    const dRoll = f > 0 ? Math.abs(roll[f] - roll[f - 1]) : 0;
    const rolled = dRoll < 0.6 ? dRoll * TIRE_R_U : 0;
    // on the hill the BIKE rides (the road stays still); everywhere else the road slides under the bike
    const riding = f >= hillStart && f < cassStart;
    const hwRolled = f > 0 ? (hwDist[f] - hwDist[f - 1]) * DIMS.MM : 0;
    scroll[f] = (f > 0 ? scroll[f - 1] : 0) + (riding ? 0 : rolled) + hwRolled;
    travel[f] = (f > 0 ? travel[f - 1] : 0) + (riding ? rolled : 0);
  }
  const idx = (f: number) => Math.min(N - 1, Math.max(0, Math.round(f)));

  // hill: the ramp rises ahead of the bike while the bike rolls up to it; it flattens again at the end of the cassette beat
  const tiltKeys: Key[] = [
    [c.hillHill - sec(0.9), 0],
    [hillMeet + sec(0.1), HILL_TILT, "inout"],
    [rel("cassette", 6.9), HILL_TILT],
    [end("cassette") - sec(0.1), 0, "inout"],
  ];
  /** Where the road bends: the bike's front tyre contact when it meets the ramp. */
  const hingeX = BIKE_X + FRONT_X + travel[Math.min(N - 1, hillMeet)];

  // ratio ruler (road-fixed: it slides back with the road)
  const rulerX1 = BIKE_X + DIMS.FRONT_AXLE[0] * DIMS.MM; // front tyre contact
  const rulerStart = c.ratioEvery - sec(0.1);
  const rulerEndFrame = B("problem-hill").startFrame + sec(0.35);

  // payoff / teaser: slow orbit etc live in the camera; nothing else here
  const pulseAt = (f: number) => 0.5 + 0.5 * Math.sin((f / FPS) * Math.PI * 2 * 0.8);

  // Teaser: the freehub ticks. One tick every ~0.12 s, slowing to ~0.18 s as the wheel coasts down; each lights one ratchet tooth teal and flicks one of the 3 pawls (the
  // pawl carrier steps a third of a tooth per tick, so one pawl clicks per tick, round and round: a slowed-down picture of the real thing, the hub shell turning about the ratchet).
  const tickEnd = total - sec(endHoldS) + sec(0.2); // the last tick is just as the closer starts: the first landing sound (0.35 s later) must not overlap a tick
  const ticks: number[] = [];
  for (let t = tzTick0; t < tickEnd; t += FPS * lerp(0.12, 0.18, prog(t, tzTick0, tickEnd))) ticks.push(Math.round(t));
  const tickPawl = (m: number): { j: number; tooth: number } => {
    const j = (PAWLS - ((m + 1) % PAWLS)) % PAWLS; // the pawl that is lined up with a tooth after m+1 steps of 1/3 tooth
    return { j, tooth: ((m + 1 + j) / PAWLS + (RATCHET_TEETH / PAWLS) * j) % RATCHET_TEETH };
  };
  const ratchetAt = (f: number): NonNullable<FrameState["ratchet"]> => {
    let k = 0;
    while (k < ticks.length && ticks[k] <= f) k++;
    const next = ticks[k];
    const phi = (RATCHET_STEP / PAWLS) * (k + (next !== undefined ? smooth(prog(f, next - 3, next)) : 0));
    const glow: number[] = Array.from({ length: RATCHET_TEETH }, () => 0);
    const kick: number[] = Array.from({ length: PAWLS }, () => 0);
    for (let m = 0; m < ticks.length; m++) {
      const T = ticks[m];
      if (f < T - 3) break;
      const { j, tooth } = tickPawl(m);
      kick[j] = Math.max(kick[j], f < T ? prog(f, T - 3, T) : 1 - prog(f, T, T + 5));
      if (f >= T) glow[tooth] = Math.max(glow[tooth], Math.exp(-(f - T) / (0.3 * FPS)));
    }
    return { appear: ease("out", prog(f, tzRing, tzRing + sec(0.7))), phi, glow, kick, pulse: pulseAt(f) };
  };

  /**
   * The bike's pose: the rear tyre contact point rides along the road (flat, then up the ramp), the front contact is one
   * wheelbase ahead along the road, and the pitch is the line between them. A bike straddling the hinge therefore tips smoothly.
   */
  const bikePose = (f: number): { x: number; y: number; pitch: number } => {
    const th = track(tiltKeys, f);
    const sr = BIKE_X + REAR_X - hingeX + travel[idx(f)]; // rear contact along the road, from the hinge (negative = on the flat)
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const L = WHEELBASE_U;
    const sf = sr >= 0 ? sr + L : sr + L <= 0 ? sr + L : sr * ct + Math.sqrt(L * L - sr * sr * st * st); // front contact: one wheelbase of chord ahead
    const at = (s: number): [number, number] => (s >= 0 ? [hingeX + s * ct, s * st] : [hingeX + s, 0]);
    const r = at(sr);
    const fr = at(sf);
    const pitch = Math.atan2(fr[1] - r[1], fr[0] - r[0]);
    // after the stall the bike rocks a little on its rear tyre
    const wobbleT = (f - (c.hillStop + sec(0.1))) / FPS;
    const wobble = wobbleT > 0 && wobbleT < 1.5 ? 0.012 * Math.sin(wobbleT * Math.PI * 2 * 6) * Math.exp(-wobbleT * 3) : 0;
    return { x: r[0], y: r[1], pitch: pitch + wobble };
  };

  const frame = (f: number): FrameState => {
    const i = idx(f);
    const turnsF = pedalAt(f);
    const d = driveAt(f);
    const motion: BikeMotion = {};
    for (const dr of drops) {
      const k = dropK(f, dr.start, dr.dur);
      if (k <= 0) continue;
      for (const key of dr.keys) motion[key] = { dx: dr.from[0] * k, dy: dr.from[1] * k, dz: dr.from[2] * k };
    }
    // small chainring pops in about the bottom bracket
    if (f >= popStart && f < popStart + popDur) {
      const s = ease("outback", prog(f, popStart, popStart + popDur));
      motion["chainring_small"] = { dy: (1 - s) * BB_Y, scale: Math.max(0.001, s) };
    }
    // the high-wheeler of the problem-push beat
    const hwOn = f >= hwIn - 1 && f <= hwOut + hwOutDur + 2;
    const hw: FrameState["hw"] = hwOn
      ? {
          R: hwR(f),
          roll: hwRollA[i] + hwFrontMove[i],
          rearRoll: -hwDist[i] / HW_R_REAR + hwRearMove[i],
          frontBlur: Math.abs(hwRollA[i] - hwRollA[Math.max(0, i - 1)] + hwFrontMove[i] - hwFrontMove[Math.max(0, i - 1)]),
          rearBlur: Math.abs(hwDist[i] - hwDist[Math.max(0, i - 1)]) / HW_R_REAR + Math.abs(hwRearMove[i] - hwRearMove[Math.max(0, i - 1)]),
          x: HW_AT[0] + hwOff(f),
          z: HW_AT[2],
          dy: 0,
        }
      : undefined;

    const chainReveal = f < c.chainBack ? 0 : f < c.chainBack + sec(1.0) ? ease("out", prog(f, c.chainBack, c.chainBack + sec(1.0))) : 1;

    // brakes
    let squeeze: number | undefined;
    let lever: number | undefined;
    if (f >= rel("brakes", 0)) {
      lever = ease("inout", prog(f, c.brPull, c.brPull + sec(0.6)));
      squeeze = ease("inout", prog(f, c.brSqueeze - sec(0.1), c.brSqueeze + sec(0.4)));
    }
    const sparkStart = c.brSqueeze + sec(0.3);
    const sparkT = (f - sparkStart) / FPS;

    // hill
    const tilt = track(tiltKeys, f);

    const ruler = f >= rulerStart && f < rulerEndFrame ? { x0: rulerX1 - (scroll[idx(f)] - scroll[idx(rulerStart)]), x1: rulerX1 } : undefined;

    // teaser: the ratchet ring is revealed inside the Ghost hub and ticks; a soft glow ring around it breathes through the end hold
    const tzP = ease("out", prog(f, tzRing + sec(0.8), tzRing + sec(1.6)));
    const hubGlow = tzP > 0 ? { appear: tzP, pulse: pulseAt(f) } : undefined;
    const ratchet = f >= tzRing - 1 ? ratchetAt(f) : undefined;

    const blurRear = Math.abs(roll[i] - roll[Math.max(0, i - 1)]);
    return {
      pedalTurns: turnsF,
      rollAngle: roll[i],
      cogAngle: cog[i],
      ringAngle: f >= 1 ? ringAt[i] : undefined,
      wheelBlur: blurRear,
      drive: d.drive,
      driveTo: d.driveTo,
      blend: d.blend ?? 0,
      chainReveal,
      motion,
      squeeze,
      lever,
      hw,
      side: { dx: 0, dz: 0 },
      scroll: scroll[i],
      tilt,
      bike: bikePose(f),
      ruler,
      sparkT: sparkT > 0 && sparkT < 0.5 ? sparkT : 0,
      hubGlow,
      ratchet,
    };
  };

  // ---- Space transforms -----------------------------------------------------------------------------------------------------------
  const rampToWorld = (p: Vec3, f: number): Vec3 => {
    if (p[0] <= hingeX) return p;
    const t = track(tiltKeys, f);
    const dx = p[0] - hingeX;
    return [hingeX + dx * Math.cos(t) - p[1] * Math.sin(t), dx * Math.sin(t) + p[1] * Math.cos(t), p[2]];
  };
  const toWorld = (p: Vec3, f: number): Vec3 => {
    const b = bikePose(f);
    const dx = p[0] - REAR_X;
    const cp = Math.cos(b.pitch);
    const sp = Math.sin(b.pitch);
    return [b.x + dx * cp - p[1] * sp, b.y + dx * sp + p[1] * cp, p[2]];
  };

  // ---- Camera -----------------------------------------------------------------------------------------------------------------------
  interface Shot {
    /** Frame the camera has arrived. */
    at: number;
    /** Seconds it takes to get there from the previous shot. */
    move: number;
    pts: (f: number) => Vec3[];
    az: number;
    el: number;
    /** Slow orbit after arriving: degrees of azimuth per second (starts after the hold, ramps in smoothly). */
    drift?: number;
    /** Seconds the camera stays completely still after arriving (default: bible look.camera.hold_s; the first shot starts moving at once). */
    hold?: number;
    fill?: number;
    /** Fraction of the frame height the subject box starts at (the stage zone's top is 0.24); default: the bible stage zone. */
    top?: number;
    /** Fraction of the frame height the subject box ends at (default: the bible stage zone's bottom, 0.66): a smaller value keeps the subject clear of the brand closer stack. */
    bottom?: number;
    /** A deep dive to a point: the look-at point follows the distance travelled (the destination never drifts out of frame on the way). */
    panLead?: boolean;
    /** Pan timing against the zoom, -1..1 (w + k·w·(1-w)): > 0 the look-at point travels ahead of the zoom, < 0 it lags behind.
     *  The ratio pull-back uses -1: the destination (ruler) sits ahead of the bike, so a late pan keeps the bike in frame sooner. */
    panAhead?: number;
  }
  const bikeShot = (pts: Vec3[]) => (f: number): Vec3[] => pts.map((p) => toWorld(p, f));
  /** The push beat: the modern bike (Ghost, stepped aside) and the high-wheeler at its giant size (a little over, for the pop): static, so the camera never breathes with the growth. */
  const pushPts = (): Vec3[] => highWheelerPoints(HW_R_GIANT * 1.06, HW_AT);
  /** The camera frames the ruler at its FULL length from the start of the move (it unrolls inside the frame): following its growth frame by frame would be a very fast dolly. */
  const rulerFullLen = scroll[idx(c.ratioMeters)] - scroll[idx(rulerStart)];
  const rulerPts = (f: number): Vec3[] => {
    const x0 = rulerX1 - rulerFullLen - 3;
    const x1 = rulerX1;
    return [...bikeShot(BIKE_POINTS)(f), [x0, 0, RULER_Z], [x1, 0, RULER_Z], [x0, 0.5, RULER_Z], [x1 + 0.5, 0.5, 0]] as Vec3[];
  };
  const mm = (x: number, y: number, z = 0): Vec3 => [x * DIMS.MM, y * DIMS.MM, z * DIMS.MM];
  const ring = (cx: number, cy: number, r: number, z: number, n = 16): Vec3[] => Array.from({ length: n }, (_, k) => mm(cx + r * Math.cos((k / n) * Math.PI * 2), cy + r * Math.sin((k / n) * Math.PI * 2), z));
  /** The rear hub with some air around it: the cassette beat's macro (the cogs slide on from outboard). */
  const HUB_CONTEXT: Vec3[] = [...ring(DIMS.REAR_AXLE[0], DIMS.REAR_AXLE[1], 175, 0), ...ring(DIMS.REAR_AXLE[0], DIMS.REAR_AXLE[1], 175, DIMS.Z_CHAIN + 30)];
  /** Bars, levers and the front wheel: the brakes beat's first shot (the cable runs from the lever to the caliper). */
  const FRONT_HALF: Vec3[] = BIKE_POINTS.filter((p) => p[0] > 2);
  const [cpx, cpy] = FRONT_CALIPER.pivot;
  /** The front caliper, both pads and the rim between them. */
  const CALIPER_ZONE: Vec3[] = [mm(cpx - 110, cpy + 40, 70), mm(cpx + 110, cpy + 40, -70), mm(cpx - 110, cpy - 120, 70), mm(cpx + 110, cpy - 120, -70)];
  /** The caliper with the fork crown and the top of the wheel around it: the squeeze reads, and the dolly from the front-half shot stays short. */
  const CALIPER_MID: Vec3[] = [mm(cpx - 230, cpy + 120, 150), mm(cpx + 230, cpy + 120, -150), mm(cpx - 230, cpy - 300, 150), mm(cpx + 230, cpy - 300, -150)];
  /**
   * The hill beat: the camera rides along with the bike and frames it BIG (the whole bike always inside the stage zone). As the bike nears
   * the ramp the box also reaches a little way ahead of its front wheel (up to 40% of the way to where it will stall), so the slope in
   * front of it reads, and the camera comes to rest together with the bike.
   */
  const stalled = bikeShot(BIKE_POINTS)(hillStop + sec(0.3));
  const stallRight = Math.max(...stalled.map((p) => p[0]));
  const hillPts = (f: number): Vec3[] => {
    const b = bikeShot(BIKE_POINTS)(f);
    const w = smooth(prog(f, rel("problem-hill", 1.2), rel("problem-hill", 2.7)));
    const bl = Math.min(...b.map((p) => p[0]));
    const br = Math.max(...b.map((p) => p[0]));
    const left = bl - 1.2;
    const right = br + 1.2 + 0.4 * Math.max(0, stallRight - br) * w;
    return [...b, [left, 0, -2], [left, 0, 2], [right, 0, 0]];
  };
  /** The teaser's end framing: the hub (radius 4.5 cm): the ratchet ring inside it fills the frame above the closer; the closer stack (tagline, CTA, handle) sits below. */
  const HUB_END: Vec3[] = [...ring(DIMS.REAR_AXLE[0], DIMS.REAR_AXLE[1], 40, 0), ...ring(DIMS.REAR_AXLE[0], DIMS.REAR_AXLE[1], 40, 40)];
  // Every shot is the AT (arrival) of a move that starts earlier: the move takes at least `move` seconds, and at least what the bible
  // look.camera limits need (see movePlan); it is written against the spoken words, and the pauses of the paced narration are where the
  // camera holds still. Arrival times sit on the word the shot is about; a long dolly / orbit therefore starts in the pause before it.
  const PAN_AHEAD = Number(process.env.PAN_AHEAD ?? -1);
  const shots: Shot[] = [
    { at: 0, move: 0, pts: bikeShot(BIKE_POINTS), az: -34, el: 15, drift: 2.5, hold: 0, fill: 0.95 },
    // wheels: push in on the rear wheel as "skinny tires" is said, hold there for tyres, spokes, hub
    { at: c.skinny + sec(0.65), move: 2.0, pts: bikeShot(REAR_WHEEL_POINTS), az: -16, el: 12, drift: 1.2, fill: 0.97 },
    // frame: one slow pull-back that starts when "hub." is done (the hub tag is still up) and lands while the tubes drop in
    { at: rel("frame", 1.45), move: 2.0, pts: bikeShot(BIKE_POINTS), az: -22, el: 18, drift: 1.5, fill: 0.95 },
    // problem-push: swing round to the front three-quarter while the frame beat finishes and "But how do you push it?" is said
    { at: rel("problem-push", 2.3), move: 3.0, pts: pushPts, az: 24, el: 12, fill: 0.95 },
    // chain: the giant wheel stands in the pause, then the camera swings to the drivetrain and arrives at "moved the pedals"
    { at: rel("chain", 2.7), move: 3.2, pts: bikeShot(DRIVETRAIN_POINTS), az: -10, el: 10, drift: 2, fill: 0.95 },
    // ratio: the camera HOLDS the drivetrain (chain beat's shot) while the "50 TEETH" / "11 TEETH" callouts are up (both the chainring and the cog inside the stage zone),
    // then the slow pull-back to the whole bike with the ruler starts when they leave (on "Every pedal turn") and counts the turns
    { at: c.ratioEvery + sec(4.4), move: 4.1, pts: rulerPts, az: 34, el: 14, fill: 0.95, panLead: true, panAhead: PAN_AHEAD },
    // the camera rides along with the bike, then settles on the slope (the climb must read: the road is still, the bike moves up it)
    { at: rel("problem-hill", 2.7), move: 3.5, pts: hillPts, az: -9, el: 8, fill: 1.0 },
    // cassette: starts pushing in on the hub when the bike has stalled, in the silence after "stop."
    { at: rel("cassette", 1.6), move: 3.7, pts: bikeShot(HUB_CONTEXT), az: -44, el: 13, fill: 0.95 },
    { at: c.cass34, move: 1.6, pts: bikeShot(DRIVETRAIN_POINTS), az: -24, el: 12, drift: 1.5, fill: 0.95 },
    // problem-shift: in on the chain / cassette, arrives as "stuck" is said
    { at: rel("problem-shift", 1.3), move: 2.2, pts: bikeShot(REAR_HUB_POINTS), az: -30, el: 10, fill: 0.95 },
    { at: rel("derailleur", 1.4), move: 1.0, pts: bikeShot(CASSETTE_POINTS), az: -40, el: 12, drift: -2, fill: 0.95 },
    // gears-count: out to the whole drivetrain (both derailleurs) while "The spring keeps everything tight." finishes
    { at: rel("gears-count", 0.9), move: 2.6, pts: bikeShot(DRIVETRAIN_POINTS), az: -12, el: 12, fill: 0.95, top: 0.38 },
    // brakes: the camera leaves the drivetrain after "22 gears." has landed, arrives at the front half as the lever is pulled, then eases in on the caliper
    { at: c.brPull - sec(0.5), move: 3.0, pts: bikeShot(FRONT_HALF), az: 28, el: 10, fill: 0.95 },
    { at: c.brSqueeze + sec(0.8), move: 1.9, pts: bikeShot(CALIPER_MID), az: 34, el: 10, fill: 0.95 },
    // payoff: pull back from the caliper to the whole bike (starts a beat into the payoff beat)
    { at: rel("payoff", 2.6), move: 2.6, pts: bikeShot(BIKE_POINTS), az: -6, el: 12, fill: 0.9 },
    // teaser: ONE smooth dive from the payoff's whole bike to the rear hub (the wheel coasts, the question is asked); it eases to rest just as the brand closer arrives
    { at: B("teaser").startFrame + sec(5.3), move: 5.2, pts: bikeShot(HUB_END), az: -24, el: 9, fill: 0.95, top: 0.12, bottom: 0.48, panLead: true },
  ];

  // ---- Camera comfort: every move is eased in and out and never faster than the bible look.camera limits --------------------------------
  const CAM = {
    maxDeg: bible.look.camera?.max_deg_per_s ?? 20,
    maxZoom: bible.look.camera?.max_zoom_per_s ?? 0.6,
    maxPan: bible.look.camera?.max_pan_per_s ?? 0.5,
    minMove: bible.look.camera?.min_move_s ?? 0.9,
    hold: bible.look.camera?.hold_s ?? 0.6,
    ramp: bible.look.camera?.drift_ramp_s ?? 0.8,
  };
  /** Sine in-out: zero speed at both ends, peak speed = PEAK x the average speed (so a limit on the peak is a limit on the move length). */
  const camEase = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
  const PEAK = Math.PI / 2;
  /** Seconds a drift lasts (including its ramps) after the hold. */
  const DRIFT_S = 4;

  const orbitOf = (sh: Shot, f: number, width: number, height: number) => {
    const rect: PixelRect = stageRect(bible.safe_zones, width, height);
    if (sh.top !== undefined) rect.y0 = sh.top * height;
    if (sh.bottom !== undefined) rect.y1 = sh.bottom * height;
    // drift: still for `hold` seconds after arriving, then the speed ramps up smoothly, runs for DRIFT_S and ramps down (the offset is the integral
    // of that trapezoid): a slow breath of motion after the hold, not a rotation that runs for the whole beat
    const u = (f - sh.at) / FPS - (sh.hold ?? CAM.hold);
    const r = CAM.ramp;
    const T = DRIFT_S;
    const drift =
      sh.drift && u > 0
        ? sh.drift * (u < r ? (u * u) / (2 * r) : u < T - r ? u - r / 2 : u < T ? T - 1.5 * r + (u - (T - r)) - ((u - (T - r)) ** 2) / (2 * r) : T - r)
        : 0;
    return fitOrbit({ points: sh.pts(f), azimuth: sh.az + drift, elevation: sh.el, fov: FOV, rect, width, height, fill: sh.fill ?? 0.95 });
  };

  /** What a move from the previous shot to shot `k` needs, judged at the arrival frame: angular, zoom and pan distance, and the shortest time that keeps every peak speed within the limits. */
  const moveNeeds = (k: number, width: number, height: number) => {
    const sh = shots[k];
    const a = orbitOf(shots[k - 1], sh.at, width, height);
    const b = orbitOf(sh, sh.at, width, height);
    const deg = Math.hypot(b.azimuth - a.azimuth, b.elevation - a.elevation);
    const zoom = Math.abs(Math.log(b.distance / a.distance));
    const pan = Math.hypot(b.target[0] - a.target[0], b.target[1] - a.target[1], b.target[2] - a.target[2]) / Math.min(a.distance, b.distance);
    const needS = PEAK * Math.max(deg / CAM.maxDeg, zoom / CAM.maxZoom, pan / CAM.maxPan);
    return { deg, zoom, pan, needS };
  };
  const planCache = new Map<string, number[]>();
  /** Frames each shot's move takes (index 0 unused): the authored time, stretched to the minimum move length and to the speed limits. */
  const movePlan = (width: number, height: number): number[] => {
    const key = `${width}x${height}`;
    let p = planCache.get(key);
    if (!p) {
      p = shots.map((sh, k) => (k === 0 ? 0 : sec(Math.max(sh.move, CAM.minMove, moveNeeds(k, width, height).needS))));
      planCache.set(key, p);
    }
    return p;
  };

  const cameraOrbit = (f: number, width: number, height: number) => {
    const plan = movePlan(width, height);
    let k = 0;
    for (let i = 1; i < shots.length; i++) if (f >= shots[i].at - plan[i]) k = i;
    const cur = shots[k];
    let orbit = orbitOf(cur, f, width, height);
    if (k > 0) {
      const t = prog(f, cur.at - plan[k], cur.at);
      if (t < 1) {
        const a = orbitOf(shots[k - 1], f, width, height);
        const e = camEase(t);
        const lin = lerpOrbit(a, orbit, e);
        // dolly: the distance is interpolated geometrically (a linear distance would start a far pull-back with a huge on-screen zoom speed); the
        // look-at point travels in proportion to the on-screen zoom (1/distance); azimuth and elevation stay eased-linear
        const d = a.distance * Math.pow(orbit.distance / a.distance, e);
        let w = Math.abs(1 / orbit.distance - 1 / a.distance) < 1e-9 ? e : (1 / d - 1 / a.distance) / (1 / orbit.distance - 1 / a.distance);
        // panLead (a deep dive to a point): the look-at point travels in proportion to the DISTANCE covered, so the destination only ever moves towards the screen centre
        // (with the 1/distance weighting the pan comes last and the destination swings far out of frame first)
        if (cur.panLead && Math.abs(orbit.distance - a.distance) > 1e-9) w = (a.distance - d) / (a.distance - orbit.distance);
        if (cur.panAhead) w = w + cur.panAhead * w * (1 - w);
        orbit = { ...lin, distance: d, target: [0, 1, 2].map((i) => a.target[i] + (orbit.target[i] - a.target[i]) * w) as [number, number, number] };
      }
    }
    return orbit;
  };
  const camera = (f: number, width: number, height: number): CameraPose => orbitPose(cameraOrbit(f, width, height));

  /** For the review report (scripts/choreo-report.ts): every shot with its move, what the move needed, and the hold before it. */
  const cameraPlan = (width: number, height: number): CameraMove[] => {
    const plan = movePlan(width, height);
    return shots.map((sh, k) => {
      const n = k === 0 ? { deg: 0, zoom: 0, pan: 0, needS: 0 } : moveNeeds(k, width, height);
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

  const calloutAnchor: Choreo["calloutAnchor"] = (key, f, width, height) => {
    const pose = camera(f, width, height);
    if (key === "ruler_end") {
      const r = frame(f).ruler;
      const x = r ? (r.x0 + r.x1) / 2 : 0;
      return { screen: projectToScreen([x, 0.2, RULER_Z], pose, width, height), radius: 26 };
    }
    const a = PART_ANCHORS[key as keyof typeof PART_ANCHORS];
    if (!a) return { screen: [width / 2, height * 0.45], radius: 22 };
    const at = toWorld(a.at, f);
    return { screen: projectToScreen(at, pose, width, height), radius: Math.max(14, projectedRadius(at, a.radius, pose, width, height)) };
  };

  return {
    focus,
    placeholders,
    hwFocus,
    ticks,
    noNearFadeFrom: tzGhost - sec(0.5),
    highlights,
    cards,
    callouts,
    frame,
    camera,
    cameraOrbit,
    cameraPlan,
    calloutAnchor,
    toWorld,
    rampToWorld,
    hingeX,
    dots: { from: c.gcTwo, to: c.gcTwenty + sec(0.6), end: end("gears-count") - sec(0.1) },
    counter: { start: c.ratioEvery, end: c.ratioMeters + sec(0.3), turnsAt: (f) => (pedalAt(f) - pedalAt(c.ratioEvery - sec(0.1))) * (50 / 11) },
    rulerLabel: { start: c.ratioMeters - sec(0.1), end: rulerEndFrame },
  };
};
