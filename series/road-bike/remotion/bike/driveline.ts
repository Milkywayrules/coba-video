// Drivetrain layouts of the reference bike in the bike frame. A layout ("Drive") is a chainring (50T or 34T), a cog of the
// cassette and either a plain taut chain between the two (no derailleur yet: the chain beats before the derailleur beat) or the
// chain routed through the rear derailleur's two jockey wheels, with the cage angle solved so the chain closes on exactly
// CHAIN_LINKS_RD links. Chain is in world units, in the drivetrain plane (the component adds z).
//
// Only the layouts the episodes use are valid: with a derailleur the cage geometry is fixed (no b-knuckle travel), so it only
// works with the small cogs (11T-13T); `getDrive` throws if the chain cannot close.
import { chainLengthLinks, layoutChainPath, type ChainPath, type ChainWheel } from "../../../../shared/chain";
import { MM, pitchRadiusMm } from "../../../../shared/gear";
import { BB, CASSETTE, CHAIN_LINKS, JOCKEY_TEETH, REAR_AXLE, RING_BIG, RING_SMALL, Z_CHAIN, Z_RING_SMALL, cogZ, type P2 } from "./dims";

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

export interface DriveSpec {
  /** Chainring the chain runs on: 50 (big) or 34 (small). */
  ring: typeof RING_BIG | typeof RING_SMALL;
  /** Cog the chain runs on (teeth of a cassette cog). */
  cog: (typeof CASSETTE)[number];
  /** Chain routed through the rear derailleur (true) or a plain taut chain (false). */
  rd: boolean;
}

export interface Drive {
  spec: DriveSpec;
  path: ChainPath;
  /** Wheel indices in `path`. */
  ringIdx: number;
  cogIdx: number;
  /** Cage angle (rad, forward from straight down) and jockey positions (mm); only with a derailleur. */
  cageAngle: number;
  guide: P2;
  tension: P2;
  /** Z (mm) of the plane the chain runs in on the chainring and on the cog. */
  ringZ: number;
  cogZ: number;
}

/** Cage angle phi (rad): rotation forward (toward the chainring) from hanging straight down. */
const cageWheels = (ring: number, cog: number, phi: number): { wheels: ChainWheel[]; guide: P2; tension: P2 } => {
  const dx = Math.sin(phi);
  const dy = -Math.cos(phi);
  const guide: P2 = [RD.pivot[0] + RD.pivotToGuide * dx, RD.pivot[1] + RD.pivotToGuide * dy];
  const tension: P2 = [RD.pivot[0] + (RD.pivotToGuide + RD.guideToTension) * dx, RD.pivot[1] + (RD.pivotToGuide + RD.guideToTension) * dy];
  const rJ = pitchRadiusMm(JOCKEY_TEETH) * MM;
  const wheels: ChainWheel[] = [
    { center: [BB[0] * MM, BB[1] * MM], pitchRadius: pitchRadiusMm(ring) * MM, teeth: ring, sense: -1 },
    { center: [tension[0] * MM, tension[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: -1 },
    { center: [guide[0] * MM, guide[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: 1 },
    { center: [REAR_AXLE[0] * MM, REAR_AXLE[1] * MM], pitchRadius: pitchRadiusMm(cog) * MM, teeth: cog, sense: -1 },
  ];
  return { wheels, guide, tension };
};

const solveCage = (ring: number, cog: number, links: number): number => {
  let lo = -0.4; // cage rotated back
  let hi = 1.5; // cage rotated far forward (chain shorter)
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    let len: number;
    try {
      len = chainLengthLinks(cageWheels(ring, cog, mid).wheels);
    } catch {
      hi = mid; // wheels overlap: treat as "too far forward"
      continue;
    }
    if (len > links) lo = mid;
    else hi = mid;
  }
  const phi = (lo + hi) / 2;
  const len = chainLengthLinks(cageWheels(ring, cog, phi).wheels);
  if (Math.abs(len - links) > 0.05) throw new Error(`drive ${ring}x${cog} with derailleur: the ${links}-link chain does not close`);
  return phi;
};

const cache = new Map<string, Drive>();

/** Chain layout for a drive spec (memoised). */
export const getDrive = (spec: DriveSpec): Drive => {
  const key = `${spec.ring}x${spec.cog}${spec.rd ? "rd" : ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ringZ = spec.ring === RING_BIG ? Z_CHAIN : Z_RING_SMALL;
  const cogIdx = CASSETTE.indexOf(spec.cog);
  let drive: Drive;
  if (spec.rd) {
    const phi = solveCage(spec.ring, spec.cog, CHAIN_LINKS);
    const laid = cageWheels(spec.ring, spec.cog, phi);
    drive = {
      spec,
      path: layoutChainPath(laid.wheels, CHAIN_LINKS),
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
