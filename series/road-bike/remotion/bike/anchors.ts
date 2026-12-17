// World-space anchors (units, bike frame) for pointing Callouts at parts, and point sets that describe the subject for
// camera fitting (shared/camera.ts fitOrbit): the whole bike, or only the drivetrain (the Isolate shot).
import type { Vec3 } from "../../../../shared/camera";
import {
  BAR_CLAMP,
  BAR_WIDTH,
  BB,
  CRANK_LENGTH,
  FRONT_AXLE,
  MM,
  REAR_AXLE,
  TIRE_R,
  Z_CHAIN,
  seatPoint,
  steerPoint,
  HEAD_T_TOP,
  SADDLE_T,
} from "./dims";
import { GUIDE_POS, TENSION_POS } from "./driveline";
import type { GroupId, PartId } from "./parts";

const w = (x: number, y: number, z = 0): Vec3 => [x * MM, y * MM, z * MM];

export interface PartAnchor {
  /** Point on / in the part (world units). */
  at: Vec3;
  /** Rough radius of the part as seen from the side (world units), e.g. to size a Callout marker. */
  radius: number;
}

export const PART_ANCHORS: Partial<Record<PartId | GroupId, PartAnchor>> = {
  chainring_big: { at: w(BB[0], BB[1], Z_CHAIN), radius: 1.08 },
  chainring_small: { at: w(BB[0], BB[1], 38.5), radius: 0.74 },
  cassette: { at: w(REAR_AXLE[0], REAR_AXLE[1], 30), radius: 0.66 },
  derailleur_rear: { at: w((TENSION_POS[0] + GUIDE_POS[0]) / 2, (TENSION_POS[1] + GUIDE_POS[1]) / 2, Z_CHAIN), radius: 0.62 },
  derailleur_front: { at: w(-66, BB[1] + 100, Z_CHAIN), radius: 0.4 },
  saddle: { at: w(seatPoint(SADDLE_T)[0], seatPoint(SADDLE_T)[1] + 25, 0), radius: 1.3 },
  handlebar: { at: w(BAR_CLAMP[0] + 40, BAR_CLAMP[1] - 30, BAR_WIDTH / 2), radius: 0.9 },
  head_tube: { at: w(steerPoint(HEAD_T_TOP - 70)[0], steerPoint(HEAD_T_TOP - 70)[1], 0), radius: 0.7 },
  wheel_front: { at: w(FRONT_AXLE[0], FRONT_AXLE[1], 0), radius: TIRE_R * MM },
  wheel_rear: { at: w(REAR_AXLE[0], REAR_AXLE[1], 0), radius: TIRE_R * MM },
};

const circle = (cx: number, cy: number, r: number, z: number, n = 20): Vec3[] =>
  Array.from({ length: n }, (_, i) => w(cx + r * Math.cos((i / n) * Math.PI * 2), cy + r * Math.sin((i / n) * Math.PI * 2), z));

/** Extremes of the whole bike: both tires, bars, saddle, pedals. */
export const BIKE_POINTS: Vec3[] = [
  ...circle(FRONT_AXLE[0], FRONT_AXLE[1], TIRE_R, 0, 28),
  ...circle(REAR_AXLE[0], REAR_AXLE[1], TIRE_R, 0, 28),
  w(BAR_CLAMP[0] + 100, BAR_CLAMP[1] + 20, 0),
  w(BAR_CLAMP[0] + 90, BAR_CLAMP[1] - 130, BAR_WIDTH / 2),
  w(BAR_CLAMP[0] + 90, BAR_CLAMP[1] - 130, -BAR_WIDTH / 2),
  w(seatPoint(SADDLE_T)[0] - 140, seatPoint(SADDLE_T)[1] + 40, 0),
  w(seatPoint(SADDLE_T)[0] + 150, seatPoint(SADDLE_T)[1] + 20, 0),
];

/** Extremes of the drivetrain: crank + pedal sweep, 50T ring, cassette + rear derailleur cage. */
export const DRIVETRAIN_POINTS: Vec3[] = [
  ...circle(BB[0], BB[1], CRANK_LENGTH + 30, 70, 24),
  ...circle(BB[0], BB[1], 108, Z_CHAIN, 20),
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 66, Z_CHAIN, 16),
  w(TENSION_POS[0] - 30, TENSION_POS[1] - 28, Z_CHAIN),
  w(TENSION_POS[0] + 30, TENSION_POS[1] - 28, Z_CHAIN),
  w(GUIDE_POS[0] - 30, GUIDE_POS[1], Z_CHAIN),
];
