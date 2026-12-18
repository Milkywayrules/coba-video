// Freehub internals (Ep02 "The click"): the numbers and the pure math, no three.js (so scripts and choreography can import it).
// All lengths in mm, in the rear wheel's frame: +Z = drive side, axis of the hub = Z, x = 0 on the axle. Angles in rad, CCW seen from +Z
// (a wheel rolling forward turns clockwise = NEGATIVE; the freehub body drives the ring by turning clockwise).
//
// One common design (Wikipedia "Freewheel"/"Freehub", Sheldon Brown "Freewheels"): the ratchet RING sits in the hub shell with its saw teeth on
// the INSIDE; three spring-loaded PAWLS sit in pockets of the freehub BODY (the part the cassette slides onto) and point at the teeth.
//   driving: body turns clockwise against the ring -> every pawl tip catches the STEEP face of a tooth -> the ring (the wheel) is dragged along;
//   coasting: the ring (wheel) turns clockwise faster than the stopped body -> teeth slide over the pawl tips on the GENTLE slope, push them down,
//             the springs snap them back up behind each tooth: click.
// The three pawls are 120 degrees = 8 tooth pitches apart, so they are IN PHASE: all three sit at the same place in the tooth cycle.
import { HUB_PAWLS, HUB_TEETH } from "./dims";

export { HUB_PAWLS, HUB_TEETH };
/** Tooth pitch (rad): 360 / 24 = 15 degrees = the most slack before a pawl catches (script beat `engagement`). */
export const HUB_PITCH = (Math.PI * 2) / HUB_TEETH;

const deg = (d: number) => (d * Math.PI) / 180;

// --- ratchet ring (lives in the hub shell, turns with the wheel) ------------------------------------------------
export const RING = {
  z0: -11.5,
  z1: -3.5,
  rOut: 22.6,
  /** Valley bottom (where a tooth meets the ring wall). */
  rRoot: 20.6,
  /** Tooth tip (the innermost point). */
  rTip: 17.4,
  /** Share of the pitch taken by the gentle slope; the rest (14%) is the steep face. */
  gentle: 0.86,
} as const;

/** Valley corner k (start of the gentle slope of tooth k, foot of the steep face of tooth k-1) is at angle k * HUB_PITCH in the ring's frame. */
export const rampRadius = (f: number): number => {
  const u = f - Math.floor(f);
  return u < RING.gentle ? RING.rRoot - ((RING.rRoot - RING.rTip) * u) / RING.gentle : RING.rTip + ((RING.rRoot - RING.rTip) * (u - RING.gentle)) / (1 - RING.gentle);
};

// --- freehub body (turns with the cassette) ---------------------------------------------------------------------
export const BODY = {
  /** Splines (the cassette slides on): ridge radius = the plain cylinder of the whole-bike hub (16.5 mm). */
  rRidge: 16.5,
  rGroove: 15.3,
  splines: 10,
  /** Pawl pocket zone (inside the ring), neck, spline zone. */
  zBack: -13,
  zPocket0: -10.7,
  zPocket1: -3.5,
  zNeck1: -0.5,
  rNeck: 11,
  zEnd: 52,
  /** Pocket floor radius. */
  rFloor: 12.6,
} as const;

// --- pawls -------------------------------------------------------------------------------------------------------
/** Pawl frame ("hinge frame"): origin = the hinge pin, x = tangent towards the pawl tip (against the direction the teeth travel when driving), y = radial outwards. */
export const PAWL = {
  /** Radius of the hinge pin. */
  rHinge: 14.8,
  z0: -10.2,
  z1: -4.4,
  pinR: 1.15,
  /** Profile in the hinge frame (a tongue with a hooked tip). */
  profile: [
    [-1.0, -1.0],
    [4.5, -1.0],
    [6.7, 1.2],
    [5.0, 1.15],
    [-1.0, 1.0],
  ] as [number, number][],
  /** The tip corner that touches the steep face. */
  tip: [6.7, 1.2] as [number, number],
  /** Gap between the engaged tip and the steep face (rad), too small to see. */
  tipGap: deg(0.2),
  /** Pocket: behind the hinge / angular width. */
  pocketBehind: deg(4),
} as const;

const rotate = (p: [number, number], a: number): [number, number] => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];

/** Tip position seen from the axle for a pawl rotated by `a` about its hinge: radius, and angle the tip sits BEHIND the hinge (rad). */
export const pawlTipPolar = (a: number): { r: number; behind: number } => {
  const [x, y] = rotate(PAWL.tip, a);
  return { r: Math.hypot(PAWL.rHinge + y, x), behind: Math.atan2(x, PAWL.rHinge + y) };
};

/** Pose 0 = pushed down flat in its pocket; pose 1 = up and engaged (the tip a hair under the valley bottom). */
export const PAWL_ALPHA_DOWN = deg(-9);
/** Hinge angle that puts the tip at the tooth cycle's valley, solved so the engaged tip radius is 0.2 mm under the valley root. */
export const PAWL_ALPHA_UP = (() => {
  let lo = deg(10);
  let hi = deg(80);
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (pawlTipPolar(mid).r < RING.rRoot - 0.2) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
})();
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const pawlAlpha = (pose: number): number => PAWL_ALPHA_DOWN + (PAWL_ALPHA_UP - PAWL_ALPHA_DOWN) * clamp01(pose);
/** Hinge angle (body frame) of pawl j: its engaged tip sits just behind (a hair after) the steep face of tooth 8j in the valley, so pawls 120 degrees apart are in phase. */
export const pawlHingeAngle = (j: number): number => ((Math.PI * 2) / HUB_PAWLS) * j + pawlTipPolar(PAWL_ALPHA_UP).behind + PAWL.tipGap;

/** Radius of the pawl tip for a pose, and the pose that puts the tip at a given radius (monotone: bisection). */
export const pawlTipRadius = (pose: number): number => pawlTipPolar(pawlAlpha(pose)).r;
export const poseForTipRadius = (r: number): number => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (pawlTipRadius(mid) < r) lo = mid;
    else hi = mid;
  }
  return clamp01((lo + hi) / 2);
};

/** Smallest distance (mm, negative = inside a tooth) between the pawl outline at `pose` and the ring's tooth surface, when the pawl's hinge sits at angle `hinge` in the ring's frame. */
export const pawlClearance = (pose: number, hinge: number): number => {
  const a = pawlAlpha(pose);
  const prof = PAWL.profile;
  let min = Infinity;
  for (let i = 0; i < prof.length; i++) {
    const p0 = prof[i];
    const p1 = prof[(i + 1) % prof.length];
    for (let k = 0; k < 8; k++) {
      const [xr, yr] = rotate([p0[0] + ((p1[0] - p0[0]) * k) / 8, p0[1] + ((p1[1] - p0[1]) * k) / 8], a);
      const r = Math.hypot(PAWL.rHinge + yr, xr);
      min = Math.min(min, rampRadius((hinge - Math.atan2(xr, PAWL.rHinge + yr)) / HUB_PITCH) - r);
    }
  }
  return min;
};

/**
 * COASTING pose of a pawl as a pure function of the body's angle relative to the ring, psi = bodyAngle - ringAngle (rad). psi = 0: engaged (driving).
 * While the ring (wheel) outruns the stopped body, psi grows: the tooth's gentle slope pushes the pawl tip down (pose falls), the tip passes the tooth tip
 * and the spring pushes the pawl up as far as the teeth let it: the highest pose whose outline does not touch a tooth (a 0.1 mm margin). The pose jumps
 * back to ~1 within the last 14% of the pitch (the steep face, about 2 degrees) = the snap = the click. All three in-phase pawls have the SAME pose.
 * psi < 0 (the body turning against the ring) never happens: the pawl is locked and drags the ring.
 */
export const coastPawlPose = (psi: number): number => {
  const hinge = pawlHingeAngle(0) + psi;
  for (let p = 1; p > 0; p -= 0.005) if (pawlClearance(p, hinge) >= 0.1) return p;
  return 0;
};

// --- springs ----------------------------------------------------------------------------------------------------
export const SPRING = {
  /** Tangential position (hinge frame x) of the spring under the pawl. */
  x: 3.8,
  coilR: 1.25,
  wireR: 0.4,
  turns: 4.5,
  /** Length of the modelled coil (mm); the mesh is stretched along its axis to the real length of each pose. */
  length: 5,
} as const;

/** Floor of the pocket under the spring, in the hinge frame (y). */
export const springFloorY = (): number => Math.sqrt(BODY.rFloor ** 2 - SPRING.x ** 2) - PAWL.rHinge;
/** The spring's two ends in the hinge frame for a pose: the pocket floor, and the underside of the pawl. */
export const springEnds = (pose: number): { b: [number, number]; t: [number, number]; len: number; tilt: number } => {
  const b: [number, number] = [SPRING.x, springFloorY()];
  const t = rotate([SPRING.x, PAWL.profile[0][1]], pawlAlpha(pose));
  const dx = t[0] - b[0];
  const dy = t[1] - b[1];
  return { b, t, len: Math.hypot(dx, dy), tilt: Math.atan2(-dx, dy) };
};
