// Reference road bike dimensions (size 54), all in millimetres in the "bike frame":
//   +X = direction of travel, +Y = up from the ground (y = 0), +Z = drive side (the side the camera sees at azimuth 0),
//   x = 0 above the bottom bracket (BB). World units are 1 unit = 100 mm (shared MM).
// Everything else in bike/ derives from these numbers, so proportions stay consistent (gear.ts chain pitch is 12.7 mm).
import { MM } from "../../../../shared/gear";

export type P2 = [number, number];
export { MM };

// --- wheels: 700c, 622 mm bead seat, 25 mm tire -----------------------------------------------------------------
export const BEAD_R = 311;
export const TIRE_SECTION = 25;
/** Tire outer radius: 622 + 2 * 25 = 672 mm outer diameter. */
export const TIRE_R = BEAD_R + TIRE_SECTION;
export const RIM_DEPTH = 25;
export const RIM_WIDTH = 20.6;

// --- geometry ----------------------------------------------------------------------------------------------------
export const CHAINSTAY = 410;
export const WHEELBASE = 985;
export const BB_DROP = 70;
export const HEAD_ANGLE = 73;
export const SEAT_ANGLE = 73.5;
export const FORK_RAKE = 45;
export const FORK_A2C = 370;
export const STACK = 555;
export const HEAD_TUBE = 140;

const rad = (d: number) => (d * Math.PI) / 180;

/** BB height above the ground. */
export const BB: P2 = [0, TIRE_R - BB_DROP];
export const REAR_AXLE: P2 = [-Math.sqrt(CHAINSTAY ** 2 - BB_DROP ** 2), TIRE_R];
export const FRONT_AXLE: P2 = [REAR_AXLE[0] + WHEELBASE, TIRE_R];

/** Steering axis: unit vector pointing up and back, and the perpendicular pointing forward. */
export const STEER_UP: P2 = [-Math.cos(rad(HEAD_ANGLE)), Math.sin(rad(HEAD_ANGLE))];
export const STEER_FWD: P2 = [Math.sin(rad(HEAD_ANGLE)), Math.cos(rad(HEAD_ANGLE))];
/** Foot of the steering axis (where the perpendicular from the front axle meets it). The axle is FORK_RAKE ahead of it. */
export const STEER_FOOT: P2 = [FRONT_AXLE[0] - FORK_RAKE * STEER_FWD[0], FRONT_AXLE[1] - FORK_RAKE * STEER_FWD[1]];
export const steerPoint = (t: number): P2 => [STEER_FOOT[0] + t * STEER_UP[0], STEER_FOOT[1] + t * STEER_UP[1]];
/** Top of the head tube: STACK mm above the BB. */
export const HEAD_T_TOP = (BB[1] + STACK - STEER_FOOT[1]) / STEER_UP[1];
export const HEAD_T_BOTTOM = HEAD_T_TOP - HEAD_TUBE;
/** Reach: horizontal BB -> top of head tube. */
export const REACH = steerPoint(HEAD_T_TOP)[0];

export const SEAT_UP: P2 = [-Math.cos(rad(SEAT_ANGLE)), Math.sin(rad(SEAT_ANGLE))];
export const seatPoint = (t: number): P2 => [BB[0] + t * SEAT_UP[0], BB[1] + t * SEAT_UP[1]];

// --- lateral (Z) layout, mm. Chain plane is Z_CHAIN; everything on the drive side is checked against it. -----------
export const Z_CHAIN = 47;
export const Z_RING_SMALL = 38.5;
export const BB_SHELL_HALF = 34;
export const REAR_STAY_Z = 62;
export const REAR_AXLE_HALF = 65;
export const FRONT_AXLE_HALF = 50;
export const FORK_BLADE_Z_CROWN = 44;

// --- drivetrain --------------------------------------------------------------------------------------------------
export const RING_BIG = 50;
export const RING_SMALL = 34;
export const CASSETTE = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30] as const;
export const COG_PITCH = 4.4;
/** Our reference hub (canon.md, Ep01 teaser): 24 ratchet teeth, 3 pawls 120 degrees apart, all in phase (they engage the same tooth spacing at once). */
export const HUB_TEETH = 24;
export const HUB_PAWLS = 3;
/** Z of cassette cog i (0 = 11T, outermost). */
export const cogZ = (i: number): number => Z_CHAIN - i * COG_PITCH;
export const CRANK_LENGTH = 172.5;
export const CHAIN_LINKS = 102;
/** Chain of the detailed rear derailleur (Ep03, `DriveSpec.swing`): the standard sizing rule, big ring + big cog wrap + 2 links, rounded to an even count (50x30 plain wrap = 104.9 links on this frame -> 108). Ep01/Ep02 keep CHAIN_LINKS. */
export const CHAIN_LINKS_RD_DETAIL = 108;
export const JOCKEY_TEETH = 11;

// --- cockpit -----------------------------------------------------------------------------------------------------
export const STEM_LENGTH = 100;
/** Stem points 6 degrees below perpendicular to the steerer: 17 - 6 = 11 degrees above horizontal. */
export const STEM_ANGLE_DEG = 90 - HEAD_ANGLE - 6;
export const STEM_T = HEAD_T_TOP + 53;
export const BAR_CLAMP: P2 = (() => {
  const s = steerPoint(STEM_T);
  const a = rad(STEM_ANGLE_DEG);
  return [s[0] + STEM_LENGTH * Math.cos(a), s[1] + STEM_LENGTH * Math.sin(a)];
})();
export const BAR_WIDTH = 420;
export const SADDLE_T = 700;

/** Handy: mm point in the bike frame -> world units. */
export const w = (x: number, y: number, z = 0): [number, number, number] => [x * MM, y * MM, z * MM];
