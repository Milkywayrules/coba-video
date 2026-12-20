// World-space anchors (units, bike frame) for pointing Callouts at parts, and point sets that describe the subject for
// camera fitting (shared/camera.ts fitOrbit): the whole bike, or only the drivetrain (the Isolate shot).
import type { Vec3 } from "../../../../shared/camera";
import {
  BAR_CLAMP,
  BAR_WIDTH,
  cogZ,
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
import { FRONT_CALIPER } from "./Brakes";
import { GUIDE_POS, TENSION_POS, rdLinkAt } from "./driveline";
import { RD_CABLE_ENTRY } from "./RearDerailleur";
import type { GroupId, PartId } from "./parts";

const w = (x: number, y: number, z = 0): Vec3 => [x * MM, y * MM, z * MM];

export interface PartAnchor {
  /** Point on / in the part (world units). */
  at: Vec3;
  /** Rough radius of the part as seen from the side (world units), e.g. to size a Callout marker. */
  radius: number;
}

/** Anchors keyed by part id, group, or a named spot on a part (e.g. jockey_wheels). */
export const PART_ANCHORS: Partial<Record<PartId | GroupId | "jockey_wheels" | "rd_cable_entry", PartAnchor>> = {
  chainring_big: { at: w(BB[0], BB[1], Z_CHAIN), radius: 1.08 },
  chainring_small: { at: w(BB[0], BB[1], 38.5), radius: 0.74 },
  cassette: { at: w(REAR_AXLE[0], REAR_AXLE[1], 30), radius: 0.66 },
  derailleur_rear: { at: w((TENSION_POS[0] + GUIDE_POS[0]) / 2, (TENSION_POS[1] + GUIDE_POS[1]) / 2, Z_CHAIN), radius: 0.62 },
  // Ep03 detailed derailleur (positions with the chain on cog 11; the parts move with the cog, ask rdLinkAt for the others)
  guide_pulley: { at: w(GUIDE_POS[0], GUIDE_POS[1], Z_CHAIN + 8), radius: 0.28 },
  tension_pulley: { at: w(TENSION_POS[0], TENSION_POS[1], Z_CHAIN + 8), radius: 0.28 },
  rd_cage: { at: w((TENSION_POS[0] + GUIDE_POS[0]) / 2, (TENSION_POS[1] + GUIDE_POS[1]) / 2, Z_CHAIN + 7), radius: 0.5 },
  rd_parallelogram: { at: w((rdLinkAt(0).pins[0][0] + rdLinkAt(0).pins[3][0]) / 2, (rdLinkAt(0).pins[0][1] + rdLinkAt(0).pins[3][1]) / 2, (rdLinkAt(0).pins[0][2] + rdLinkAt(0).pins[3][2]) / 2), radius: 0.4 },
  rd_knuckles: { at: w(REAR_AXLE[0] - 38, REAR_AXLE[1] - 13, 70), radius: 0.3 },
  rd_springs: { at: w(rdLinkAt(0).cage[0], rdLinkAt(0).cage[1], rdLinkAt(0).cage[2] + 4), radius: 0.3 },
  limit_screws: { at: w(REAR_AXLE[0] - 50, REAR_AXLE[1] - 5, 30), radius: 0.2 },
  shifter_right: { at: w(BAR_CLAMP[0] + 120, BAR_CLAMP[1] - 60, BAR_WIDTH / 2), radius: 0.25 },
  /** Where the shift cable ends on the derailleur (the barrel adjuster tip): route cable_shift's last point here. */
  rd_cable_entry: { at: w(RD_CABLE_ENTRY[0], RD_CABLE_ENTRY[1], RD_CABLE_ENTRY[2]), radius: 0.1 },
  derailleur_front: { at: w(-66, BB[1] + 100, Z_CHAIN), radius: 0.4 },
  saddle: { at: w(seatPoint(SADDLE_T)[0], seatPoint(SADDLE_T)[1] + 25, 0), radius: 1.3 },
  handlebar: { at: w(BAR_CLAMP[0] + 40, BAR_CLAMP[1] - 30, BAR_WIDTH / 2), radius: 0.9 },
  head_tube: { at: w(steerPoint(HEAD_T_TOP - 70)[0], steerPoint(HEAD_T_TOP - 70)[1], 0), radius: 0.7 },
  wheel_front: { at: w(FRONT_AXLE[0], FRONT_AXLE[1], 0), radius: TIRE_R * MM },
  wheel_rear: { at: w(REAR_AXLE[0], REAR_AXLE[1], 0), radius: TIRE_R * MM },
  hub_rear: { at: w(REAR_AXLE[0], REAR_AXLE[1], 0), radius: 0.34 },
  hub_front: { at: w(FRONT_AXLE[0], FRONT_AXLE[1], 0), radius: 0.34 },
  /** A point on the rear wheel's spokes, up and ahead of the hub. */
  spokes_rear: { at: w(REAR_AXLE[0] + 150 * Math.cos(0.7), REAR_AXLE[1] + 150 * Math.sin(0.7), 0), radius: 0.3 },
  // Ep02 freehub parts: the hub's centre line (the parts turn, so scenes aim callouts at the hub and let the leader line do the rest)
  hub_shell_rear: { at: w(REAR_AXLE[0], REAR_AXLE[1], -34), radius: 0.3 },
  ratchet_ring: { at: w(REAR_AXLE[0], REAR_AXLE[1], -3.5), radius: 0.24 },
  freehub_body: { at: w(REAR_AXLE[0], REAR_AXLE[1], 20), radius: 0.17 },
  pawls: { at: w(REAR_AXLE[0], REAR_AXLE[1], -4.4), radius: 0.2 },
  pawl_springs: { at: w(REAR_AXLE[0], REAR_AXLE[1], -4.4), radius: 0.2 },
  cog_fixed: { at: w(REAR_AXLE[0], REAR_AXLE[1], 47), radius: 0.36 },
  cog_11: { at: w(REAR_AXLE[0], REAR_AXLE[1], cogZ(0) + 1), radius: 0.3 },
  cog_30: { at: w(REAR_AXLE[0], REAR_AXLE[1], cogZ(10) + 1), radius: 0.7 },
  jockey_wheels: { at: w(GUIDE_POS[0], GUIDE_POS[1], Z_CHAIN + 8), radius: 0.3 },
  brake_front: { at: w(FRONT_CALIPER.pivot[0], FRONT_CALIPER.pivot[1] - 26, 0), radius: 0.45 },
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

/** Rear wheel (tire outline, both sides): subject of the "push in on the rear hub" move. */
export const REAR_WHEEL_POINTS: Vec3[] = [
  ...circle(REAR_AXLE[0], REAR_AXLE[1], TIRE_R, 0, 24),
];

/** Rear hub + cassette + derailleur: the tight macro shots (cassette, derailleur, teaser). */
export const REAR_HUB_POINTS: Vec3[] = [
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 120, 0, 16),
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 120, Z_CHAIN + 10, 16),
];

/** The rear hub's insides (ring, pawls, body): the cutaway close-up of Ep02. */
export const FREEHUB_POINTS: Vec3[] = [
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 26, -14, 16),
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 26, 2, 16),
];

/** Cassette + rear derailleur cage (the derailleur close-up). */
export const CASSETTE_POINTS: Vec3[] = [
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 72, 0, 16),
  ...circle(REAR_AXLE[0], REAR_AXLE[1], 72, Z_CHAIN + 12, 16),
  w(TENSION_POS[0] - 25, TENSION_POS[1] - 30, Z_CHAIN),
  w(TENSION_POS[0] + 40, TENSION_POS[1] - 30, Z_CHAIN),
];

/** Front caliper + the front rim above it (brakes close-up). */
export const FRONT_BRAKE_POINTS: Vec3[] = [
  w(FRONT_CALIPER.pivot[0] - 120, FRONT_CALIPER.pivot[1] + 40, 60),
  w(FRONT_CALIPER.pivot[0] + 120, FRONT_CALIPER.pivot[1] + 40, -60),
  w(FRONT_CALIPER.pivot[0] - 120, FRONT_CALIPER.pivot[1] - 210, 60),
  w(FRONT_CALIPER.pivot[0] + 120, FRONT_CALIPER.pivot[1] - 210, -60),
];
