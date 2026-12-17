// Chain path maths for a two-sprocket drive (chainring + rear cog), in world units (1 unit = 100 mm).
//
// Frame: origin midway between the axles, +X toward the chainring (front of the bike), +Y up.
// The chain runs clockwise seen from +Z (the drive side): top run moves toward the ring.
// A point on the chain is addressed by a link coordinate u in [0, links). Rollers sit at u = i + u0 (mod links),
// so advancing u0 by 1 moves the chain one pitch. Both sprockets are phase-locked to u0 (see gearAngles) so every
// roller always sits exactly in a tooth seat on both sprockets.
import { CHAIN_PITCH_MM, MM, pitchRadiusMm } from "./gear";

export interface ChainLayout {
  ringTeeth: number;
  cogTeeth: number;
  /** Axle-to-axle distance used (mm). Equals the requested chainstay unless the nearest even link count shifts it slightly. */
  chainstayMm: number;
  /** Even number of links (chain length in pitches). */
  links: number;
  /** Pitch radii in world units. */
  r1: number;
  r2: number;
  /** Axle positions in world units. */
  ring: [number, number];
  cog: [number, number];
  alpha: number;
  /** Link units spent on the ring arc, the cog arc, and each straight run. */
  n1: number;
  n2: number;
  s: number;
}

export const layoutChain = (ringTeeth: number, cogTeeth: number, chainstayMm = 410): ChainLayout => {
  const R1 = pitchRadiusMm(ringTeeth);
  const R2 = pitchRadiusMm(cogTeeth);
  const alpha = Math.asin((R1 - R2) / chainstayMm);
  const lengthMm = 2 * chainstayMm * Math.cos(alpha) + R1 * (Math.PI + 2 * alpha) + R2 * (Math.PI - 2 * alpha);
  const links = 2 * Math.round(lengthMm / CHAIN_PITCH_MM / 2);
  const n1 = (Math.PI + 2 * alpha) / ((Math.PI * 2) / ringTeeth);
  const n2 = (Math.PI - 2 * alpha) / ((Math.PI * 2) / cogTeeth);
  const s = (links - n1 - n2) / 2;
  return {
    ringTeeth,
    cogTeeth,
    chainstayMm,
    links,
    r1: R1 * MM,
    r2: R2 * MM,
    ring: [(chainstayMm / 2) * MM, 0],
    cog: [(-chainstayMm / 2) * MM, 0],
    alpha,
    n1,
    n2,
    s,
  };
};

const TAU = Math.PI * 2;

/** Roller position (world units, drivetrain frame) at link coordinate u. */
export const chainPoint = (l: ChainLayout, uIn: number): [number, number] => {
  const u = ((uIn % l.links) + l.links) % l.links;
  const { alpha, r1, r2, ring, cog, s, n1 } = l;
  const nx = -Math.sin(alpha);
  const ny = Math.cos(alpha);
  const p2u: [number, number] = [cog[0] + r2 * nx, cog[1] + r2 * ny]; // cog top tangent point
  const p1u: [number, number] = [ring[0] + r1 * nx, ring[1] + r1 * ny]; // ring top tangent point
  const p1d: [number, number] = [ring[0] + r1 * nx, ring[1] - r1 * ny];
  const p2d: [number, number] = [cog[0] + r2 * nx, cog[1] - r2 * ny];
  if (u < s) {
    const t = u / s;
    return [p2u[0] + (p1u[0] - p2u[0]) * t, p2u[1] + (p1u[1] - p2u[1]) * t];
  }
  if (u < s + n1) {
    const a = Math.PI / 2 + alpha - (u - s) * (TAU / l.ringTeeth);
    return [ring[0] + r1 * Math.cos(a), ring[1] + r1 * Math.sin(a)];
  }
  if (u < 2 * s + n1) {
    const t = (u - s - n1) / s;
    return [p1d[0] + (p2d[0] - p1d[0]) * t, p1d[1] + (p2d[1] - p1d[1]) * t];
  }
  const a = -(Math.PI / 2 + alpha) - (u - 2 * s - n1) * (TAU / l.cogTeeth);
  return [cog[0] + r2 * Math.cos(a), cog[1] + r2 * Math.sin(a)];
};

/**
 * Rotation (radians about +Z) of the chainring and the cog when the chain has advanced u0 link units.
 * Gear meshes from gear.ts have a roller-seat valley at local angle 0, so these angles put a valley under every roller.
 */
export const gearAngles = (l: ChainLayout, u0: number): { ring: number; cog: number } => {
  const ring = Math.PI / 2 + l.alpha + l.s * (TAU / l.ringTeeth) - u0 * (TAU / l.ringTeeth);
  const cog = -(Math.PI / 2 + l.alpha) + (2 * l.s + l.n1) * (TAU / l.cogTeeth) - u0 * (TAU / l.cogTeeth);
  return { ring, cog };
};
