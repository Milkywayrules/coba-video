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
import { HUB_PITCH, HUB_TEETH, PAWL, coastPawlPose, pawlHingeAngle } from "../bike/freehubDims";
import type { FreehubSpec } from "../bike/Freehub";
import { HW_R_GIANT, HW_R_REAR, highWheelerPoints } from "../bike/HighWheeler";
import { GUIDE_POS, TENSION_POS } from "../bike/driveline";
import type { BuildOptions, CalloutSpec, CameraMove, CardSpec } from "../ep01/choreo";
import { clamp01, ease, lerp, prog, smooth, track, type Key } from "../ep01/tracks";

export const FPS = 30;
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
/** The whole reference bike with its own hub (hub_rear): the hook, the payoff, the teaser. */
const WHOLE = minus(ALL, FH_EXTRA);
const HUB_REAR = ids("hub_rear");
const COGS = ids("cassette");
const CRANKSET = ids("chainring_big", "crank_right", "crank_left", "pedal_right", "pedal_left");
const CHAIN = ids("chain");
const RD = ids("derailleur_rear");
const FRAME = ids("frame");
const TIRE_RIM_REAR = ids("tire_rear", "rim_rear");
const REAR_WHEEL = ids("wheel_rear");
/** The fixed-gear bike of `problem-chain`: one chainring, one cog bolted to the hub (cog_fixed), no derailleurs, no cassette, no freehub. */
const FIXED_BIKE = minus(WHOLE, [...HUB_REAR, ...COGS, ...RD, ...ids("cable_shift", "derailleur_front", "chainring_small")]);

const S_WHOLE: DriveSpec = { ring: 50, cog: 11, rd: true }; // the whole bike (hook, payoff, teaser): chain through the rear derailleur
const S_FIXED: DriveSpec = { ring: 50, cog: 11, rd: false }; // problem-chain: a plain taut chain (the fixed-gear bike has no derailleur)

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
  /** problem-fixed: the penny-farthing (absent = not on screen). */
  hw?: { R: number; roll: number; rearRoll: number; frontBlur: number; rearBlur: number; x: number; z: number };
}

export interface Ep02Choreo {
  focus: FocusKeyframe[];
  hwFocus: FocusKeyframe[];
  /** Frames of the freehub tick SFX (one per tooth that passes a pawl while coasting / backpedaling). */
  ticks: number[];
  /** From this frame to `noNearFadeTo` the Ghost near-camera fade is off (the hub close-ups are mostly Ghost x-ray). */
  noNearFadeFrom: number;
  noNearFadeTo: number;
  highlights: HighlightSpan[];
  cards: CardSpec[];
  callouts: CalloutSpec[];
  frame: (f: number) => FrameState;
  camera: (f: number, width: number, height: number) => CameraPose;
  cameraOrbit: (f: number, width: number, height: number) => OrbitParams;
  cameraPlan: (width: number, height: number) => CameraMove[];
  calloutAnchor: (key: string, f: number, width: number, height: number) => { screen: [number, number]; radius: number };
  /** Bike frame -> world. */
  toWorld: (p: Vec3, f?: number) => Vec3;
}

const polar = (a: number, r: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

export const buildChoreo = ({ timing, bible, cards: cardData, callouts: calloutData, endHoldS = 0 }: BuildOptions): Ep02Choreo => {
  const total = timing.totalFrames;
  const B = (id: string) => timing.byId[id];
  /** Frame `s` seconds into the RAW narration of the beat, moved to the same spot in the paced beat (see ep01/choreo.ts). */
  const rel = (id: string, s: number) => B(id).startFrame + sec(pacedOffsetS(B(id), s));
  const cue = (id: string, re: RegExp, frac: number, nth = 0) => cueFrame(B(id), re, frac, FPS, nth);
  const end = (id: string) => B(id).endFrame;
  const speechEnd = (id: string) => B(id).speechEndFrame;

  // ---- cues (the words of the real narration as the ASR wrote them) ---------------------------------------------------------
  const c = {
    hookStop: cue("hook", /^stop$/i, 0.0),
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
    loMore: cue("loud", /^more$/i, 0.19),
    loBlur: cue("loud", /^blur$/i, 0.34),
    loGrease: cue("loud", /^grease$/i, 0.5),
    loMany: cue("loud", /^many$/i, 0.68),
    enAgain: cue("engagement", /^again$/i, 0.08),
    enCassette: cue("engagement", /^cassette$/i, 0.28),
    enFifteen: cue("engagement", /^(15|fifteen)$/i, 0.42),
    enPawls: cue("engagement", /^pawls$/i, 0.62),
    enCatch: cue("engagement", /^catch$/i, 0.66),
    enMore: cue("engagement", /^more$/i, 0.78),
    fwOlder: cue("freewheel", /^older$/i, 0.0),
    fwRatchet: cue("freewheel", /^ratchet$/i, 0.09),
    fwFree: cue("freewheel", /^free$/i, 0.38, 0),
    fwSince: cue("freewheel", /^since$/i, 0.5),
    fwMoved: cue("freewheel", /^moved$/i, 0.62),
    fwCassette: cue("freewheel", /^cassette$/i, 0.76),
    fwSlides: cue("freewheel", /^slides$/i, 0.8),
    fwFreehub: cue("freewheel", /^free$/i, 0.9, 1),
    poCongrats: cue("payoff", /^congratulations$/i, 0.15),
    tzNext: cue("teaser", /^next$/i, 0.07),
    tzDerailleur: cue("teaser", /^derailleur$/i, 0.48),
  };

  // ---- the rear hub: wheel / body turns, pawl poses, ticks -------------------------------------------------------------------
  const N = total + 2;
  const w = new Float64Array(N); // wheel turns (forward = positive)
  const b = new Float64Array(N); // freehub body / cassette / cranks (in chain turns)
  /** rps speeds (turns per second). Kept at <= 0.6 relative turn/s wherever the teeth must read (spin aliasing, docs/LESSONS.md). */
  const V0 = 0.5 * (50 / 11); // the hook: cranks at 0.5 turn/s through the 50x11 gear
  const V_FIXED = 0.55; // fixed-gear wheel: the 16-tooth cog stays below 0.35 tooth/frame
  const V_DRIVE = 0.22;
  const V_BACK = 0.2;
  const TAU_HOOK = 3.2; // s: how long the wheel coasts on in the hook
  const TAU_COAST = 4.6;
  const hookStopAt = c.hookStop + sec(0.15);
  const chainLock = B("problem-chain").startFrame - sec(0.55); // the fixed-gear bike appears (hidden before): body and wheel are locked from here
  const chainEnd = end("problem-chain");
  const driveStart = rel("drive", 0.15);
  const coastStop = c.coStop;
  const bpStart = c.bpBack + sec(0.1);
  const bpEnd = speechEnd("backpedal");
  const buzzStart = B("buzz").startFrame;
  const buzzTurn0 = c.buTeeth + sec(0.25);
  const buzzTurn1 = c.buTurn + sec(0.5);
  const engStart = B("engagement").startFrame;
  /** Engagement: the body turns forward by this much (turns) while the wheel stands, until a pawl hits the steep face: just under one pitch (15 deg), the most slack. */
  const ENG_PSI = 0.86 / HUB_TEETH;
  const engT0 = c.enAgain;
  const engT1 = c.enAgain + sec(2.4);
  const engLockV0 = engT1 + sec(0.2);
  const payoffStart = B("payoff").startFrame;

  // ONE per-frame integration: each frame says what the wheel and the body do.
  // explicit piecewise speeds are easier to read than a flag soup:
  const wheelV = (f: number): number => {
    if (f < hookStopAt) return V0;
    if (f < chainLock) return V0 * Math.exp(-(f - hookStopAt) / (TAU_HOOK * FPS)); // hook / title / penny-farthing: the wheel coasts on (hidden from problem-fixed)
    if (f < B("ratchet").startFrame) return V_FIXED * smooth(prog(f, chainLock + sec(0.5), chainLock + sec(1.6))) * (1 - smooth(prog(f, chainEnd - sec(3.0), chainEnd - sec(0.4))));
    if (f < driveStart) return 0;
    if (f < coastStop) return V_DRIVE * smooth(prog(f, driveStart, driveStart + sec(1.1))); // drive: the pawls drag the ring along
    if (f < bpStart - sec(1.4)) {
      // coast: the wheel goes on and slowly dies away, then stops for the backpedal (it must stand still there)
      const v0 = V_DRIVE;
      return v0 * Math.exp(-(f - coastStop) / (TAU_COAST * FPS)) * (1 - smooth(prog(f, B("backpedal").startFrame - sec(0.9), B("backpedal").startFrame - sec(0.1))));
    }
    if (f < buzzTurn0) return 0;
    if (f < buzzTurn1) return 0.58 * Math.sin((Math.PI * (f - buzzTurn0)) / (buzzTurn1 - buzzTurn0)) * (Math.PI / 2); // one smooth turn in 2.4 s (peak 0.58 turn/s)
    if (f < c.loMore - sec(0.5)) {
      // TODO(phase 2): buzz = cartoon blur-ring + waveform at fast spin + tooth counter (24 per turn); here a slow placeholder spin. After the first turn the ring speeds up to a gentle 0.55 turn/s (the real buzz is blurred in phase 2, the ring never goes faster than 0.6)
      return 0.55 * smooth(prog(f, buzzTurn1, buzzTurn1 + sec(1.5)));
    }
    if (f < engT0) return 0.55 * (1 - smooth(prog(f, c.loMore - sec(0.5), c.loMore + sec(1.0)))) + 0.1 * smooth(prog(f, c.loMore - sec(0.5), c.loMore + sec(1.0))) * (1 - smooth(prog(f, engStart - sec(1.5), engStart - sec(0.2))));
    if (f < engT1) return 0; // engagement: the wheel stands still while the body turns
    if (f < payoffStart - sec(1.5)) return 0.22 * smooth(prog(f, engT1, engT1 + sec(0.8))) * (1 - smooth(prog(f, B("freewheel").startFrame - sec(0.6), B("freewheel").startFrame + sec(0.8))));
    if (f < payoffStart) return 0;
    return 1.6 * smooth(prog(f, payoffStart + sec(0.3), payoffStart + sec(2.2))); // payoff: the finished bike rolls (coasting)
  };
  // body speed: follows the wheel (locked) or stands still (coast) or runs backwards (backpedal) or turns forward from a stop (engagement)
  const bodyV = (f: number): number => {
    if (f < hookStopAt) return V0;
    if (f < hookStopAt + sec(0.5)) return V0 * (1 - smooth(prog(f, hookStopAt, hookStopAt + sec(0.5)))); // the cranks stop, the wheel keeps turning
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
    return wheelV(f); // locked again from the catch
  };
  w[0] = 0;
  b[0] = 0;
  for (let f = 1; f < N; f++) {
    w[f] = w[f - 1] + wheelV(f) / FPS;
    b[f] = b[f - 1] + bodyV(f) / FPS;
    // relock events (hidden or invisible by symmetry): the fixed-gear bike appears locked (psi = 0), the engagement starts at the right slack
    if (f === chainLock) w[f] = b[f];
    if (f === engT0) {
      // psi = ENG_PSI + k/24 turns (the ring has 24 identical teeth: whole pitches are invisible)
      const k = Math.round((w[f] - b[f] - ENG_PSI) * HUB_TEETH);
      w[f] = b[f] + ENG_PSI + k / HUB_TEETH;
    }
    if (f === engT1) b[f] = w[f]; // the catch: locked again
  }
  const at = (a: Float64Array, f: number) => a[Math.min(N - 1, Math.max(0, Math.round(f)))];

  /** psi in turns (>= 0), pawl pose of every pawl (the three in-phase pawls share it), tick frames and the tooth glow events. */
  const psiT = (f: number) => at(w, f) - at(b, f);
  const rawPose = new Float64Array(N);
  const poseArr = new Float64Array(N);
  const ticks: number[] = [];
  interface Pass {
    frame: number;
    m: number; // number of whole pitches the ring is ahead of the body after the click
  }
  const passes: Pass[] = [];
  let lastTick = -99;
  for (let f = 0; f < N; f++) {
    const psi = psiT(f) * Math.PI * 2;
    rawPose[f] = psi <= 1e-6 ? 1 : coastPawlPose(psi);
    if (f === 0) {
      poseArr[f] = rawPose[f];
      continue;
    }
    // the pawl falls with the tooth (follows the raw pose down), and the spring pushes it back up in ~3 frames (the snap)
    poseArr[f] = rawPose[f] >= poseArr[f - 1] ? Math.min(rawPose[f], poseArr[f - 1] + 0.3) : rawPose[f];
    // a tooth passes when the raw pose jumps up while psi grows: that frame is the click
    const m1 = Math.floor(psiT(f) * HUB_TEETH + 1e-9);
    const m0 = Math.floor(psiT(f - 1) * HUB_TEETH + 1e-9);
    const clicking = f >= coastStop && f < buzzStart; // only while the teeth are meant to be heard: coast and backpedal (SFX: freehub_tick, sparse)
    if (m1 > m0 && f >= B("coast").startFrame && f < buzzStart) {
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
    if (p.frame < B("coast").startFrame || p.frame >= buzzStart) continue;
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
    for (let j = 0; j < 3; j++) g[((HUB_TEETH / 3) * j - 1 + HUB_TEETH) % HUB_TEETH] = 0.85 * load;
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
      if (p.frame < B("coast").startFrame || p.frame >= buzzStart) continue;
      const age = f - p.frame;
      if (age < 5) snap = Math.max(snap, 1 - age / 5);
    }
    const catchFlash = pulse(engT1 - sec(0.1));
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
  // TODO(phase 2): engagement = the 15 degree arc (drawn wedge between the ring teeth and the pawl). Placeholder: the body turns just under 15 degrees, then locks.
  // pawls: the freehub body slides into the ring (solid), then turns Ghost so we can see the pawls in their pockets; the pawls + springs are solid
  when(c.paPart - sec(0.1), () => push(c.paPart - sec(0.1), ["ratchet_ring", "freehub_body"], [], 0.3));
  when(c.paHooks - sec(0.6), () => push(c.paHooks - sec(0.6), ["ratchet_ring", "pawls", "pawl_springs"], ["freehub_body"], 0.7));
  // buzz: the camera pulls back to the whole rear wheel (tyre, rim, spokes solid again) around the Ghost hub
  const buzzBack = rel("buzz", 0.9);
  when(buzzBack, () => push(buzzBack, ["ratchet_ring", "pawls", "pawl_springs", ...REAR_WHEEL.filter((p) => p !== "hub_rear")], ["freehub_body"], 1.6));
  // TODO(phase 2): loud = two-ring comparison (second, denser ratchet ring + waveform rings + grease drop). Placeholder: the single 24-tooth ring.
  // loud: back to the hub (the wheel parts leave while the camera dives), both rings in frame
  when(rel("loud", 0.6), () => push(rel("loud", 0.6), ["ratchet_ring", "pawls", "pawl_springs"], ["freehub_body"], 1.2));
  // freewheel: (phase 2: the cog cluster with the ratchet inside screws on, then the ratchet moves into the hub) here: the finished freehub + a Ghost cluster that slides on
  when(c.fwOlder - sec(0.3), () => push(c.fwOlder - sec(0.3), ["ratchet_ring", "pawls", "pawl_springs", ...COGS], ["freehub_body"], 0.8));
  when(c.fwSlides - sec(0.1), () => push(c.fwSlides - sec(0.1), ["ratchet_ring", "freehub_body", ...COGS], [], 0.5));
  // payoff: the whole solid bike (the Ghost hub dissolves while the camera pulls back through it)
  when(B("payoff").startFrame, () => push(B("payoff").startFrame, WHOLE, [], 1.6));
  when(B("payoff").startFrame + sec(1.8), () => push(B("payoff").startFrame + sec(1.8), WHOLE, [], 0.8));
  // teaser: isolate the rear derailleur (solid, Highlight), everything else is context (Ghost)
  when(c.tzDerailleur - sec(0.8), () => push(c.tzDerailleur - sec(0.8), RD, minus(WHOLE, RD), 1.2));
  events.sort((a, z) => a.frame - z.frame).forEach((e) => e.run());
  const focus: FocusKeyframe[] = L1.map((e) => ({ frame: e.frame, states: e.states, fadeS: e.fadeS }));
  const noNearFadeFrom = B("problem-chain").startFrame;
  const noNearFadeTo = payoffStart + sec(1.8);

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
    hl("derailleur_rear", c.tzDerailleur - sec(0.1)),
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
    loud: c.loMore + sec(0.9), // after the dive to the hub (the camera must be still while the card is up)
    engagement: c.enFifteen - sec(0.1),
    freewheel: c.fwFree - sec(0.15),
    payoff: rel("payoff", 0.05),
    teaser: rel("teaser", 0.05),
  };
  /** How long a card stays beyond its read time (the camera must not move while it is up, so cards do not linger). */
  const CARD_EXTRA = sec(0.2);
  const cards: CardSpec[] = [];
  for (const bt of timing.beats) {
    const cs = cardData[bt.id];
    if (!cs || cs.length === 0 || cardStart[bt.id] === undefined) continue;
    const start = cardStart[bt.id];
    const read = readFrames(cs[0].text);
    const last = bt.id === "teaser" ? bt.endFrame - sec(endHoldS) : bt.id === "payoff" ? bt.endFrame - sec(0.1) : bt.endFrame - sec(0.22);
    // the camera holds while a card is up (comfort): cards leave soon after their read time, except in the beats where the camera holds anyway
    const holdsWholeBeat = ["hook-title", "drive", "backpedal", "payoff", "teaser"].includes(bt.id);
    const stop = holdsWholeBeat ? last : start + read + CARD_EXTRA;
    cards.push({ variant: cs[0].type, text: cs[0].text, start, end: Math.max(stop, start + read) });
  }

  const calloutPlan: Record<string, { part: string; anchor: string; start: number; end?: number; offset: [number, number] }[]> = {
    ratchet: [{ part: "ratchet_ring", anchor: "ring_edge", start: c.raRing, end: end("ratchet") - sec(0.05), offset: [250, -250] }],
    pawls: [
      { part: "pawls", anchor: "pawl_top", start: c.paPawls, end: c.paEach + sec(0.15), offset: [260, -240] },
      { part: "pawl_springs", anchor: "spring_top", start: c.paSpring - sec(0.05), end: end("pawls") - sec(0.1), offset: [-250, 250] },
    ],
  };
  const callouts: CalloutSpec[] = [];
  for (const bt of timing.beats) {
    for (const p of calloutPlan[bt.id] ?? []) {
      const label = calloutData[bt.id]?.[p.part];
      if (!label) continue;
      const cEnd = Math.max(p.end ?? bt.endFrame - sec(0.1), p.start + readFrames(label));
      // one ring at a time: a callout over a part that is Highlighted meanwhile gets a dot instead of a ring
      const ringed = highlights.some((h) => (Array.isArray(h.ids) ? h.ids : [h.ids]).includes(p.part) && h.from < cEnd && (h.to ?? Infinity) > p.start);
      callouts.push({ anchor: p.anchor, label, start: p.start, end: cEnd, offset: p.offset, marker: !ringed });
    }
  }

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
    // TODO(phase 2): freewheel -> freehub morph (the screw-on cluster with the ratchet inside, then the ratchet moves into the hub). Placeholder: the Ghost cog cluster hovers outboard, then slides onto the freehub body
    const cl = f < c.fwSlides - sec(0.1) ? 1 : 1 - ease("inout", prog(f, c.fwSlides - sec(0.1), c.fwSlides + sec(1.0)));
    if (f >= c.fwOlder - sec(0.3) && f < c.fwSlides + sec(1.2)) for (const id of COGS) motion[id] = { dz: 1.3 * cl };
    const dRoll = Math.abs(wheelAngle(f) - wheelAngle(f - 1));
    return {
      pedalTurns: pedalOf(f),
      rollAngle: wheelAngle(f),
      cogAngle: bodyAngle(f),
      wheelBlur: dRoll,
      drive: f >= B("problem-chain").startFrame - sec(0.6) && f < B("ratchet").startFrame ? S_FIXED : S_WHOLE,
      motion,
      freehub: { pawlPose: pawlPoseAt(f), toothGlow: glowAt(f), springFlash: springFlashAt(f), slide },
      bikeX: bikeXAt(f),
      roadDrop: ease("inout", prog(f, rel("loud", 1.0), rel("loud", 2.2))) * (1 - ease("inout", prog(f, B("payoff").startFrame, B("payoff").startFrame + sec(1.2)))),
      scroll: scroll[i],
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
  const Z_CH = DIMS.Z_CHAIN;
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
  /** Loud: the ring plus the place of the second, denser ring (phase 2) side by side: both rings in frame. */
  const TWO_RINGS: Vec3[] = [...HUB_RING, ...ring(AX + 54, AY, 23.5, -14, 16), ...ring(AX + 54, AY, 23.5, 2, 16)];
  /** The freewheel -> freehub view: the hub from the side, axle horizontal: shell, ring, body and the cassette on it. */
  const AXIS_SIDE: Vec3[] = [mm(AX - 60, AY - 75, -40), mm(AX + 60, AY + 75, -40), mm(AX - 60, AY - 75, 170), mm(AX + 60, AY + 75, 170)];
  /** The rear derailleur and a little of the cassette: the teaser's dive. */
  const RD_ZONE: Vec3[] = [mm(TENSION_POS[0] - 55, TENSION_POS[1] - 45, Z_CH - 20), mm(TENSION_POS[0] + 55, TENSION_POS[1] + 45, Z_CH + 20), mm(GUIDE_POS[0] - 45, GUIDE_POS[1] + 35, Z_CH - 20), mm(GUIDE_POS[0] + 45, GUIDE_POS[1] - 35, Z_CH + 20)];

  const shots: Shot[] = [
    // hook: wide three-quarter, then a slow push towards the rear hub; it arrives just after the title card slams in
    { at: 0, move: 0, pts: bikeShot(BIKE_POINTS), az: -34, el: 15, hold: 0, fill: 0.95 },
    { at: B("hook-title").startFrame + sec(0.15), move: 4.5, pts: bikeShot(HOOK_END), az: -22, el: 12, fill: 0.95 },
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
    // buzz: pull back from the hub to the whole rear wheel
    { at: c.buNearly - sec(0.25), move: 5.3, pts: bikeShot(REAR_WHEEL_POINTS), az: -22, el: 12, fill: 0.97 },
    // loud: front view, both rings in frame
    { at: c.loMore + sec(0.85), move: 3.3, pts: bikeShot(TWO_RINGS), az: -6, el: 6, fill: 0.95, top: 0.23, bottom: 0.67 },
    // engagement: the axis view of one ring
    { at: rel("engagement", 3.0), move: 2.8, pts: bikeShot(HUB_RING), az: -16, el: 9, fill: 0.92, top: 0.23, bottom: 0.67 },
    // freewheel: round to the side: the hub axle horizontal
    { at: rel("freewheel", 1.3), move: 3.4, pts: bikeShot(AXIS_SIDE), az: -64, el: 18, fill: 0.9 },
    // payoff: pull back through the Ghost hub to the whole bike
    { at: rel("payoff", 2.4), move: 4.2, pts: bikeShot(BIKE_POINTS), az: -8, el: 12, fill: 0.9 },
    // teaser: the dive to the rear derailleur; it eases to rest as the brand closer arrives
    { at: B("teaser").startFrame + sec(5.3), move: 4.0, pts: bikeShot(RD_ZONE), az: -30, el: 10, fill: 0.95, top: 0.12, bottom: 0.48, panLead: true },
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
  const calloutAnchor: Ep02Choreo["calloutAnchor"] = (key, f, width, height) => {
    const pose = camera(f, width, height);
    if (key === "ring_edge") {
      // the ratchet ring seen at about 2 o'clock, on its outer wall (the ring is static in its beat)
      const at = toWorld(hubPoint(0.75 + wheelAngle(f) * 0, 22.6, -3.5), f);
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

  return { focus, hwFocus, ticks, noNearFadeFrom, noNearFadeTo, highlights, cards, callouts, frame, camera, cameraOrbit, cameraPlan, calloutAnchor, toWorld };
};
