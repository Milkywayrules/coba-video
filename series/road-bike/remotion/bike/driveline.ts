// Drivetrain layouts of the reference bike in the bike frame. A layout ("Drive") is a chainring (50T or 34T), a cog of the
// cassette and either a plain taut chain between the two (no derailleur yet: the chain beats before the derailleur beat) or the
// chain routed through the rear derailleur's two jockey wheels, with the cage angle solved so the chain closes on exactly
// CHAIN_LINKS links (Ep01/Ep02 simplified derailleur) or CHAIN_LINKS_RD_DETAIL links (`swing`, Ep03 detailed derailleur: 108, the sizing rule).
// Chain is in world units, in the drivetrain plane (the component adds z).
//
// Only the layouts the episodes use are valid: with the simplified derailleur the cage pivot is fixed, so it only works with the small
// cogs (11T-13T); the detailed one (`swing`) closes on 50x11 .. 50x30 and 34x30 (not 34x11, the 108-link chain is too long for it).
// `getDrive` throws if the chain cannot close.
import { chainLengthLinks, layoutChainPath, type ChainPath, type ChainWheel } from "../../../../shared/chain";
import { MM, pitchRadiusMm } from "../../../../shared/gear";
import { BB, CASSETTE, CHAIN_LINKS, CHAIN_LINKS_RD_DETAIL, JOCKEY_TEETH, REAR_AXLE, RING_BIG, RING_SMALL, Z_CHAIN, Z_RING_SMALL, cogZ, type P2 } from "./dims";

export const COG_SMALLEST = CASSETTE[0];

/** Derailleur geometry in the bike frame (mm): cage pivot (P-knuckle), pivot -> upper jockey, jockey spacing. */
export const RD = {
  /** B-knuckle: where the derailleur bolts to the hanger, behind and below the rear axle. */
  bKnuckle: [REAR_AXLE[0] - 10, REAR_AXLE[1] - 19] as P2,
  /** P-knuckle = cage pivot. */
  pivot: [REAR_AXLE[0] - 20, REAR_AXLE[1] - 49] as P2,
  pivotToGuide: 20,
  guideToTension: 66,
};

// --- slanted parallelogram of the detailed rear derailleur (Bike `rdDetail`, Ep03) ----------------------------------------------------
// Built like a real road derailleur. The B-knuckle bolts to the frame's hanger (behind and below the axle, outboard of the smallest cog) and
// carries the two FIXED pins; the P-knuckle carries the two MOVING pins and the cage pivot; two equal links join them, so the P-knuckle only
// translates (a parallelogram). The four pin axes are one direction, tilted about 38 degrees from vertical towards the spokes (the "slant")
// and about 34 degrees in the side view: the P-knuckle's swing is a circle in the plane square to that axis, which is not a vertical cross plane, so moving
// inboard by one cog pitch also lowers (and moves back) the cage pivot. That is what keeps the guide pulley a nearly constant 5-10 mm below
// the tooth tips of every cog from 11 to 30 with the chain on the 50 ring (numbers from a numeric search against the real chain solver and the 108-link chain; the table is in docs/LESSONS.md round 20). Everything is a
// function of `dz` = sideways offset of the chain plane (mm, <= 0 towards the spokes): the only pose input. The chain is solved on top of the
// pivot it gives (`getDrive`), so the chain path and the pulleys always agree.
type V3m = [number, number, number];
const vSub = (a: V3m, b: V3m): V3m => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vAdd = (a: V3m, b: V3m): V3m => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vScale = (a: V3m, k: number): V3m => [a[0] * k, a[1] * k, a[2] * k];
const vDot = (a: V3m, b: V3m) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a: V3m, b: V3m): V3m => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vUnit = (a: V3m): V3m => vScale(a, 1 / Math.hypot(...a));
const vRot = (r: V3m, a: V3m, t: number): V3m => {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const k = vCross(a, r);
  const d = vDot(a, r) * (1 - c);
  return [r[0] * c + k[0] * s + a[0] * d, r[1] * c + k[1] * s + a[1] * d, r[2] * c + k[2] * s + a[2] * d];
};
const rel = (x: number, y: number, z: number): V3m => [REAR_AXLE[0] + x, REAR_AXLE[1] + y, z];

/** Z (mm) of the cage pivot with the chain on cog 11 (the cage plates sit at Z_CHAIN +- 4.6, the pivot housing outboard of them). */
export const RD_PIVOT_Z = 58;
/** Cage pivot relative to the first P-knuckle pin (mm, bike frame axes): the cage hangs below the pins, a little behind, and INBOARD of them. */
export const RD_CAGE_OFFSET: V3m = [0.5464, -15.7727, -13.1288];
/** Pin axis (unit, bike frame): about 38 degrees from vertical in the rear view, and about 34 degrees in the side view (the upper end leans back, the lower end to the front). */
const LINK_AXIS: V3m = (() => {
  const az = 3.9896;
  const el = 0.7617;
  return vUnit([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]);
})();
/** Link length (pin to pin, mm). */
export const RD_LINK_LEN = 54.0817;
/** First P-knuckle pin on cog 11. */
const LINK_P1_0 = rel(-4.988, -20.7756, RD_PIVOT_Z - RD_CAGE_OFFSET[2]);
/** Frame of the swing circle: u = the sideways (outboard) direction in the plane square to the pin axis, w = square to both. */
const LINK_U: V3m = (() => {
  const k = LINK_AXIS[2];
  return vUnit([-k * LINK_AXIS[0], -k * LINK_AXIS[1], 1 - k * LINK_AXIS[2]]);
})();
const LINK_W = vCross(LINK_AXIS, LINK_U);
const LINK_PSI0 = 1.5993;
/** First link at rest (cog 11), B-knuckle pin 1 -> P-knuckle pin 1. */
const LINK_R0: V3m = vAdd(vScale(LINK_U, RD_LINK_LEN * Math.cos(LINK_PSI0)), vScale(LINK_W, RD_LINK_LEN * Math.sin(LINK_PSI0)));
/** The fixed pin of the first link (on the B-knuckle). */
const LINK_B1 = vSub(LINK_P1_0, LINK_R0);
/** Pin spacing of one knuckle (mm). */
const LINK_SPACING = 24;
/** The link swings by theta about the pin axis; P-knuckle sideways travel = the cage z. The swing at which the chain is on cog 30 (rad). */
const solveLinkTheta = (dz: number): number => {
  const target = LINK_P1_0[2] + dz;
  let lo = 0;
  let hi = Math.PI - LINK_PSI0; // z is monotone (falling) up to the far end of the circle
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (LINK_B1[2] + vRot(LINK_R0, LINK_AXIS, mid)[2] > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
const LINK_THETA_MAX = solveLinkTheta(cogZ(CASSETTE.length - 1) - Z_CHAIN);
/** Offset of the second pin of a knuckle from the first (mm): at an angle that goes 90 deg -/+ half the swing, so the parallelogram stays open over the whole travel. */
const LINK_S: V3m = (() => {
  const r = vUnit(LINK_R0);
  const n = vCross(LINK_AXIS, r);
  const relAngle = Math.PI / 2 + LINK_THETA_MAX / 2;
  const v = vScale(vAdd(vScale(r, Math.cos(relAngle)), vScale(n, Math.sin(relAngle))), LINK_SPACING);
  return v[2] > 0 ? vScale(v, -1) : v; // the second pin is the INBOARD one: pin 1 and the outer link plate face outboard
})();

export interface RdLink {
  /** Link swing from the cog-11 pose (rad). */
  theta: number;
  /** The four pins (bike frame, mm): [B-knuckle pin 1, B-knuckle pin 2, P-knuckle pin 1, P-knuckle pin 2]; pin 1 = the outer (outboard) link. */
  pins: [V3m, V3m, V3m, V3m];
  /** Cage pivot (P-knuckle reference, mm). */
  cage: V3m;
  /** Pin axis (unit), shared by all four pins. */
  axis: V3m;
}

/** Pose of the parallelogram for a sideways offset `dz` (mm, <= 0) of the chain plane. */
export const rdLinkAt = (dz: number): RdLink => {
  const theta = dz >= 0 ? 0 : solveLinkTheta(dz);
  const p1 = vAdd(LINK_B1, vRot(LINK_R0, LINK_AXIS, theta));
  return { theta, pins: [LINK_B1, vAdd(LINK_B1, LINK_S), p1, vAdd(p1, LINK_S)], cage: vAdd(p1, RD_CAGE_OFFSET), axis: LINK_AXIS };
};
/** Cage pivot (mm, side view) for a sideways offset `dz` of the chain plane. */
export const rdPivotAt = (dz: number): P2 => {
  const c = rdLinkAt(dz).cage;
  return [c[0], c[1]];
};

export interface DriveSpec {
  /** Chainring the chain runs on: 50 (big) or 34 (small). */
  ring: typeof RING_BIG | typeof RING_SMALL;
  /** Cog the chain runs on (teeth of a cassette cog). */
  cog: (typeof CASSETTE)[number];
  /** Chain routed through the rear derailleur (true) or a plain taut chain (false). */
  rd: boolean;
  /**
   * Detailed derailleur (Bike `rdDetail`): the cage pivot rides the slanted parallelogram (`rdLinkAt`), so it drops and moves with the cog and the
   * chain also closes on the big cogs. Omitted/false = the simplified derailleur with a fixed pivot (Ep01, Ep02: unchanged). Identical to the default on cog 11.
   */
  swing?: boolean;
}

/** The same drive with the parallelogram swing switched on (only means something with a derailleur). */
export const withSwing = (spec: DriveSpec): DriveSpec => (spec.rd && !spec.swing ? { ...spec, swing: true } : spec);

export interface Drive {
  spec: DriveSpec;
  path: ChainPath;
  /** Wheel indices in `path`. */
  ringIdx: number;
  cogIdx: number;
  /** Cage pivot (P-knuckle) in the bike frame (mm): RD.pivot, or with `swing` where the parallelogram carries it for this cog. */
  pivot: P2;
  /** Cage angle (rad, forward from straight down) and jockey positions (mm); only with a derailleur. */
  cageAngle: number;
  guide: P2;
  tension: P2;
  /** Z (mm) of the plane the chain runs in on the chainring and on the cog. */
  ringZ: number;
  cogZ: number;
}

/** Cage angle phi (rad): rotation forward (toward the chainring) from hanging straight down. */
const cageWheels = (ring: number, cog: number, phi: number, pivot: P2 = RD.pivot): { wheels: ChainWheel[]; guide: P2; tension: P2 } => {
  const dx = Math.sin(phi);
  const dy = -Math.cos(phi);
  const guide: P2 = [pivot[0] + RD.pivotToGuide * dx, pivot[1] + RD.pivotToGuide * dy];
  const tension: P2 = [pivot[0] + (RD.pivotToGuide + RD.guideToTension) * dx, pivot[1] + (RD.pivotToGuide + RD.guideToTension) * dy];
  const rJ = pitchRadiusMm(JOCKEY_TEETH) * MM;
  const wheels: ChainWheel[] = [
    { center: [BB[0] * MM, BB[1] * MM], pitchRadius: pitchRadiusMm(ring) * MM, teeth: ring, sense: -1 },
    { center: [tension[0] * MM, tension[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: -1 },
    { center: [guide[0] * MM, guide[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: 1 },
    { center: [REAR_AXLE[0] * MM, REAR_AXLE[1] * MM], pitchRadius: pitchRadiusMm(cog) * MM, teeth: cog, sense: -1 },
  ];
  return { wheels, guide, tension };
};

/**
 * Lowest cage angle the solver searches. The big ring needs no more than -0.4 rad (Ep01-Ep03, unchanged). The small ring on the
 * 108-link chain (Ep04) takes up 16 more teeth of wrap, so the cage swings much further back, as a real one does: about -63 degrees
 * on 34x13. 34x11 and 34x12 still do not close (the small-small corner, past the cage's wrap capacity; riders avoid it).
 */
const CAGE_BACK_LIMIT = { big: -0.4, small: -1.15 };

const solveCage = (ring: number, cog: number, links: number, pivot: P2 = RD.pivot, back: number = CAGE_BACK_LIMIT.big): number => {
  let lo = back; // cage rotated back
  let hi = 1.5; // cage rotated far forward (chain shorter)
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    let len: number;
    try {
      len = chainLengthLinks(cageWheels(ring, cog, mid, pivot).wheels);
    } catch {
      hi = mid; // wheels overlap: treat as "too far forward"
      continue;
    }
    if (len > links) lo = mid;
    else hi = mid;
  }
  const phi = (lo + hi) / 2;
  const len = chainLengthLinks(cageWheels(ring, cog, phi, pivot).wheels);
  if (Math.abs(len - links) > 0.05) throw new Error(`drive ${ring}x${cog} with derailleur: the ${links}-link chain does not close`);
  return phi;
};

const cache = new Map<string, Drive>();

/** Chain layout for a drive spec (memoised). */
export const getDrive = (spec: DriveSpec): Drive => {
  const key = `${spec.ring}x${spec.cog}${spec.rd ? "rd" : ""}${spec.rd && spec.swing ? "s" : ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ringZ = spec.ring === RING_BIG ? Z_CHAIN : Z_RING_SMALL;
  const cogIdx = CASSETTE.indexOf(spec.cog);
  let drive: Drive;
  if (spec.rd) {
    const pivot = spec.swing ? rdPivotAt(cogZ(cogIdx) - Z_CHAIN) : RD.pivot;
    const links = spec.swing ? CHAIN_LINKS_RD_DETAIL : CHAIN_LINKS;
    const phi = solveCage(spec.ring, spec.cog, links, pivot, spec.swing && spec.ring === RING_SMALL ? CAGE_BACK_LIMIT.small : CAGE_BACK_LIMIT.big);
    const laid = cageWheels(spec.ring, spec.cog, phi, pivot);
    drive = {
      spec,
      pivot,
      path: layoutChainPath(laid.wheels, links),
      ringIdx: 0,
      cogIdx: 3,
      cageAngle: phi,
      guide: laid.guide,
      tension: laid.tension,
      ringZ,
      cogZ: cogZ(cogIdx),
    };
  } else {
    const wheels: ChainWheel[] = [
      { center: [BB[0] * MM, BB[1] * MM], pitchRadius: pitchRadiusMm(spec.ring) * MM, teeth: spec.ring, sense: -1 },
      { center: [REAR_AXLE[0] * MM, REAR_AXLE[1] * MM], pitchRadius: pitchRadiusMm(spec.cog) * MM, teeth: spec.cog, sense: -1 },
    ];
    const links = 2 * Math.round(chainLengthLinks(wheels) / 2);
    // A taut chain (no derailleur): the guide/tension entries are only used to place a derailleur that is not drawn yet.
    const base = getDrive({ ring: RING_BIG, cog: COG_SMALLEST, rd: true });
    drive = {
      spec,
      path: layoutChainPath(wheels, links),
      ringIdx: 0,
      cogIdx: 1,
      pivot: base.pivot,
      cageAngle: base.cageAngle,
      guide: base.guide,
      tension: base.tension,
      ringZ,
      cogZ: cogZ(cogIdx),
    };
  }
  cache.set(key, drive);
  return drive;
};

/** Default drive of the reference bike: 50x11 through the derailleur (what the ghost demo shows). */
export const DEFAULT_DRIVE: DriveSpec = { ring: RING_BIG, cog: COG_SMALLEST, rd: true };
const DEFAULT = getDrive(DEFAULT_DRIVE);

export const CAGE_ANGLE = DEFAULT.cageAngle;
export const CHAIN_PATH: ChainPath = DEFAULT.path;
export const GUIDE_POS: P2 = DEFAULT.guide;
export const TENSION_POS: P2 = DEFAULT.tension;

/** Wheel indices in the default (derailleur) chain path. */
export const W_RING = 0;
export const W_TENSION = 1;
export const W_GUIDE = 2;
export const W_COG = 3;
