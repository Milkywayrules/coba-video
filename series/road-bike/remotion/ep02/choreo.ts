// Episode 2 ("The click") choreography: everything the scene needs, as pure functions of the frame, built from the narration timing.
//
// Same ideas as ep01/choreo.ts (read its header): every beat starts when its narration starts and the actions inside a beat hang on the spoken
// words (`cue`). Vocabulary: docs/GLOSSARY.md. Ghost is a tool (A -> B -> C): the whole bike, the hub shell, the freehub body each go Ghost only
// while they would hide what the beat is about; the part the narrator names is solid and carries the orange Highlight rim.
//
// The hub: three numbers drive the whole rear hub (all in TURNS, forward = positive):
//   w  the wheel (the hub shell + the ratchet RING turn with it)
//   b  the freehub BODY (turns with the cassette, the cranks and the chain; carries the pawls)
//   psi = w - b >= 0 the ring's lead over the body (angles: psi * 2 pi).
//   Driving:   b = w, psi = 0: the pawls sit locked against the STEEP face of a tooth and drag the ring along.
//   Coasting:  b stops, w goes on: psi grows, the gentle slope of each tooth pushes a pawl down, the spring snaps it up behind the tooth (= one click).
//   Backpedal: w stands still, b runs backwards: psi grows the same way (the same relative motion).
// The pawl pose is `coastPawlPose(psi)` (bike/freehubDims.ts): a pure function of psi, the same for all three (they are IN PHASE: one tooth = one click).
import {
  cueFrame,
  fitOrbit,
  lerpOrbit,
  orbitPose,
  pacedOffsetS,
  projectToScreen,
  projectedRadius,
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
} from "../../../../shared";
import { BIKE_POINTS, CASSETTE_POINTS, DIMS, DRIVETRAIN_POINTS, FREEHUB_POINTS, PART_IDS, PART_TAGS, REAR_HUB_POINTS, REAR_WHEEL_POINTS, drivetrainAngles, type BikeMotion, type DriveSpec, type PartId } from "../bike";
import { PART_ANCHORS } from "../bike";
import { HUB_PITCH, HUB_TEETH, PAWL, PAWL_ALPHA_UP, coastPawlPose, pawlHingeAngle, pawlTipPolar } from "../bike/freehubDims";
import type { FreehubSpec } from "../bike/Freehub";
import { HW_R_GIANT, HW_R_REAR, highWheelerPoints } from "../bike/HighWheeler";
import { GUIDE_POS, RD as RDG, TENSION_POS } from "../bike/driveline";
import type { BuildOptions, CalloutSpec, CameraMove, CardSpec } from "../ep01/choreo";
import { clamp01, ease, lerp, prog, smooth, track, type Key } from "../ep01/tracks";

/**
 * A card of Ep02: a spec tag (`countUp` makes the numbers count up when the card lands, the final text stays exactly the episode text) or the `recap` checklist
 * (`items` = the card text split on "|", `landFrames` = the frame each item lands, on the spoken word that names it; `text` is the whole card text).
 */
export type Ep02CardSpec = Omit<CardSpec, "variant"> & { variant: CardSpec["variant"] | "recap"; countUp?: boolean | number[]; items?: string[]; landFrames?: number[] };
/** Ep01's build options with the card types widened (Ep02 has a recap card). */
export type Ep02BuildOptions = Omit<BuildOptions, "cards"> & { cards: Record<string, { type: "title" | "stat" | "alert" | "recap"; text: string }[]> };

export const FPS = 30;
/** Volume (Remotion `volume` of sfx/freehub_crisp_<n>.wav) of the hook's clicks: `cold` in the cold open (about -18 LUFS short-term in the cold open before the voice, soft-limited crisp tick; the voice sits at -14), `voice` under the narration
 *  (the low level of the coast beat's ticks, `tickVolume` in Ep02.tsx). */
export const HOOK_CLICK_VOL = { cold: 1.15, voice: 0.155 };
const sec = (s: number) => Math.round(s * FPS);

/** The bike stands centred on the road slab (see Ep01 BIKE_X): the rear tyre contact point. */
export const BIKE_X = -0.88;
export const FOV = 24;
const TIRE_R_U = DIMS.TIRE_R * DIMS.MM;
const REAR_X = DIMS.REAR_AXLE[0] * DIMS.MM;
const REAR_Y = DIMS.REAR_AXLE[1] * DIMS.MM;
const MMU = DIMS.MM;

// --- part sets ---------------------------------------------------------------------------------------------------------
const ids = (...keys: string[]): PartId[] => PART_IDS.filter((id) => keys.includes(id) || (PART_TAGS[id] as readonly string[]).some((t) => keys.includes(t)));
const uniq = <T,>(a: T[]): T[] => [...new Set(a)];
const minus = <T,>(a: T[], b: T[]): T[] => a.filter((x) => !b.includes(x));
const ALL = [...PART_IDS];
/** The freehub parts of Bike's `freehub` prop (hub_shell_rear, ratchet_ring, freehub_body, pawls, pawl_springs, cog_fixed). */
const FH_EXTRA: PartId[] = ["hub_shell_rear", "ratchet_ring", "freehub_body", "pawls", "pawl_springs", "cog_fixed"];
/** The freehub itself (recap): shell, ring, body, pawls, springs (no fixed-gear cog). */
const FH_HUB: PartId[] = ["hub_shell_rear", "ratchet_ring", "freehub_body", "pawls", "pawl_springs"];
/** The whole reference bike with its own hub (hub_rear): the hook, the payoff, the teaser. */
const WHOLE = minus(ALL, FH_EXTRA);
const HUB_REAR = ids("hub_rear");
/** Ghost context kept while the freehub parts first come on. */
const RECAP_CTX: PartId[] = minus(WHOLE, HUB_REAR); // the Ghost bike around the hub: it stays while the camera dives in, then steps out (tried: only tyre/rim/spokes: spokes came up as big pale slabs near the lens)
const COGS = ids("cassette");
/** freewheel: the three big cogs next to the ratchet are Ghost (a cut-away): the teal ring inside the cluster shows through; the rest of the cluster is solid silver. */
const COGS_BIG: PartId[] = ["cog_30", "cog_27", "cog_24"];
const COGS_SMALL = COGS.filter((id) => !COGS_BIG.includes(id));
const CRANKSET = ids("chainring_big", "crank_right", "crank_left", "pedal_right", "pedal_left");
const CHAIN = ids("chain");
const RD = ids("derailleur_rear");
const FRAME = ids("frame");
const TIRE_RIM_REAR = ids("tire_rear", "rim_rear");
const REAR_WHEEL = ids("wheel_rear");
/** The teaser's Ghost context: the whole bike without the derailleur and the cassette and the rear wheel (stacked Ghost cogs and a Ghost rim are pale slabs near the lens). */
const TZ_CTX: PartId[] = minus<PartId>(minus<PartId>(minus<PartId>(WHOLE, RD), COGS), [...REAR_WHEEL, ...TIRE_RIM_REAR]);
/** The fixed-gear bike of `problem-chain`: one chainring, one cog bolted to the hub (cog_fixed), no derailleurs, no cassette, no freehub. */
const FIXED_BIKE = minus(WHOLE, [...HUB_REAR, ...COGS, ...RD, ...ids("cable_shift", "derailleur_front", "chainring_small")]);

const S_WHOLE: DriveSpec = { ring: 50, cog: 11, rd: true }; // the whole bike (hook, payoff, teaser): chain through the rear derailleur
const S_FIXED: DriveSpec = { ring: 50, cog: 11, rd: false }; // problem-chain: a plain taut chain (the fixed-gear bike has no derailleur)

export interface WaveState {
  amp: number;
  k: number;
  phase: number;
  opacity: number;
}
export interface Fx {
  /** buzz: tooth counter 0 (hidden) .. 24, frames since its last increment, and its visibility. */
  counter: number;
  counterAge: number;
  counterAlpha: number;
  /** buzz: the cartoon blur ring (opacity, spin angle of its streaks). */
  blur: number;
  blurSpin: number;
  /** Wave ring around our ring (buzz + loud) and around the denser ring (loud). */
  waveA: WaveState;
  waveB: WaveState;
  /** loud: the denser ring (scale 0..1, rotation) and the grease drop on ours. */
  dense: { scale: number; angle: number };
  grease: { size: number; slide: number };
  /** engagement: the arcs (one per pawl, in phase): start / current tip angles, visibility, contact flash. */
  arcs: { from: number; to: number }[];
  arcAlpha: number;
  arcHit: number;
  /** freewheel: the plain hub's male thread (a static helix the cogs screw onto), 0 = absent .. 1. */
  thread: number;
}

export interface FrameState {
  pedalTurns: number;
  rollAngle: number;
  cogAngle: number;
  wheelBlur: number;
  drive: DriveSpec;
  motion: BikeMotion;
  /** Freehub internals (Bike `freehub` prop): pawl pose, tooth glow, spring flash, body slide. */
  freehub: FreehubSpec;
  /** Rear tyre contact point of the bike (world x): the bike steps aside while the high-wheeler stands on the road (problem-fixed). */
  bikeX: number;
  /** 0..1: the road slab sinks out of the hub close-ups (a low side view would show a big grey wedge); 0 = in place. */
  roadDrop: number;
  /** Treadmill: how far the road has moved under the bike / high-wheeler (world units). */
  scroll: number;
  /** Phase-2 overlays (counter, wave rings, blur ring, dense ring, grease, arc). */
  fx: Fx;
  /** problem-fixed: the penny-farthing (absent = not on screen). */
  hw?: { R: number; roll: number; rearRoll: number; frontBlur: number; rearBlur: number; x: number; z: number };
}

export interface Ep02Choreo {
  focus: FocusKeyframe[];
  hwFocus: FocusKeyframe[];
  /** Frames of the freehub tick SFX (one per tooth that passes a pawl while coasting / backpedaling / in the counted buzz turn). */
  ticks: number[];
  /**
   * The hook's real clicks (one per 15 degrees of rear-wheel turn relative to the freehub body, found from the wheel angle curve): the frame, the volume of
   * the click sound (`HOOK_CLICK_VOL`: loud in the cold open, low under the voice, faded out after the title card lands) and the visual weight of its pulse ring.
   */
  hookClicks: { frame: number; vol: number; ring: number }[];
  /** Windows (frames) of the soft synthesized buzz (sfx/buzz_crisp_loop.wav): the fast part of `buzz` and the `loud` comparison. */
  buzzSfx: { from: number; to: number }[];
  /** Spacing (mm) of the denser ring from ours in `loud`. */
  denseDx: number;
  /** Key frames of the phase-2 actions (for review scripts / storyboard): cues, the counted turn, the engagement sweep, the freewheel steps. */
  marks: Record<string, number>;
  /** From this frame to `noNearFadeTo` the Ghost near-camera fade is off (the hub close-ups are mostly Ghost x-ray). */
  noNearFadeFrom: number;
  noNearFadeTo: number;
  highlights: HighlightSpan[];
  cards: Ep02CardSpec[];
  callouts: CalloutSpec[];
  frame: (f: number) => FrameState;
  camera: (f: number, width: number, height: number) => CameraPose;
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  cameraPlan: (width: number, height: number) => CameraMove[];
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  /** recap: where the freehub assembly is lifted to (it flies out of the bike towards the camera and stays in front of it); undefined = in the hub. Needs the camera, hence the frame size. */
  recapLift: (f: number, width: number, height: number) => FreehubSpec["lift"] | undefined;
  /** Bike frame -> world. */
  toWorld: (p: Vec3, f?: number) => Vec3;
}

const polar = (a: number, r: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

export const buildChoreo = ({ timing, bible, cards: cardData, callouts: calloutData, endHoldS = 0 }: Ep02BuildOptions): Ep02Choreo => {
  const total = timing.totalFrames;
  const B = (id: string) => timing.byId[id];
  /** Frame `s` seconds into the RAW narration of the beat, moved to the same spot in the paced beat (see ep01/choreo.ts). */
  const rel = (id: string, s: number) => B(id).startFrame + sec(pacedOffsetS(B(id), s));
  const cue = (id: string, re: RegExp, frac: number, nth = 0) => cueFrame(B(id), re, frac, FPS, nth);
  const end = (id: string) => B(id).endFrame;
  const speechEnd = (id: string) => B(id).speechEndFrame;

  // ---- cues (the words of the real narration as the ASR wrote them) ---------------------------------------------------------
  const c = {
    hookGoes: cue("hook", /^goes$/i, 0.5),
    titleBuild: cue("hook-title", /^build$/i, 0.15),
    fxPenny: cue("problem-fixed", /^penny$/i, 0.06),
    fxPedals: cue("problem-fixed", /^pedals$/i, 0.2),
    fxFixed: cue("problem-fixed", /^fixed$/i, 0.27),
    fxTurns: cue("problem-fixed", /^turns$/i, 0.45),
    fxDownhill: cue("problem-fixed", /^downhill$/i, 0.65),
    chFixedGear: cue("problem-chain", /^fixed$/i, 0.18),
    chCog: cue("problem-chain", /^cog$/i, 0.38),
    chHub: cue("problem-chain", /^hub$/i, 0.5),
    chNo: cue("problem-chain", /^no$/i, 0.72),
    chCoast: cue("problem-chain", /^coast$/i, 0.82),
    chOne: cue("problem-chain", /^one$/i, 0.9),
    raInside: cue("ratchet", /^inside$/i, 0.55),
    raRing: cue("ratchet", /^ring$/i, 0.72),
    raTeeth: cue("ratchet", /^teeth$/i, 0.85),
    paPart: cue("pawls", /^part$/i, 0.17),
    paCassette: cue("pawls", /^cassette$/i, 0.22),
    paHooks: cue("pawls", /^hooks$/i, 0.48),
    paPawls: cue("pawls", /^pawls$/i, 0.56),
    paEach: cue("pawls", /^each$/i, 0.67),
    paSpring: cue("pawls", /^spring$/i, 0.82),
    drPaws: cue("drive", /^(paws|pawls)$/i, 0.18),
    drDig: cue("drive", /^dig$/i, 0.24),
    drWheel: cue("drive", /^wheel$/i, 0.58),
    drDragged: cue("drive", /^dragged$/i, 0.7),
    coStop: cue("coast", /^stop$/i, 0.03),
    coWheel: cue("coast", /^wheel$/i, 0.2),
    coTeeth: cue("coast", /^teeth$/i, 0.35),
    coPawls: cue("coast", /^pawls$/i, 0.48),
    coSpring: cue("coast", /^spring$/i, 0.7),
    coClick: cue("coast", /^click$/i, 0.92),
    bpBack: cue("backpedal", /^backwards$/i, 0.05),
    bpSame: cue("backpedal", /^same$/i, 0.22),
    bpPawls: cue("backpedal", /^pawls$/i, 0.4),
    bpTeeth: cue("backpedal", /^teeth$/i, 0.6),
    bpNothing: cue("backpedal", /^nothing$/i, 0.7),
    buTeeth: cue("buzz", /^teeth$/i, 0.14),
    buClicks: cue("buzz", /^clicks$/i, 0.28),
    buTurn: cue("buzz", /^turn$/i, 0.38),
    buThirty: cue("buzz", /^(30|thirty)$/i, 0.47),
    buHour: cue("buzz", /^hour$/i, 0.57),
    buNearly: cue("buzz", /^nearly$/i, 0.66),
    buBuzz: cue("buzz", /^buzz$/i, 0.9),
    loSo: cue("loud", /^so$/i, 0.0),
    loMore: cue("loud", /^more$/i, 0.19),
    loBlur: cue("loud", /^blur$/i, 0.34),
    loLess: cue("loud", /^less$/i, 0.0),
    loGrease: cue("loud", /^grease$/i, 0.5),
    loLouder: cue("loud", /^louder$/i, 0.0),
    loCrisp: cue("loud", /^crisp$/i, 0.0),
    loMany: cue("loud", /^many$/i, 0.68),
    enAgain: cue("engagement", /^again$/i, 0.08),
    enCassette: cue("engagement", /^cassette$/i, 0.28),
    enTurns: cue("engagement", /^turns$/i, 0.0),
    enFifteen: cue("engagement", /^(15|fifteen)$/i, 0.42),
    enPawls: cue("engagement", /^pawls$/i, 0.62),
    enCatch: cue("engagement", /^catch$/i, 0.66),
    enMore: cue("engagement", /^more$/i, 0.78),
    fwOlder: cue("freewheel", /^older$/i, 0.0),
    fwRatchet: cue("freewheel", /^ratchet$/i, 0.09),
    fwScrewed: cue("freewheel", /^screwed$/i, 0.0),
    fwFree: cue("freewheel", /^free$/i, 0.38, 0),
    fwSince: cue("freewheel", /^since$/i, 0.5),
    fwMoved: cue("freewheel", /^moved$/i, 0.62),
    fwCassette: cue("freewheel", /^cassette$/i, 0.76),
    fwSlides: cue("freewheel", /^slides$/i, 0.8),
    fwFreehub: cue("freewheel", /^free$/i, 0.9, 1),
    poCongrats: cue("payoff", /^congratulations$/i, 0.15),
    // recap: one item lands per phrase it names (card checklist + the part that turns solid)
    reRing: cue("recap", /^ring$/i, 0.0),
    reCatch: cue("recap", /^catch$/i, 0.0),
    reSlide: cue("recap", /^slide$/i, 0.0),
    reTrick: cue("recap", /^trick$/i, 0.0),
    tzNext: cue("teaser", /^next$/i, 0.07),
    tzDerailleur: cue("teaser", /^derailleur$/i, 0.48),
  };

  // ---- the rear hub: wheel / body turns, pawl poses, ticks -------------------------------------------------------------------
  const N = total + 2;
  const w = new Float64Array(N); // wheel turns (forward = positive)
  const b = new Float64Array(N); // freehub body / cassette / cranks (in chain turns)
  /** rps speeds (turns per second). Kept at <= 0.6 relative turn/s wherever the teeth must read (spin aliasing, docs/LESSONS.md). */
  const V0 = 0.5 * (50 / 11); // the OLD hook: cranks at 0.5 turn/s through the 50x11 gear (kept only for the crank phase the later beats start from, see HOOK_B0)
  const V_FIXED = 0.55; // fixed-gear wheel: the 16-tooth cog stays below 0.35 tooth/frame
  const V_DRIVE = 0.22;
  const V_BACK = 0.2;
  const TAU_COAST = 4.6;
  /** The crank / cassette phase (turns) the approved draft had at the end of the hook (cranks turned until "Stop", then slowed to a halt in 0.5 s): the hook now has the cranks still
   *  from the first frame (the cold open is a coast), but the later beats keep starting from the same pedal position. */
  const HOOK_B0 = (() => {
    const stop = sec(0.15);
    let v = 0;
    for (let f = 1; f <= stop + sec(0.5); f++) v += (f < stop ? V0 : V0 * (1 - smooth(prog(f, stop, stop + sec(0.5))))) / FPS;
    return v;
  })();
  const chainLock = B("problem-chain").startFrame - sec(0.55); // the fixed-gear bike appears (hidden before): body and wheel are locked from here
  const chainEnd = end("problem-chain");
  const driveStart = rel("drive", 0.15);
  const coastStop = c.coStop;
  const bpStart = c.bpBack + sec(0.1);
  const bpEnd = speechEnd("backpedal");
  const buzzStart = B("buzz").startFrame;
  /** buzz: the wheel turns ONCE (24 clicks, counted) between F0 and F1 (a steady 0.4 turn/s so every tooth reads), then speeds up to the buzz. */
  const buzzF1 = c.buTurn + sec(0.45);
  const buzzF0 = buzzF1 - sec(2.8);
  const loStart = B("loud").startFrame;
  const V_FAST = 4; // turn/s: "~4 TURNS/S" (the ring is hidden behind the cartoon blur ring long before)
  const V_LOUD = 0.25; // loud: both rings turn slowly (the 48-tooth ring then moves 0.4 pitch per frame)
  const engStart = B("engagement").startFrame;
  /** Engagement: the body turns forward by this much (turns) while the wheel stands, until a pawl hits the steep face: exactly one pitch (360/24 = 15 deg), the most slack
   *  (the worst case: the pawl tip starts on a tooth crest and runs down the whole ramp to the next steep face). */
  const ENG_PSI = 1 / HUB_TEETH;
  // the sweep starts when the camera has arrived (it holds still from then on) and ends at the spoken "catch"
  const engT0 = c.enTurns + sec(0.1);
  const engT1 = Math.max(engT0 + sec(2.0), c.enCatch + sec(0.15));
  const payoffStart = B("payoff").startFrame;
  const recapStart = B("recap").startFrame;
  const teaserStart = B("teaser").startFrame;
  /** recap: the ring and the freehub body turn locked (driving) until the body stops at "slide": then the ring coasts on and its teeth pass the pawls. */
  const V_RECAP = 0.22;
  const recapStop = c.reSlide;
  // recap: the freehub assembly lifts out of the bike and flies towards the camera (it then stays in front of the lens, `recapLift`), where it is exploded in place:
  // the ring out of the shell, the body further out (mm along the axle); at "catch" the body slides back into the ring (pawls in the teeth); then the assembly steps back
  // from the lens (so all of it fits), both go home into the shell before "trick", and the whole freehub flies back into the bike. All of it is a function of the frame.
  const EX_RING = 20;
  const EX_BODY = 56;
  const flyT0 = recapStart - sec(0.45);
  const flyT1 = c.reRing - sec(0.25);
  const backT0 = c.reTrick + sec(0.45);
  const backT1 = c.tzDerailleur - sec(0.95);
  const retT0 = c.reCatch + sec(1.1);
  const retT1 = retT0 + sec(1.4);
  const exOut = (f: number) => ease("inout", prog(f, flyT1 - sec(0.7), c.reRing + sec(0.1)));
  const bodyIn = (f: number) => ease("inout", prog(f, c.reCatch - sec(0.2), c.reCatch + sec(0.9)));
  const exHome = (f: number) => ease("inout", prog(f, c.reTrick - sec(1.05), c.reTrick + sec(0.15)));
  const recapRingZ = (f: number) => EX_RING * exOut(f) * (1 - exHome(f));
  const recapBodyZ = (f: number) => (EX_BODY + (EX_RING - EX_BODY) * bodyIn(f)) * exOut(f) * (1 - exHome(f));
  /** the moment the pawls are seated in the teeth (item 2, "catch"): the load glow and the lock flash */
  const recapSeated = c.reCatch + sec(0.75);
  const fwStart = B("freewheel").startFrame;
  /** freewheel: screwing the cluster onto the hub: the cluster and the hub turn together (locked) for this long. */
  const screwT0 = c.fwScrewed;
  const screwT1 = c.fwScrewed + sec(2.2);
  const SCREW_TURNS = 0.75;
  /** The last stretch of the screw-on: the cluster advances this far (mm) while it turns SCREW_TURNS: the helix pitch is SCREW_DZ / SCREW_TURNS. */
  const SCREW_DZ = 24;
  /** Steps of the engagement landing: the stopped ring is nudged (a fraction of a pitch) so that the pawl has exactly ENG_PSI of slack. */
  const landT0 = engStart - sec(1.5);
  const landT1 = engStart - sec(0.2);
  // normalising sum of the slow buzz turn (exactly one turn in (F0, F1])
  const buzzRamp = (f: number) => smooth(prog(f, buzzF0, buzzF0 + sec(0.6)));
  let buzzSum = 0;
  for (let f = buzzF0 + 1; f <= buzzF1; f++) buzzSum += buzzRamp(f) / FPS;
  const V_SLOW = 1 / buzzSum;

  // ---- the hook: one click per 15 degrees of wheel turn ---------------------------------------------------------------------------
  // The hook starts with a COLD OPEN (episode.yaml `pause_before_ms`): the wheel coasts, the cranks are still, and the only sound is the real freehub click.
  // The sound follows the picture's physics: the wheel angle relative to the freehub body is psi (teeth = psi * 24); a click is the instant psi crosses a whole tooth
  // (a pitch is 360 / 24 = 15 degrees). So the wheel angle curve is BUILT from the click times: psi(t) passes through (t_k, k) for every click k (a monotone cubic through
  // those points: always turning forward, smooth speed). The click times: the spoken "tick"s each get one real click in the gap right AFTER the word (the manifest word
  // end + 0.10 s, + 0.20 s for the last word of the beat: its closing "k" is still sounding); before them the clicks are a decaying coast (the interval between
  // clicks grows like exp(t / tau): about 7 clicks a second at the start, about 1.8 a second at the first spoken tick, so the wheel slows down naturally), and none of
  // them may fall inside a spoken tick (it is moved to just before the word); after them the wheel keeps coasting until it is out of sight.
  const hookWords = B("hook").words;
  const isTick = (wd: { word: string }) => /^tick$/i.test(wd.word.replace(/[^\p{L}]/gu, ""));
  const tickWords = hookWords.filter(isTick);
  /** Where a spoken tick is actually sounding: the ASR START of a word after a pause is early (it takes in the silence), the END is right; a tick is about 0.2 s long. */
  const spokenSpan = (wd: { end: number }): [number, number] => [wd.end - 0.28, wd.end + 0.04];
  const hookClickTimes = ((): number[] => {
    const lastWord = hookWords[hookWords.length - 1];
    const anchors = tickWords.map((wd) => wd.end + (wd === lastWord ? 0.2 : 0.1));
    const forbid = tickWords.map(spokenSpan);
    const D0 = 0.135; // s between clicks at the very start (7.4 a second)
    const dRef = anchors.length > 1 ? anchors[1] - anchors[0] : 0.56;
    const first = anchors[0] ?? B("hook").startS + 3.0;
    const tRef = anchors.length > 1 ? (anchors[0] + anchors[1]) / 2 : first + dRef / 2;
    const tau = tRef / Math.log(dRef / D0);
    const dAt = (t: number) => D0 * Math.exp(t / tau);
    const back: number[] = [];
    let t = first;
    for (let g = 0; g < 80; g++) {
      let tp = t - dAt(t - dAt(t) / 2);
      for (const [a, z] of forbid) if (tp > a && tp < z) tp = a - 0.02;
      if (tp < -0.3) break;
      back.unshift(tp);
      t = tp;
    }
    const fwd: number[] = [];
    t = anchors.length ? anchors[anchors.length - 1] : first;
    const tEnd = B("problem-fixed").startFrame / FPS + 1;
    for (let g = 0; g < 80 && t < tEnd; g++) {
      t += dAt(t + dAt(t) / 2);
      fwd.push(t);
    }
    return [...back, ...(anchors.length ? anchors : [first]), ...fwd];
  })();
  /** psi in TEETH as a function of time (monotone cubic Hermite, Fritsch-Carlson, through (click time, tooth count)); clicks before t = 0 are the run-up of the curve. */
  const hookPsiTeeth = ((): ((tS: number) => number) => {
    const ts = hookClickTimes;
    const nNeg = ts.filter((x) => x < 0).length;
    const ys = ts.map((_, i) => i - nNeg + 1); // the first click at t >= 0 is tooth 1
    const n = ts.length;
    const m = ts.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - ts[i]));
    const d = ts.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : (m[i - 1] + m[i]) / 2));
    for (let i = 0; i < n - 1; i++) {
      const a = d[i] / m[i];
      const bb = d[i + 1] / m[i];
      const r = a * a + bb * bb;
      if (r > 9) {
        const k = 3 / Math.sqrt(r);
        d[i] = k * a * m[i];
        d[i + 1] = k * bb * m[i];
      }
    }
    return (tS: number): number => {
      if (tS <= ts[0]) return ys[0] + m[0] * (tS - ts[0]);
      if (tS >= ts[n - 1]) return ys[n - 1]; // the wheel has stopped (long after the bike left the screen)
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ts[mid] <= tS) lo = mid;
        else hi = mid;
      }
      const h = ts[hi] - ts[lo];
      const u = (tS - ts[lo]) / h;
      const u2 = u * u;
      const u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * ys[lo] + (u3 - 2 * u2 + u) * h * d[lo] + (-2 * u3 + 3 * u2) * ys[hi] + (u3 - u2) * h * d[hi];
    };
  })();
  const hookTeeth = (f: number): number => hookPsiTeeth(f / FPS);
  /** Wheel speed (turns/s) in the hook: the derivative of the click curve (the wheel turns forward only). */
  const hookWheelV = (f: number): number => ((hookTeeth(f) - hookTeeth(f - 1)) * FPS) / HUB_TEETH;

  // ONE per-frame integration: each frame says what the wheel and the body do.
  // explicit piecewise speeds are easier to read than a flag soup:
  const wheelV = (f: number): number => {
    if (f < chainLock) return hookWheelV(f); // hook / title / penny-farthing: the wheel coasts on, click for click as the sound has it (hidden from problem-fixed)
    if (f < B("ratchet").startFrame) return V_FIXED * smooth(prog(f, chainLock + sec(0.5), chainLock + sec(1.6))) * (1 - smooth(prog(f, chainEnd - sec(3.0), chainEnd - sec(0.4))));
    if (f < driveStart) return 0;
    if (f < coastStop) return V_DRIVE * smooth(prog(f, driveStart, driveStart + sec(1.1))); // drive: the pawls drag the ring along
    if (f < bpStart - sec(1.4)) {
      // coast: the wheel goes on and slowly dies away, then stops for the backpedal (it must stand still there)
      const v0 = V_DRIVE;
      return v0 * Math.exp(-(f - coastStop) / (TAU_COAST * FPS)) * (1 - smooth(prog(f, B("backpedal").startFrame - sec(0.9), B("backpedal").startFrame - sec(0.1))));
    }
    if (f < buzzF0) return 0;
    if (f <= buzzF1) return V_SLOW * buzzRamp(f); // the counted turn: one turn, 24 teeth, steady and slow (<= 0.6 turn/s: the teeth must read)
    // after the turn the ring speeds up to the buzz: the toothed ring is crossfaded into the cartoon blur ring while it is still slow (no strobing)
    if (f < loStart) return V_SLOW + (V_FAST - V_SLOW) * smooth(prog(f, buzzF1 + sec(0.6), buzzF1 + sec(2.4)));
    if (f < landT0) return V_LOUD + (V_FAST - V_LOUD) * (1 - smooth(prog(f, loStart, loStart + sec(2.2)))); // loud: it slows down to the comparison speed
    if (f < engT0) return V_LOUD * (1 - smooth(prog(f, landT0, landT1))); // stops for the engagement
    if (f < engT1) return 0; // engagement: the wheel stands still while the body turns
    if (f < screwT0) return 0.22 * smooth(prog(f, engT1, engT1 + sec(0.8))) * (1 - smooth(prog(f, fwStart - sec(0.6), fwStart + sec(0.8))));
    if (f < screwT1) return (SCREW_TURNS * Math.PI * 0.5 * Math.sin(Math.PI * prog(f, screwT0, screwT1))) / ((screwT1 - screwT0) / FPS); // freewheel: the cluster screws onto the hub (cluster and hub turn together)
    if (f < payoffStart) return 0;
    if (f < recapStart) return 1.6 * smooth(prog(f, payoffStart + sec(0.3), payoffStart + sec(2.2))); // payoff: the finished bike rolls (coasting)
    if (f < teaserStart) return recapLock(f) * (f < recapStop ? 1 : Math.exp(-(f - recapStop) / (3.2 * FPS)) * (1 - smooth(prog(f, c.reTrick - sec(0.4), c.reTrick + sec(0.6))))); // recap: slows to the hub speed, locked, then the ring coasts on and stops
    return 1.6 * smooth(prog(f, teaserStart + sec(0.2), teaserStart + sec(2.0))); // teaser: the bike rolls again
  };
  /** recap: the wheel speed while the ring and the body are locked: the payoff roll slows down to the hub speed as the camera dives to the hub. */
  const recapLock = (f: number): number => V_RECAP + (1.6 - V_RECAP) * (1 - smooth(prog(f, recapStart, recapStart + sec(1.2))));
  // body speed: follows the wheel (locked) or stands still (coast) or runs backwards (backpedal) or turns forward from a stop (engagement)
  const bodyV = (f: number): number => {
    // hook: the cranks are still, the wheel coasts (cold open). Turning the cranks before "Stop" was tried on paper and rejected as untrue: pedaling at 80-90 rpm in the 50x11 gear
    // spins the freehub body at ~6.4 turn/s and the wheel can never be slower than the body (the pawls would lock), while the spoken ticks need a wheel at ~0.1 turn/s (2 clicks/s x 15 deg).
    if (f < chainLock) return 0;
    if (f < coastStop) return wheelV(f); // locked: fixed gear, ratchet (rest), drive
    if (f < coastStop + sec(0.4)) return V_DRIVE * (1 - smooth(prog(f, coastStop, coastStop + sec(0.4)))); // "now stop pedaling": the cranks stop
    if (f < bpStart) return 0;
    if (f < bpEnd) return -V_BACK * smooth(prog(f, bpStart, bpStart + sec(1.0))) * (1 - smooth(prog(f, bpEnd - sec(1.2), bpEnd - sec(0.1)))); // backpedal: the body runs backwards
    if (f < engT0) return 0;
    if (f < engT1) {
      // engagement: b moves by ENG_PSI turns (a smooth step), the wheel stands
      const u = prog(f, engT0, engT1);
      const du = 1 / Math.max(1, engT1 - engT0);
      return ENG_PSI * 6 * u * (1 - u) * du * FPS;
    }
    if (f >= recapStart && f < teaserStart) return f < recapStop ? recapLock(f) : recapLock(f) * (1 - smooth(prog(f, recapStop, recapStop + sec(0.4)))); // recap: the body turns with the ring, then stops at "slide"
    return wheelV(f); // locked again from the catch
  };
  w[0] = HOOK_B0 + hookTeeth(0) / HUB_TEETH;
  b[0] = HOOK_B0;
  for (let f = 1; f < N; f++) {
    w[f] = w[f - 1] + wheelV(f) / FPS;
    b[f] = b[f - 1] + bodyV(f) / FPS;
    // the fixed-gear bike appears locked (psi = 0): a relock while it is still hidden
    if (f === chainLock) w[f] = b[f];
  }
  // engagement landing: nudge the stopped ring by a fraction of a pitch (spread over its last slow-down) so that psi = k/24 + ENG_PSI when the body starts to
  // turn: the pawl then has exactly the slack of the story ("at most 15 degrees"), no jump anywhere.
  {
    const psiStop = w[engT0] - b[engT0];
    const fracNow = psiStop * HUB_TEETH - Math.floor(psiStop * HUB_TEETH);
    const delta = (((ENG_PSI * HUB_TEETH - fracNow) % 1) + 1) % 1 / HUB_TEETH; // turns, 0 .. one pitch
    for (let f = 0; f < N; f++) w[f] += delta * smooth(prog(f, landT0, landT1));
  }
  const at = (a: Float64Array, f: number) => a[Math.min(N - 1, Math.max(0, Math.round(f)))];

  /** psi in turns (>= 0), pawl pose of every pawl (the three in-phase pawls share it), tick frames and the tooth glow events. */
  const psiT = (f: number) => at(w, f) - at(b, f);

  // the hook's clicks: the frames where psi crosses a whole tooth (floor(psi * 24) goes up), found from the wheel angle itself
  const hookClicks: Ep02Choreo["hookClicks"] = [];
  {
    const lead = B("hook").leadS;
    const titleT = B("hook-title").startS;
    for (let f = 1; f < B("problem-fixed").startFrame; f++) {
      if (Math.floor(psiT(f) * HUB_TEETH + 1e-9) <= Math.floor(psiT(f - 1) * HUB_TEETH + 1e-9)) continue;
      const tS = f / FPS;
      // volume: loud in the cold open, down to the low level just before the voice starts (0.3 to 0.05 s before the first word, so no loud click sits on its onset), faded out over 1.2 s once the title card lands
      const level = lerp(HOOK_CLICK_VOL.cold, HOOK_CLICK_VOL.voice, smooth(prog(tS, lead - 0.3, lead - 0.05)));
      const ring = 1 - smooth(prog(tS, titleT, titleT + 1.2));
      if (ring <= 0.01) continue;
      hookClicks.push({ frame: f, vol: level * ring, ring });
    }
  }
  const rawPose = new Float64Array(N);
  const poseArr = new Float64Array(N);
  const ticks: number[] = [];
  interface Pass {
    frame: number;
    m: number; // number of whole pitches the ring is ahead of the body after the click
  }
  const passes: Pass[] = [];
  /** The teeth stop being counted / heard a little after the counted turn (the ring is then crossfaded into the blur ring). */
  const clickEnd = buzzF1 + sec(0.5);
  /** Frames where a tooth passing a pawl is drawn as a click (glow + spring snap; a tick sound only before `clickEnd`): the coast to `clickEnd`, and the recap's "slide". */
  const showsClick = (f: number): boolean => (f >= B("coast").startFrame && f < clickEnd) || (f >= recapStop - sec(0.05) && f < teaserStart);
  let lastTick = -99;
  for (let f = 0; f < N; f++) {
    const psi = psiT(f) * Math.PI * 2;
    rawPose[f] = psi <= 1e-6 || (f >= recapStart && f < recapStop) ? 1 : coastPawlPose(psi); // (recap: locked = driving, the pawls dig in)
    if (f >= landT0 && f < engT1 && psi > 1e-6) {
      // engagement worst case: the stopped pawl rests on a tooth crest (one pitch from the catch), it never drops off the steep face before the sweep
      const x = psiT(f) * HUB_TEETH;
      const u = x - (Math.ceil(x - 1e-6) - 1); // (0, 1]: position in the pitch, 1 = just before the next steep face
      rawPose[f] = coastPawlPose((Math.min(u, 0.975) / HUB_TEETH) * Math.PI * 2);
    }
    if (f === 0) {
      poseArr[f] = rawPose[f];
      continue;
    }
    // the pawl falls with the tooth (follows the raw pose down), and the spring pushes it back up in ~3 frames (the snap)
    poseArr[f] = rawPose[f] >= poseArr[f - 1] ? Math.min(rawPose[f], poseArr[f - 1] + 0.3) : rawPose[f];
    // a tooth passes when the raw pose jumps up while psi grows: that frame is the click
    const m1 = Math.floor(psiT(f) * HUB_TEETH + 1e-9);
    const m0 = Math.floor(psiT(f - 1) * HUB_TEETH + 1e-9);
    const clicking = f >= coastStop && f < clickEnd; // only while the teeth are meant to be heard: coast, backpedal and the counted buzz turn (SFX: freehub_crisp_<n>, sparse)
    if (m1 > m0 && showsClick(f)) {
      passes.push({ frame: f, m: m1 });
      if (clicking && f - lastTick >= 3) {
        ticks.push(f);
        lastTick = f;
      }
    }
  }

  // tooth glow: the tooth whose steep face just passed a pawl lights up (all three pawls at once: in phase), then fades
  const GLOW_TAU = 0.22 * FPS;
  interface GlowEv {
    frame: number;
    teeth: number[];
    strength: number;
  }
  const glowEvents: GlowEv[] = [];
  for (const p of passes) {
    if (!showsClick(p.frame)) continue;
    glowEvents.push({ frame: p.frame, teeth: [0, 1, 2].map((j) => (((HUB_TEETH / 3) * j + p.m - 1) % HUB_TEETH + HUB_TEETH) % HUB_TEETH), strength: 1 });
  }
  // ratchet beat: the teeth glow once around the ring (a wave, one tooth at a time)
  const waveT0 = c.raRing + sec(0.1);
  const waveDur = sec(1.5);
  for (let k = 0; k < HUB_TEETH; k++) glowEvents.push({ frame: waveT0 + Math.round((k / HUB_TEETH) * waveDur), teeth: [k], strength: 1 });
  glowEvents.sort((a, z) => a.frame - z.frame);
  const glowAt = (f: number): number[] => {
    const g: number[] = Array.from({ length: HUB_TEETH }, () => 0);
    // while driving, the three teeth the pawls push against glow steadily (the load): teeth 23, 7, 15 (each pawl hooks the steep face of the tooth before its valley)
    const load = smooth(prog(f, c.drDig, c.drDig + sec(0.25))) * (1 - smooth(prog(f, coastStop - sec(0.1), coastStop + sec(0.3)))) + smooth(prog(f, engT1, engT1 + sec(0.2))) * (1 - smooth(prog(f, engT1 + sec(1.6), engT1 + sec(2.2))));
    // recap, item 2: the pawls sit in the teeth, driving (the same three teeth glow until the body stops at "slide")
    const recapLoad = smooth(prog(f, recapSeated, recapSeated + sec(0.25))) * (1 - smooth(prog(f, recapStop - sec(0.1), recapStop + sec(0.3))));
    for (let j = 0; j < 3; j++) g[((HUB_TEETH / 3) * j - 1 + HUB_TEETH) % HUB_TEETH] = 0.85 * Math.max(load, recapLoad);
    for (const e of glowEvents) {
      if (e.frame > f) break;
      const age = f - e.frame;
      if (age > GLOW_TAU * 5) continue;
      const v = e.strength * Math.exp(-age / GLOW_TAU);
      for (const t of e.teeth) g[t] = Math.max(g[t], v);
    }
    return g;
  };

  // pawls beat: the body slides into the ring, the pawls flip up one by one, a spring flashes under each
  const slideT0 = c.paPart;
  const slideT1 = c.paPart + sec(1.5);
  const SLIDE_MM = 70; // outboard start (the body is 65 mm long behind the pocket zone)
  const flipT = [0, 1, 2].map((j) => c.paHooks - sec(0.1) + sec(0.5 * j));
  const flashT = [0, 1, 2].map((j) => c.paSpring - sec(0.15) + sec(0.28 * j));
  const pawlPoseAt = (f: number): number[] => {
    const pb = f < B("drive").startFrame ? 0 : 1; // before the drive beat: the pawls are posed by hand
    if (pb === 0) {
      if (f < c.paHooks - sec(0.5)) return [0, 0, 0]; // hidden / pushed down flat until they appear
      return flipT.map((t) => ease("out", prog(f, t, t + sec(0.55))));
    }
    const p = at(poseArr, f);
    return [p, p, p];
  };
  const springFlashAt = (f: number): number[] => {
    const pulse = (t: number) => (f < t || f > t + sec(0.7) ? 0 : Math.sin(Math.PI * prog(f, t, t + sec(0.7))) ** 2);
    const fl = flashT.map(pulse);
    // drive: the orange contact flash when the pawls lock against the teeth ("dig into the teeth")
    const lockFlash = pulse(c.drDig - sec(0.05));
    // coast: a quick flash per click on the springs (the snap), engagement: when the pawls catch
    let snap = 0;
    for (const p of passes) {
      if (p.frame > f) break;
      if (!showsClick(p.frame)) continue;
      const age = f - p.frame;
      if (age < 5) snap = Math.max(snap, 1 - age / 5);
    }
    const catchFlash = Math.max(pulse(engT1 - sec(0.1)), pulse(recapSeated - sec(0.05)));
    return fl.map((v) => Math.max(v, lockFlash, snap * 0.8, catchFlash));
  };

  // ---- the angles on the bike ------------------------------------------------------------------------------------------------
  // body angle = what the chain implies for chain turns p = 11/50 b; wheel angle = body angle - psi (forward is negative: a wheel rolling forward turns clockwise)
  const pedalOf = (f: number) => at(b, f) * (11 / 50);
  const phaseBody = (f: number) => drivetrainAngles(pedalOf(f), S_WHOLE).cog;
  const bodyAngle = (f: number) => phaseBody(f);
  const wheelAngle = (f: number) => phaseBody(f) - psiT(f) * Math.PI * 2;

  // ---- problem-fixed: the penny-farthing (rolls in along the road, rolls out as the bike returns; same pattern as Ep01's problem-push) ----------------
  const HW_AT: Vec3 = [5.0, 0, 0]; // front axle ground point (world)
  const HW_OFF_IN = -17;
  const HW_OFF_OUT = 19;
  const hwIn = c.fxPenny + sec(0.1);
  const hwInDur = sec(1.3);
  const hwOut = B("problem-chain").startFrame - sec(1.15);
  const hwOutDur = sec(0.9);
  const hwOff = (f: number): number => (f < hwOut ? lerp(HW_OFF_IN, 0, ease("out", prog(f, hwIn, hwIn + hwInDur))) : lerp(0, HW_OFF_OUT, ease("inout", prog(f, hwOut, hwOut + hwOutDur))));
  // own wheel turns (the cranks are on the front hub): a slow stir, "Wheel turns, pedals turn", then DOWNHILL: it gets faster and faster
  const hwTurns: Key[] = [
    [hwIn + hwInDur, 0],
    [c.fxFixed, 0.22, "out"],
    [c.fxDownhill, 0.9, "linear"],
    [c.fxDownhill + sec(2.2), 2.2, "in"],
    [hwOut, 3.3, "linear"],
  ];
  const hwRollA = new Float64Array(N);
  const hwDist = new Float64Array(N);
  const hwFrontMove = new Float64Array(N);
  const hwRearMove = new Float64Array(N);
  for (let f = 0; f < N; f++) {
    hwRollA[f] = -2 * Math.PI * track(hwTurns, f);
    hwDist[f] = f === 0 ? 0 : hwDist[f - 1] + Math.abs(hwRollA[f] - hwRollA[f - 1]) * HW_R_GIANT;
    const dOff = f === 0 ? 0 : (hwOff(f) - hwOff(f - 1)) / MMU;
    hwFrontMove[f] = (f === 0 ? 0 : hwFrontMove[f - 1]) - dOff / HW_R_GIANT;
    hwRearMove[f] = (f === 0 ? 0 : hwRearMove[f - 1]) - dOff / HW_R_REAR;
  }
  const hwFocus: FocusKeyframe[] = [
    { frame: 0, states: { "*": "hidden" } },
    { frame: hwIn, states: { "*": "hidden", highwheeler: "solid" }, fadeS: 0.1 },
    { frame: hwOut + hwOutDur, states: { "*": "hidden" }, fadeS: 0.1 },
  ];
  /** The bike steps aside (towards the front of the high-wheeler: the Ghost pedals stand "beside" it) while the high-wheeler is on, at instants when no part of it is visible. */
  const PEDALS_BESIDE_DX = 15.5;
  const sideA = B("problem-fixed").startFrame - sec(0.1);
  const sideB = hwOut + sec(0.1);
  const bikeXAt = (f: number): number => BIKE_X + (f >= sideA && f < sideB ? PEDALS_BESIDE_DX : 0);

  // ---- wheel roll -> road scroll ---------------------------------------------------------------------------------------------
  const scroll = new Float64Array(N);
  for (let f = 0; f < N; f++) {
    const dRoll = f > 0 ? Math.abs(wheelAngle(f) - wheelAngle(f - 1)) : 0;
    const hwOn = f >= hwIn - 1 && f <= hwOut + hwOutDur + 2;
    const rolled = dRoll < 0.6 && !hwOn ? dRoll * TIRE_R_U : 0;
    const hwRolled = f > 0 ? (hwDist[f] - hwDist[f - 1]) * MMU : 0;
    scroll[f] = (f > 0 ? scroll[f - 1] : 0) + rolled + hwRolled;
  }

  // ---- space transforms -------------------------------------------------------------------------------------------------------
  /** Bike frame -> world at the bike's normal place (the cameras and the callouts only look at the bike when it stands there; the side step of problem-fixed is for the Ghost pedals only). */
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
  const events: { frame: number; run: () => void }[] = [];
  const when = (frame: number, run: () => void) => events.push({ frame, run });

  push(0, WHOLE, []);
  // problem-fixed: the whole bike steps out (hidden: nothing overlaps the penny-farthing); our pedals stand beside it as Ghost
  when(B("problem-fixed").startFrame - sec(0.5), () => push(B("problem-fixed").startFrame - sec(0.5), [], [], 0.35));
  // (the small Ghost crankset beside it was dropped in blocking v002: it read as clutter; the penny-farthing alone fills the frame)
  when(hwOut - sec(0.9), () => push(hwOut - sec(0.9), [], [], 0.4)); // the Ghost pedals leave, the bike (at its own place again) comes back
  // problem-chain: the fixed-gear bike, hub shell as x-ray (Ghost) so we see the cog fixed to the hub; the chain is solid in the wide shot...
  when(B("problem-chain").startFrame - sec(0.4), () => push(B("problem-chain").startFrame - sec(0.4), [...FIXED_BIKE, "cog_fixed"], ["hub_shell_rear"], 0.7));
  // ... and turns Ghost (context) as the camera pushes in on the hub: the cog fixed to the hub is the subject. Far parts leave: no Ghost slabs near the lens.
  when(c.chCog - sec(0.3), () =>
    push(c.chCog - sec(0.3), ["cog_fixed", ...CRANKSET, ...TIRE_RIM_REAR], ["hub_shell_rear", ...CHAIN], 0.9),
  );
  // ratchet: no fixed cog any more ("here's one common design"); the hub shell is Ghost at the start of the cutaway, then cut away (hidden) while the ratchet ring materialises: a Ghost shell seen face-on stacks its ghost outline over the ring (milky disc)
  when(B("ratchet").startFrame - sec(0.4), () => push(B("ratchet").startFrame - sec(0.4), ["ratchet_ring"], [], 0.7)); // the Ghost shell (problem-chain) clears as the ring materializes: the ring is clear at "Step one"
  // pawls: the freehub body slides into the ring (solid), then turns Ghost so we can see the pawls in their pockets; the pawls + springs are solid
  when(c.paPart - sec(0.1), () => push(c.paPart - sec(0.1), ["ratchet_ring", "freehub_body"], [], 0.3));
  when(c.paHooks - sec(0.6), () => push(c.paHooks - sec(0.6), ["ratchet_ring", "pawls", "pawl_springs"], ["freehub_body"], 0.7));
  // buzz: the counted turn is the ring + pawls (+ the Ghost body) as they are; when it speeds up the toothed ring is crossfaded into the cartoon blur ring
  // (everything hub-internal leaves: nothing toothed is on screen at high spin, no strobing)
  when(buzzF1 + sec(0.1), () => push(buzzF1 + sec(0.1), [], [], 0.8));
  // loud: our ring comes back (alone: the pawls and the body would not match the bare comparison ring) once the spin has slowed down
  when(loStart + sec(1.3), () => push(loStart + sec(1.3), ["ratchet_ring"], [], 0.6));
  // engagement: the pawls and the Ghost body come back around the stopped ring
  when(engStart - sec(0.3), () => push(engStart - sec(0.3), ["ratchet_ring", "pawls", "pawl_springs"], ["freehub_body"], 0.7));
  // freewheel: (1) the ratchet leaves the hub with the cog cluster: the cluster (solid cogs: eleven stacked Ghost cogs only make a white blob; the ring + pawls + springs sit at its hub end, the body as Ghost) hovers
  //   outboard of the plain hub (Ghost shell), screws on; (2) "since the 1980s" it lifts off, the ratchet moves into the hub (the body turns solid),
  //   (3) the cassette (solid) slides onto the body.
  when(c.fwOlder - sec(0.3), () => push(c.fwOlder - sec(0.3), ["ratchet_ring", "pawls", "pawl_springs", ...COGS_SMALL], ["freehub_body", "hub_shell_rear", ...COGS_BIG], 0.8));
  when(c.fwMoved - sec(0.4), () => push(c.fwMoved - sec(0.4), ["ratchet_ring", "pawls", "pawl_springs", "freehub_body", ...COGS_SMALL], ["hub_shell_rear", ...COGS_BIG], 0.6));
  when(c.fwSlides - sec(0.1), () => push(c.fwSlides - sec(0.1), ["ratchet_ring", "pawls", "pawl_springs", "freehub_body", ...COGS_SMALL], ["hub_shell_rear", ...COGS_BIG], 0.5)); // the hub shell stays as a faint barrel around the ratchet (it is inside the hub) and the three big cogs stay Ghost (cut-away): body + ratchet read through the cassette
  // payoff: the whole solid bike (the Ghost hub dissolves while the camera pulls back through it)
  when(B("payoff").startFrame, () => push(B("payoff").startFrame, WHOLE, [], 1.6));
  when(B("payoff").startFrame + sec(1.8), () => push(B("payoff").startFrame + sec(1.8), WHOLE, [], 0.8));
  /** The teaser's dive to the derailleur starts here (the shot below arrives TZ_MOVE_S later, at 5.3 s into the beat). */
  const TZ_MOVE_S = 4.4;
  const TZ_MOVE0 = teaserStart + sec(5.3 - TZ_MOVE_S);
  // recap: the freehub assembly lifts out of the bike and flies to the lens (`recapLift`) while the bike behind it steps back as Ghost and is gone before "ring"; the parts go
  // solid as the items land, like a checked list: ring (item 1), + pawls and springs (items 2 and 3), then the whole freehub (item 4); the Ghost bike returns as the freehub flies home.
  // (the parts that have not landed yet stay out instead of Ghost: a Ghost shell/body that is pulled towards the lens reads as a big pale slab)
  when(flyT0, () => push(flyT0, FH_HUB, RECAP_CTX, 0.6));
  when(flyT0 + sec(0.5), () => push(flyT0 + sec(0.5), FH_HUB, [], 0.8));
  when(c.reRing - sec(0.95), () => push(c.reRing - sec(0.95), ["ratchet_ring"], [], 0.6));
  when(c.reCatch - sec(0.45), () => push(c.reCatch - sec(0.45), ["ratchet_ring", "pawls", "pawl_springs", "freehub_body"], [], 0.5));
  when(c.reTrick - sec(0.3), () => push(c.reTrick - sec(0.3), FH_HUB, [], 0.6));
  when(backT0 - sec(0.1), () => push(backT0 - sec(0.1), FH_HUB, RECAP_CTX, 0.9));
  // teaser: isolate the rear derailleur (solid, Highlight), everything else is context (Ghost; the cassette stays out: stacked Ghost cogs are pale slabs near the lens)
  when(c.tzDerailleur - sec(0.8), () => push(c.tzDerailleur - sec(0.8), RD, TZ_CTX, 1.2));
  events.sort((a, z) => a.frame - z.frame).forEach((e) => e.run());
  const focus: FocusKeyframe[] = L1.map((e) => ({ frame: e.frame, states: e.states, fadeS: e.fadeS }));
  const noNearFadeFrom = B("problem-chain").startFrame;
  const noNearFadeTo = B("recap").endFrame; // through the recap: the exploded freehub is mostly Ghost close to the lens (the whole Ghost bike is only on for the dive in)

  // ---- Highlights (orange rim on the part being named) -----------------------------------------------------------------------------
  const hl = (idList: string | string[], from: number, to?: number): HighlightSpan => ({ ids: idList, from, to });
  const highlights: HighlightSpan[] = [
    hl("ratchet_ring", c.raRing - sec(0.05), end("ratchet") - sec(0.1)),
    hl("pawls", c.paPawls - sec(0.05), c.paEach),
    hl("pawl_springs", c.paSpring - sec(0.05), end("pawls") - sec(0.1)),
    hl("pawls", c.drPaws - sec(0.1), c.drDragged + sec(0.6)),
    hl("pawls", c.coPawls - sec(0.1), c.coSpring - sec(0.1)),
    hl("pawl_springs", c.coSpring, c.coClick + sec(0.8)),
    hl("pawls", c.bpPawls - sec(0.1), c.bpNothing - sec(0.2)),
    hl("pawls", c.enPawls - sec(0.1), c.enPawls + sec(1.5)),
    hl("ratchet_ring", c.reRing - sec(0.05), c.reCatch - sec(0.35)),
    hl("pawls", c.reCatch - sec(0.1), c.reTrick - sec(0.35)),
    hl("derailleur_rear", TZ_MOVE0 + sec(1.3)), // (the rim only once the derailleur has finished fading in: a halo around a half-transparent part is a flat orange blob)
  ];

  // ---- Spec tags and callouts (text from episode.yaml) -------------------------------------------------------------------------------
  const MR = bible.cards.min_read ?? { min_s: 1.5, per_word_s: 0.3, plus_s: 0.5 };
  const readFrames = (text: string): number => {
    const words = text.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
    return sec(Math.max(MR.min_s, MR.per_word_s * words + MR.plus_s));
  };
  const cardStart: Record<string, number> = {
    "hook-title": rel("hook-title", 0.05),
    "problem-fixed": c.fxTurns - sec(0.12),
    "problem-chain": c.chFixedGear - sec(0.1),
    drive: c.drPaws - sec(0.1),
    coast: c.coTeeth - sec(0.1),
    backpedal: c.bpSame - sec(0.05),
    buzz: c.buNearly - sec(0.1),
    loud: c.loMore - sec(0.05),
    engagement: c.enFifteen - sec(0.1),
    freewheel: c.fwFree - sec(0.15),
    payoff: rel("payoff", 0.05),
    recap: rel("recap", 0.2),
    teaser: rel("teaser", 0.3), // after the recap card has left (it exits just before the teaser starts), on "episode"
  };
  /** How long a card stays beyond its read time (the camera must not move while it is up, so cards do not linger). */
  const CARD_EXTRA = sec(0.2);
  const cards: Ep02CardSpec[] = [];
  /** Numbers that count up when the card lands (indices in reading order, see SpecTagCard `countUp`). */
  const COUNT_UP: Record<string, boolean | number[]> = { buzz: true, engagement: [2] }; // "360° ÷ 24 = 15°": only the 15 counts
  for (const bt of timing.beats) {
    const cs = cardData[bt.id];
    if (!cs || cs.length === 0 || cardStart[bt.id] === undefined) continue;
    const start = cardStart[bt.id];
    const read = readFrames(cs[0].text);
    const last = bt.id === "teaser" ? bt.endFrame - sec(endHoldS) : bt.id === "payoff" ? bt.endFrame - sec(0.1) : bt.id === "recap" ? bt.endFrame - sec(0.12) : bt.endFrame - sec(0.22);
    // the camera holds while a card is up (comfort): cards leave soon after their read time, except in the beats where the camera holds anyway
    const holdsWholeBeat = ["hook-title", "drive", "backpedal", "payoff", "recap", "teaser"].includes(bt.id);
    const stop = holdsWholeBeat ? last : start + read + CARD_EXTRA;
    const recapItems = cs[0].type === "recap" ? cs[0].text.split("|").map((x) => x.trim()).filter(Boolean) : undefined;
    // recap: the checklist; item k lands on the spoken word that names it (ring, catch, slide, trick)
    const recapLand = recapItems ? [c.reRing, c.reCatch, c.reSlide, c.reTrick].slice(0, recapItems.length) : undefined;
    cards.push({ variant: cs[0].type, text: cs[0].text, start, end: Math.max(stop, start + read), countUp: COUNT_UP[bt.id], items: recapItems, landFrames: recapLand });
  }

  const calloutPlan: Record<string, { part: string; anchor: string; start: number; end?: number; offset: [number, number] }[]> = {
    ratchet: [{ part: "ratchet_ring", anchor: "ring_edge", start: c.raRing, end: end("ratchet") - sec(0.05), offset: [250, -250] }],
    engagement: [{ part: "arc", anchor: "arc_end", start: c.enFifteen, end: engT1 + sec(0.9), offset: [-250, 270] }],
    pawls: [
      { part: "pawls", anchor: "pawl_top", start: c.paPawls, end: c.paEach + sec(0.15), offset: [260, -240] },
      { part: "pawl_springs", anchor: "spring_top", start: c.paSpring - sec(0.05), end: end("pawls") - sec(0.1), offset: [-250, 250] },
    ],
  };
  const EXTRA_LABELS: Record<string, string> = { arc: "15°" };
  const callouts: CalloutSpec[] = [];
  for (const bt of timing.beats) {
    for (const p of calloutPlan[bt.id] ?? []) {
      const label = calloutData[bt.id]?.[p.part] ?? EXTRA_LABELS[p.part]; // the arc label is not a part callout of episode.yaml: "15°"
      if (!label) continue;
      const cEnd = Math.max(p.end ?? bt.endFrame - sec(0.1), p.start + readFrames(label));
      // one ring at a time: a callout over a part that is Highlighted meanwhile gets a dot instead of a ring
      const ringed = highlights.some((h) => (Array.isArray(h.ids) ? h.ids : [h.ids]).includes(p.part) && h.from < cEnd && (h.to ?? Infinity) > p.start);
      callouts.push({ anchor: p.anchor, label, start: p.start, end: cEnd, offset: p.offset, marker: !ringed && p.part !== "arc" });
    }
  }

  // freewheel: how far (0..1) the cluster, the ratchet and the cassette are outboard of the hub (DZ_MM): the ratchet leaves with the cluster, the cluster
  // screws onto the hub, lifts off, the ratchet moves into the hub, the cassette slides on
  const DZ_MM = 100;
  const mono = (keys: Key[]): Key[] => keys.reduce<Key[]>((a, k) => [...a, [Math.max(k[0], (a.length ? a[a.length - 1][0] : -1e9) + 1), k[1], k[2]] as Key], []);
  const clusterKeys: Key[] = [
    [c.fwOlder - sec(0.2), 0],
    [c.fwOlder + sec(1.4), 1, "inout"],
    [screwT0 - sec(0.9), 1],
    [screwT0, SCREW_DZ / DZ_MM, "inout"], // the cluster slides up to the thread, then it screws on (the last SCREW_DZ mm follow the turn exactly, see frame())
    [screwT1, 0],
    [c.fwSince, 0],
    [c.fwSince + sec(1.2), 1, "inout"],
  ];
  const ratchetKeys = mono([...clusterKeys, [c.fwMoved, 1], [c.fwMoved + sec(1.6), 0, "inout"]]);
  const cogKeys = mono([...clusterKeys, [c.fwSlides - sec(0.2), 1], [c.fwSlides + sec(1.4), 0, "inout"]]);

  // ---- phase-2 overlays: tooth counter, wave rings, blur ring, denser ring, grease, 15 degree arc ------------------------------------------------
  const vNorm = (f: number) => clamp01(Math.abs(wheelV(f)) / V_FAST);
  const wavePhA = new Float64Array(N);
  const wavePhB = new Float64Array(N);
  for (let f = 1; f < N; f++) {
    const rate = Math.PI * 2 * (1.0 + 2.4 * smooth(vNorm(f))); // the waveform travels faster the faster the wheel turns
    wavePhA[f] = wavePhA[f - 1] + rate / FPS;
    wavePhB[f] = wavePhB[f - 1] + (rate * 1.8) / FPS;
  }
  /** The 24 teeth of the counted turn: the counter shows how many have passed a pawl (one tick SFX each). */
  const turnPasses = passes.filter((p) => p.frame > buzzF0 && p.frame <= buzzF1).map((p) => p.frame);
  const DENSE_TEETH = 48;
  const DENSE_DX = 62; // mm: the denser ring beside ours (waves included)
  const denseT0 = loStart + sec(1.3);
  const tipUp = pawlTipPolar(PAWL_ALPHA_UP).behind;
  /** Absolute angle (rad) of the tip of pawl j (engaged pose) at frame f: body angle + hinge - the tip's lag behind the hinge. */
  const tipAngle = (f: number, j: number) => bodyAngle(f) + pawlHingeAngle(j) - tipUp;
  const fxAt = (f: number): Fx => {
    // counter
    let counter = 0;
    let lastPass = -99;
    for (const t of turnPasses) {
      if (t > f) break;
      counter++;
      lastPass = t;
    }
    const counterAlpha = smooth(prog(f, buzzF0 - sec(0.25), buzzF0)) * (1 - smooth(prog(f, buzzF1 + sec(0.5), buzzF1 + sec(1.0))));
    // blur ring: while the ring is hidden (fast spin) and fading out as the spin slows down in loud
    const blur = smooth(prog(f, buzzF1 + sec(0.1), buzzF1 + sec(1.0))) * (1 - smooth(prog(f, loStart + sec(1.0), loStart + sec(1.9))));
    // waves around our ring: denser (more waves) and taller with speed; in loud the grease dims it, less grease makes it louder, a pulse at the end
    const vn = vNorm(f);
    const waveOn = smooth(prog(f, buzzF1 - sec(0.3), buzzF1 + sec(0.6))) * (1 - smooth(prog(f, engStart - sec(0.9), engStart - sec(0.2))));
    const dim = smooth(prog(f, c.loLess, c.loLess + sec(0.7)));
    const rise = smooth(prog(f, c.loLouder, c.loLouder + sec(0.9)));
    const loud = lerp(lerp(1, 0.4, dim), 1.55, rise);
    const crispOn = smooth(prog(f, c.loCrisp - sec(0.1), c.loCrisp + sec(0.4))) * (1 - smooth(prog(f, engStart - sec(1.2), engStart - sec(0.4))));
    const pulse = 1 + 0.22 * crispOn * Math.sin(((Math.PI * 2 * 3) / FPS) * (f - c.loCrisp));
    const inLoud = f >= loStart ? 1 : 0;
    const gM = lerp(1, loud, inLoud);
    const waveA: WaveState = { amp: lerp(1.5, 2.6, smooth(vn)) * gM * (f >= loStart ? pulse : 1), k: lerp(24, 60, smooth(vn)), phase: wavePhA[Math.min(N - 1, Math.max(0, Math.round(f)))], opacity: waveOn };
    // the denser ring: pops in once the spin has slowed down, its waves are twice as many (tighter) and travel faster
    const denseIn = ease("outback", prog(f, denseT0, denseT0 + sec(0.6)));
    const denseOut = 1 - ease("inout", prog(f, engStart - sec(1.0), engStart - sec(0.3)));
    const waveB: WaveState = {
      amp: 1.5 * pulse,
      k: DENSE_TEETH,
      phase: wavePhB[Math.min(N - 1, Math.max(0, Math.round(f)))],
      opacity: smooth(prog(f, denseT0 + sec(0.4), denseT0 + sec(1.0))) * denseOut,
    };
    const pop = smooth(prog(f, c.loLess, c.loLess + sec(0.35)));
    const gone = smooth(prog(f, c.loLouder, c.loLouder + sec(0.9)));
    // engagement arcs
    const arcsOn = f >= engT0 - sec(0.5) && f <= engT1 + sec(2.0);
    const arcs = arcsOn ? [{ from: tipAngle(engT0, arcPawl), to: tipAngle(Math.min(f, engT1), arcPawl) }] : []; // ONE arc, on the clearest pawl
    const arcAlpha = smooth(prog(f, engT0 - sec(0.1), engT0 + sec(0.3))) * (1 - smooth(prog(f, engT1 + sec(1.0), engT1 + sec(1.8))));
    const arcHit = f < engT1 ? 0 : Math.exp(-(f - engT1) / (0.25 * FPS));
    const thread = smooth(prog(f, c.fwOlder - sec(0.2), c.fwOlder + sec(0.5))) * (1 - smooth(prog(f, c.fwSince + sec(0.9), c.fwSince + sec(1.5))));
    return {
      counter,
      counterAge: f - lastPass,
      counterAlpha,
      blur,
      blurSpin: (f / FPS) * Math.PI * 2 * 0.6,
      waveA,
      waveB,
      dense: { scale: denseIn * denseOut, angle: -Math.PI * 2 * V_LOUD * ((f - denseT0) / FPS) },
      grease: { size: pop * (1 - gone), slide: gone },
      arcs,
      thread,
      arcAlpha,
      arcHit,
    };
  };
  // the soft synthesized buzz: under the fast part of `buzz` and under the `loud` comparison ("faster clicks that blur into a buzz")
  const buzzSfx = [
    { from: buzzF1 + sec(0.8), to: loStart + sec(0.5) },
    { from: c.loBlur - sec(0.4), to: c.loBlur + sec(2.4) },
  ];

  // ---- the frame state ------------------------------------------------------------------------------------------------------------
  const frame = (f: number): FrameState => {
    const i = Math.min(N - 1, Math.max(0, Math.round(f)));
    const hwOn = f >= hwIn - 1 && f <= hwOut + hwOutDur + 2;
    const hw: FrameState["hw"] = hwOn
      ? {
          R: HW_R_GIANT,
          roll: hwRollA[i] + hwFrontMove[i],
          rearRoll: -hwDist[i] / HW_R_REAR + hwRearMove[i],
          frontBlur: Math.abs(hwRollA[i] - hwRollA[Math.max(0, i - 1)] + hwFrontMove[i] - hwFrontMove[Math.max(0, i - 1)]),
          rearBlur: Math.abs(hwDist[i] - hwDist[Math.max(0, i - 1)]) / HW_R_REAR + Math.abs(hwRearMove[i] - hwRearMove[Math.max(0, i - 1)]),
          x: HW_AT[0] + hwOff(f),
          z: HW_AT[2],
        }
      : undefined;
    const slide = SLIDE_MM * (1 - ease("inout", prog(f, slideT0, slideT1)));
    const motion: BikeMotion = {};
    // the screw-on: the advance is locked to the turn (a thread): SCREW_DZ * (1 - turns done / SCREW_TURNS)
    const screwFrac = (SCREW_DZ / DZ_MM) * (1 + Math.cos(Math.PI * prog(f, screwT0, screwT1))) * 0.5;
    const inScrew = f >= screwT0 && f < screwT1;
    const fwRatchet = inScrew ? screwFrac : track(ratchetKeys, f);
    const fwCogs = inScrew ? screwFrac : track(cogKeys, f);
    if (fwCogs > 0.0005) for (const id of COGS) motion[id] = { dz: (DZ_MM / 100) * fwCogs };
    const dRoll = Math.abs(wheelAngle(f) - wheelAngle(f - 1));
    return {
      pedalTurns: pedalOf(f),
      rollAngle: wheelAngle(f),
      cogAngle: bodyAngle(f),
      wheelBlur: dRoll,
      drive: f >= B("problem-chain").startFrame - sec(0.6) && f < B("ratchet").startFrame ? S_FIXED : S_WHOLE,
      motion,
      freehub: { pawlPose: pawlPoseAt(f), toothGlow: glowAt(f), springFlash: springFlashAt(f), slide: slide + DZ_MM * fwRatchet + recapBodyZ(f), ringSlide: DZ_MM * fwRatchet + recapRingZ(f) },
      bikeX: bikeXAt(f),
      roadDrop:
        ease("inout", prog(f, rel("loud", 1.0), rel("loud", 2.2))) * (1 - ease("inout", prog(f, B("payoff").startFrame, B("payoff").startFrame + sec(1.2)))) +
        // recap: the road sinks away for good (the hub in front of the lens and, later, the derailleur float in the frame: no grey slab with a lane stripe behind them)
        ease("inout", prog(f, flyT0, flyT0 + sec(1.0))),
      scroll: scroll[i],
      fx: fxAt(f),
      hw,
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
    panLead?: boolean;
    panAhead?: number;
  }
  const mm = (x: number, y: number, z = 0): Vec3 => [x * MMU, y * MMU, z * MMU];
  const bikeShot = (pts: Vec3[]) => (f: number): Vec3[] => pts.map((p) => toWorld(p, f));
  const ring = (cx: number, cy: number, r: number, z: number, n = 16): Vec3[] => Array.from({ length: n }, (_, k) => mm(cx + r * Math.cos((k / n) * Math.PI * 2), cy + r * Math.sin((k / n) * Math.PI * 2), z));
  const [AX, AY] = DIMS.REAR_AXLE;
  /** Radius (mm) of the wheel part the cold open frames around the axle. */
  const COLD_R = 190;
  const Z_CH = DIMS.Z_CHAIN;
  /** The cold open: the rear hub and the inner part of the wheel (spokes, the hub in the middle), the camera close to the wheel plane. */
  const COLD_OPEN: Vec3[] = [...ring(AX, AY, COLD_R, 0, 20), ...ring(AX, AY, COLD_R, Z_CH, 20)];
  /** The rear wheel with a little air: the hook's push ends here (the title card sits over it). */
  const HOOK_END: Vec3[] = [...ring(AX, AY, 420, 0, 20), ...ring(AX, AY, 420, Z_CH, 20)];
  /** The penny-farthing (world points: nothing in the bike frame moves them). */
  const hwScene = (): Vec3[] => {
    const pts = highWheelerPoints(HW_R_GIANT * 1.0, HW_AT);
    return pts;
  };
  /** The fixed-gear hub: shell flange to flange, the cog, the lock ring (the x-ray close-up of problem-chain). */
  const FIXED_HUB: Vec3[] = [...ring(AX, AY, 62, -36, 18), ...ring(AX, AY, 62, 54, 18)];
  /** The ratchet ring itself (outer radius 22.6 mm): the hub close-ups fill the stage zone with it. */
  const HUB_RING: Vec3[] = [...ring(AX, AY, 23.5, -14, 16), ...ring(AX, AY, 23.5, 2, 16)];
  /** buzz: our ring with its wave ring (radius ~29 mm at the tallest) around it. */
  const BUZZ_VIEW: Vec3[] = [...ring(AX, AY, 30, -14, 18), ...ring(AX, AY, 30, 2, 18)];
  /** Loud: our ring and the denser ring side by side, both with their wave rings: both rings in frame. */
  const TWO_RINGS: Vec3[] = [...BUZZ_VIEW, ...ring(AX + DENSE_DX, AY, 30, -14, 18), ...ring(AX + DENSE_DX, AY, 30, 2, 18)];
  /** The freewheel -> freehub view: the hub from the side, axle horizontal: shell, ring, body and the cassette on it. */
  const AXIS_SIDE: Vec3[] = [mm(AX - 62, AY - 62, -40), mm(AX + 62, AY + 62, -40), mm(AX - 62, AY - 62, DZ_MM + 62), mm(AX + 62, AY + 62, DZ_MM + 62)];
  /** The whole rear derailleur (hanger, parallelogram, cage, both pulleys): the teaser's dive and the brand closer frame all of it (z: the chain plane and the black parts' outer face). */
  const rdPts = (cx: number, cy: number, r: number): Vec3[] => [...ring(cx, cy, r, Z_CH - 6, 10), ...ring(cx, cy, r, Z_CH + 36, 10)];
  const RD_FULL: Vec3[] = [
    ...rdPts(DIMS.REAR_AXLE[0], DIMS.REAR_AXLE[1] + 4, 16),
    ...rdPts(RDG.bKnuckle[0], RDG.bKnuckle[1], 14),
    ...rdPts(RDG.pivot[0], RDG.pivot[1], 18),
    ...rdPts(GUIDE_POS[0], GUIDE_POS[1], 26),
    ...rdPts(TENSION_POS[0], TENSION_POS[1], 30),
  ];

  const shots: Shot[] = [
    // hook: COLD OPEN on the coasting rear hub (the clicks alone), then the camera pulls out to the wide three-quarter of the finished bike (arrives with the word "goes",
    // the hook framing of the approved draft), then the slow push towards the rear hub (arrives just after the title card slams in; it takes the time that is left,
    // at least a comfortable 0.9 s)
    { at: 0, move: 0, pts: bikeShot(COLD_OPEN), az: -34, el: 15, hold: 0, fill: 0.95 },
    { at: c.hookGoes, move: 2.6, pts: bikeShot(BIKE_POINTS), az: -34, el: 15, fill: 0.95 },
    { at: B("hook-title").startFrame + sec(0.15), move: Math.max(0.9, (B("hook-title").startFrame + sec(0.15) - c.hookGoes) / FPS - (bible.look.camera?.hold_s ?? 0.6)), pts: bikeShot(HOOK_END), az: -22, el: 12, fill: 0.95 },
    // problem-fixed: swing to the side view of the penny-farthing (and our Ghost pedals beside it); it holds for the whole beat
    { at: c.fxTurns - sec(0.2), move: 3.0, pts: hwScene, az: -3, el: 9, fill: 0.95 },
    // problem-chain: back to the bike: the whole drivetrain (the cranks circle with the wheel); the push to the hub starts after the card
    { at: rel("problem-chain", 1.3), move: 2.4, pts: bikeShot(DRIVETRAIN_POINTS), az: -12, el: 10, fill: 0.95 },
    { at: c.chNo + sec(0.2), move: 4.6, pts: bikeShot(FIXED_HUB), az: -26, el: 8, fill: 0.75 },
    // ratchet: the hub axis view, a slow orbit towards it while the ring appears; it holds for the callout
    { at: c.raRing - sec(0.3), move: 3.6, pts: bikeShot(HUB_RING), az: -10, el: 7, fill: 0.92, top: 0.23, bottom: 0.67 },
    // pawls: closer, three-quarter into the hub (arrives before the PAWLS callout and holds to the end of the beat)
    { at: rel("pawls", 3.0), move: 2.6, pts: bikeShot(HUB_RING), az: -16, el: 9, fill: 0.92, top: 0.23, bottom: 0.67 },
    // coast: a very slow push in on the pawls (starts when the card has left)
    { at: end("coast") - sec(0.1), move: 3.2, pts: bikeShot(HUB_RING), az: -16, el: 9, fill: 0.96, top: 0.23, bottom: 0.67 },
    // buzz: a little back from the hub (room for the wave ring); it holds for the counted turn, the speed-up and the card
    { at: B("buzz").startFrame + sec(0.9), move: 2.0, pts: bikeShot(BUZZ_VIEW), az: -16, el: 9, fill: 0.95, top: 0.23, bottom: 0.67 },
    // loud: front view, both rings (ours and the denser one) in frame; it arrives before "More teeth" and the card (starts after the buzz card has left)
    { at: c.loMore - sec(0.45), move: 2.2, pts: bikeShot(TWO_RINGS), az: -6, el: 6, fill: 0.97, top: 0.23, bottom: 0.67 },
    // engagement: the axis view of one ring
    { at: rel("engagement", 3.0), move: 2.8, pts: bikeShot(HUB_RING), az: -16, el: 9, fill: 0.92, top: 0.23, bottom: 0.67 },
    // freewheel: round to the side: the hub axle horizontal
    { at: rel("freewheel", 1.3), move: 3.4, pts: bikeShot(AXIS_SIDE), az: -64, el: 18, fill: 0.9 },
    // payoff: pull back through the Ghost hub to the whole bike
    { at: rel("payoff", 2.4), move: 4.2, pts: bikeShot(BIKE_POINTS), az: -8, el: 12, fill: 0.9 },
    // teaser: the dive to the rear derailleur; it eases to rest as the brand closer arrives
    { at: B("teaser").startFrame + sec(5.3), move: TZ_MOVE_S, pts: bikeShot(RD_FULL), az: -30, el: 10, fill: 0.92, top: 0.29, bottom: 0.58, panLead: true },
    // brand closer: the same view stepped back so the whole derailleur sits above the closer text stack (card bottom ~0.23, stack top ~0.485: 6 % margins)
    { at: B("teaser").endFrame - sec(endHoldS) + sec(0.6), move: 1.7, pts: bikeShot(RD_FULL), az: -30, el: 10, fill: 0.92, top: 0.29, bottom: 0.425 },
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

  const orbitOf = (sh: Shot, f: number, width: number, height: number) => {
    const rect: PixelRect = stageRect(bible.safe_zones, width, height);
    if (sh.top !== undefined) rect.y0 = sh.top * height;
    if (sh.bottom !== undefined) rect.y1 = sh.bottom * height;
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
    const needS = PEAK * Math.max(deg / CAM.maxDeg, zoom / CAM.maxZoom, pan / CAM.maxPan);
    return { deg, zoom, pan, needS };
  };
  const planCache = new Map<string, number[]>();
  const movePlan = (width: number, height: number): number[] => {
    const key = `${width}x${height}`;
    let p = planCache.get(key);
    if (!p) {
      p = shots.map((sh, k) => (k === 0 ? 0 : sec(Math.max(sh.move, CAM.minMove, moveNeeds(k, width, height).needS))));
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
    if (k > 0) {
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

  // ---- callout anchors ---------------------------------------------------------------------------------------------------------------
  /** Hinge of pawl j (bike frame, units) at frame f: the body turns with `bodyAngle` (the hub is seen from the drive side). */
  const hubPoint = (angle: number, rMm: number, zMm: number): Vec3 => {
    const [x, y] = polar(angle, rMm);
    return mm(AX + x, AY + y, zMm);
  };
  const bodyRot = (f: number) => bodyAngle(f) - wheelAngle(f) + wheelAngle(f); // = the body's absolute angle
  const topPawl = (f: number): number => {
    let best = 0;
    let by = -Infinity;
    for (let j = 0; j < 3; j++) {
      const y = Math.sin(bodyRot(f) + pawlHingeAngle(j));
      if (y > by) [best, by] = [j, y];
    }
    return best;
  };
  /** the pawl that carries the one 15 degree arc: the one at the top when the sweep starts (the clearest in the camera) */
  const arcPawl = topPawl(engT0);
  const calloutAnchor: Ep02Choreo["calloutAnchor"] = (key, f, width, height) => {
    const pose = camera(f, width, height);
    if (key === "ring_edge") {
      // the ratchet ring seen at about 2 o'clock, on its outer wall (the ring is static in its beat)
      const at = toWorld(hubPoint(0.75 + wheelAngle(f) * 0, 22.6, -3.5), f);
      return { screen: projectToScreen(at, pose, width, height), radius: Math.max(10, projectedRadius(at, 0.08, pose, width, height)) };
    }
    if (key === "arc_end") {
      // the moving end of the slack arc of the top pawl
      const at = toWorld(hubPoint(tipAngle(Math.min(f, engT1), arcPawl), 21.7, -3.5), f);
      return { screen: projectToScreen(at, pose, width, height), radius: Math.max(10, projectedRadius(at, 0.08, pose, width, height)) };
    }
    if (key === "pawl_top" || key === "spring_top") {
      const j = topPawl(f);
      const th = bodyRot(f) + pawlHingeAngle(j);
      const at = toWorld(hubPoint(th, key === "pawl_top" ? PAWL.rHinge + 1.5 : PAWL.rHinge - 2, -7.3), f);
      return { screen: projectToScreen(at, pose, width, height), radius: Math.max(12, projectedRadius(at, key === "pawl_top" ? 0.1 : 0.06, pose, width, height)) };
    }
    const a = PART_ANCHORS[key as keyof typeof PART_ANCHORS];
    if (!a) return { screen: [width / 2, height * 0.45], radius: 22 };
    const at = toWorld(a.at, f);
    return { screen: projectToScreen(at, pose, width, height), radius: Math.max(14, projectedRadius(at, a.radius, pose, width, height)) };
  };

  // ---- recap: the freehub assembly in front of the lens -------------------------------------------------------------------------------
  /** Where the assembly hangs while it is shown: straight ahead of the (still) payoff camera, at the middle of the stage zone, `D` units from the lens. */
  const RECAP_YAW0 = 0.4;
  const RECAP_PITCH = 0.12;
  const D_BIG = 3.2;
  const D_MID = 4.9;
  const D_FIN = 6.6;
  const recapLift: Ep02Choreo["recapLift"] = (f, width, height) => {
    if (f < flyT0 || f > backT1) return undefined;
    const e = ease("inout", prog(f, flyT0, flyT1)) * (1 - ease("inout", prog(f, backT0, backT1)));
    if (e <= 0) return undefined;
    const pose = orbitPose(cameraOrbit(f, width, height));
    const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a: Vec3): Vec3 => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
    const fwd = unit(sub(pose.target, pose.position));
    const right = unit(cross(fwd, [0, 1, 0]));
    const up = cross(right, fwd);
    const D = lerp(lerp(D_BIG, D_MID, ease("inout", prog(f, c.reCatch - sec(0.7), c.reCatch + sec(0.1)))), D_FIN, ease("inout", prog(f, retT0, retT1)));
    const stageDy = (0.5 - 0.45) * 2 * Math.tan((pose.fov * Math.PI) / 360) * D;
    const world: Vec3 = [0, 1, 2].map((q) => pose.position[q] + fwd[q] * D + up[q] * stageDy) as Vec3;
    const axle: Vec3 = [bikeXAt(f), REAR_Y, 0];
    // the pivot of the assembly (axle-centred, mm along the axle): between the ring and the body while they are pulled out, the middle of the hub when they are home
    const h = exHome(f);
    const pivZ = (-7.5 + recapRingZ(f) + 0.8 * ease("inout", prog(f, c.reCatch - sec(0.55), c.reCatch + sec(0.2))) * (recapBodyZ(f) - recapRingZ(f))) * (1 - h) + 10 * h;
    const pivot: Vec3 = [0, 0, pivZ * MMU];
    const t = (f - flyT1) / FPS;
    return {
      pos: [0, 1, 2].map((q) => pivot[q] + (world[q] - axle[q] - pivot[q]) * e) as Vec3,
      yaw: e * (RECAP_YAW0 + 0.05 * t),
      pitch: e * RECAP_PITCH,
      pivot,
    };
  };

  const marks: Record<string, number> = { ...c, buzzF0, buzzF1, loStart, engT0, engT1, screwT0, screwT1, denseT0, turnPasses: turnPasses.length };
  return { focus, hwFocus, ticks, hookClicks, buzzSfx, denseDx: DENSE_DX, marks, noNearFadeFrom, noNearFadeTo, highlights, cards, callouts, frame, camera, cameraOrbit, cameraPlan, calloutAnchor, toWorld, recapLift };
};
