// Drivetrain layout of the reference bike in the bike frame: chain path around chainring (50T), rear derailleur jockey
// wheels and cog (11T), with the derailleur cage angle solved so the chain closes on exactly CHAIN_LINKS links.
// Chain is in world units, in the drivetrain plane (z = Z_CHAIN is applied by the component).
import { chainLengthLinks, layoutChainPath, type ChainPath, type ChainWheel } from "../../../../shared/chain";
import { MM, pitchRadiusMm } from "../../../../shared/gear";
import { BB, CHAIN_LINKS, JOCKEY_TEETH, REAR_AXLE, RING_BIG, CASSETTE, type P2 } from "./dims";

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

/** Cage angle phi (rad): rotation forward (toward the chainring) from hanging straight down. */
const cageWheels = (phi: number): { wheels: ChainWheel[]; guide: P2; tension: P2 } => {
  const dx = Math.sin(phi);
  const dy = -Math.cos(phi);
  const guide: P2 = [RD.pivot[0] + RD.pivotToGuide * dx, RD.pivot[1] + RD.pivotToGuide * dy];
  const tension: P2 = [RD.pivot[0] + (RD.pivotToGuide + RD.guideToTension) * dx, RD.pivot[1] + (RD.pivotToGuide + RD.guideToTension) * dy];
  const rJ = pitchRadiusMm(JOCKEY_TEETH) * MM;
  const wheels: ChainWheel[] = [
    { center: [BB[0] * MM, BB[1] * MM], pitchRadius: pitchRadiusMm(RING_BIG) * MM, teeth: RING_BIG, sense: -1 },
    { center: [tension[0] * MM, tension[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: -1 },
    { center: [guide[0] * MM, guide[1] * MM], pitchRadius: rJ, teeth: JOCKEY_TEETH, sense: 1 },
    { center: [REAR_AXLE[0] * MM, REAR_AXLE[1] * MM], pitchRadius: pitchRadiusMm(COG_SMALLEST) * MM, teeth: COG_SMALLEST, sense: -1 },
  ];
  return { wheels, guide, tension };
};

const solveCage = (links: number): number => {
  let lo = -0.4; // cage rotated back
  let hi = 1.5; // cage rotated far forward (chain shorter)
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    let len: number;
    try {
      len = chainLengthLinks(cageWheels(mid).wheels);
    } catch {
      len = -Infinity; // wheels overlap: treat as "too far forward"
      hi = mid;
      continue;
    }
    if (len > links) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

export const CAGE_ANGLE = solveCage(CHAIN_LINKS);
const laid = cageWheels(CAGE_ANGLE);

/** Wheel indices in the chain path. */
export const W_RING = 0;
export const W_TENSION = 1;
export const W_GUIDE = 2;
export const W_COG = 3;

export const CHAIN_PATH: ChainPath = layoutChainPath(laid.wheels, CHAIN_LINKS);
export const GUIDE_POS: P2 = laid.guide;
export const TENSION_POS: P2 = laid.tension;
