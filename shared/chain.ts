// Chain path maths in world units (1 unit = 100 mm) for a chain running around any number of toothed wheels
// (chainring, cog, derailleur jockey wheels), in the plane of the drivetrain.
//
// The chain is a closed path: for every wheel an arc (the chain wraps the wheel's pitch circle), then a straight run to
// the next wheel. Each wheel has a `sense` (+1 = chain travels counter-clockwise around it, -1 = clockwise, seen from +Z).
// A point on the chain is addressed by a link coordinate u in [0, links). Rollers sit at u = i + u0 (mod links), so
// advancing u0 by 1 moves the chain one pitch. Every wheel is phase-locked to u0 (see wheelAngle) so each roller always
// sits exactly in a tooth seat of every wheel it touches.
import * as THREE from "three";
import { CHAIN_PITCH_MM, MM, pitchRadiusMm } from "./gear";

export interface ChainWheel {
  center: [number, number];
  /** Pitch-circle radius in world units. */
  pitchRadius: number;
  teeth: number;
  /** +1 = chain runs counter-clockwise around this wheel, -1 = clockwise (seen from +Z). */
  sense: 1 | -1;
}

type ArcSeg = { kind: "arc"; u0: number; u1: number; wheel: number; phi0: number };
type LineSeg = { kind: "line"; u0: number; u1: number; from: [number, number]; to: [number, number] };

export interface ChainPath {
  /** Even number of links (chain length in pitches). */
  links: number;
  wheels: ChainWheel[];
  segs: (ArcSeg | LineSeg)[];
  /** Start link coordinate and arrival polar angle of the arc on each wheel. */
  arcStart: number[];
  arcPhi0: number[];
  /** Factor the straight runs were stretched by so the path closes on exactly `links` (1 = exact). */
  stretch: number;
}

const TAU = Math.PI * 2;
const PITCH_WORLD = CHAIN_PITCH_MM * MM;
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Directed tangent from wheel a to wheel b such that the chain leaves a and arrives at b travelling in each wheel's sense. */
const tangent = (a: ChainWheel, b: ChainWheel): { dir: [number, number]; from: [number, number]; to: [number, number]; len: number } => {
  const dx = b.center[0] - a.center[0];
  const dy = b.center[1] - a.center[1];
  const D2 = dx * dx + dy * dy;
  const k = b.sense * b.pitchRadius - a.sense * a.pitchRadius;
  const L2 = D2 - k * k;
  if (L2 <= 0) throw new Error("chain wheels overlap: no tangent");
  const L = Math.sqrt(L2);
  const tx = (L * dx + k * dy) / D2;
  const ty = (-k * dx + L * dy) / D2;
  // tangent point on a wheel with sense s: c + s * r * (t_y, -t_x)
  const from: [number, number] = [a.center[0] + a.sense * a.pitchRadius * ty, a.center[1] - a.sense * a.pitchRadius * tx];
  const to: [number, number] = [b.center[0] + b.sense * b.pitchRadius * ty, b.center[1] - b.sense * b.pitchRadius * tx];
  return { dir: [tx, ty], from, to, len: L };
};

interface RawPath {
  tangents: ReturnType<typeof tangent>[];
  sweeps: number[];
  arcUnits: number[];
  lineUnits: number[];
}

const rawPath = (wheels: ChainWheel[]): RawPath => {
  const n = wheels.length;
  const tangents = wheels.map((w, i) => tangent(w, wheels[(i + 1) % n]));
  const sweeps: number[] = [];
  const arcUnits: number[] = [];
  for (let i = 0; i < n; i++) {
    const tin = tangents[(i - 1 + n) % n].dir;
    const tout = tangents[i].dir;
    const ain = Math.atan2(tin[1], tin[0]);
    const aout = Math.atan2(tout[1], tout[0]);
    const sweep = mod(wheels[i].sense * (aout - ain), TAU);
    sweeps.push(sweep);
    arcUnits.push(sweep / (TAU / wheels[i].teeth));
  }
  const lineUnits = tangents.map((t) => t.len / PITCH_WORLD);
  return { tangents, sweeps, arcUnits, lineUnits };
};

/** Path length in link units (1 link = 12.7 mm) of the chain around `wheels` with no stretching. Monotonic helper for solvers. */
export const chainLengthLinks = (wheels: ChainWheel[]): number => {
  const r = rawPath(wheels);
  return r.arcUnits.reduce((s, x) => s + x, 0) + r.lineUnits.reduce((s, x) => s + x, 0);
};

/**
 * Lay a chain with `links` links (even) around `wheels` (in chain travel order). Straight runs are stretched by the
 * tiny factor that closes the path exactly; use `chainLengthLinks` + a solver on a wheel position (e.g. derailleur cage
 * angle) to make that factor 1.
 */
export const layoutChainPath = (wheels: ChainWheel[], links: number): ChainPath => {
  const n = wheels.length;
  const raw = rawPath(wheels);
  const arcTotal = raw.arcUnits.reduce((s, x) => s + x, 0);
  const lineTotal = raw.lineUnits.reduce((s, x) => s + x, 0);
  const stretch = (links - arcTotal) / lineTotal;
  const segs: (ArcSeg | LineSeg)[] = [];
  const arcStart: number[] = [];
  const arcPhi0: number[] = [];
  let u = 0;
  for (let i = 0; i < n; i++) {
    const tin = raw.tangents[(i - 1 + n) % n];
    const phi0 = Math.atan2(tin.to[1] - wheels[i].center[1], tin.to[0] - wheels[i].center[0]);
    arcStart.push(u);
    arcPhi0.push(phi0);
    segs.push({ kind: "arc", u0: u, u1: u + raw.arcUnits[i], wheel: i, phi0 });
    u += raw.arcUnits[i];
    const t = raw.tangents[i];
    const len = raw.lineUnits[i] * stretch;
    segs.push({ kind: "line", u0: u, u1: u + len, from: t.from, to: t.to });
    u += len;
  }
  return { links, wheels, segs, arcStart, arcPhi0, stretch };
};

/** Roller position (world units, drivetrain plane) at link coordinate u. */
export const chainPoint = (path: ChainPath, uIn: number): [number, number] => {
  const u = mod(uIn, path.links);
  for (const s of path.segs) {
    if (u < s.u0 || u >= s.u1) continue;
    if (s.kind === "line") {
      const t = (u - s.u0) / (s.u1 - s.u0);
      return [s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t];
    }
    const w = path.wheels[s.wheel];
    const a = s.phi0 + w.sense * (u - s.u0) * (TAU / w.teeth);
    return [w.center[0] + w.pitchRadius * Math.cos(a), w.center[1] + w.pitchRadius * Math.sin(a)];
  }
  const last = path.segs[path.segs.length - 1];
  return last.kind === "line" ? last.to : [0, 0];
};

/**
 * Rotation (radians about +Z) of wheel `i` when the chain has advanced u0 link units. Gear meshes from gear.ts have a
 * roller-seat valley at local angle 0, so this angle puts a valley under every roller on that wheel.
 */
export const wheelAngle = (path: ChainPath, i: number, u0: number): number => {
  const w = path.wheels[i];
  return path.arcPhi0[i] + w.sense * (u0 - path.arcStart[i]) * (TAU / w.teeth);
};

/** Is link `u` currently wrapped around wheel i? (for tests) */
export const wheelWrap = (path: ChainPath, i: number): [number, number] => {
  const arc = path.segs.find((s) => s.kind === "arc" && s.wheel === i) as ArcSeg;
  return [arc.u0, arc.u1];
};

export const pitchRadiusWorld = (teeth: number): number => pitchRadiusMm(teeth) * MM;

/** Convenience: two-wheel chain (ring on the right at +X, cog on the left), as in a drivetrain diagram. */
export const layoutChain = (ringTeeth: number, cogTeeth: number, chainstayMm = 410, links?: number): ChainPath => {
  const wheels: ChainWheel[] = [
    { center: [(chainstayMm / 2) * MM, 0], pitchRadius: pitchRadiusWorld(ringTeeth), teeth: ringTeeth, sense: -1 },
    { center: [(-chainstayMm / 2) * MM, 0], pitchRadius: pitchRadiusWorld(cogTeeth), teeth: cogTeeth, sense: -1 },
  ];
  const n = links ?? 2 * Math.round(chainLengthLinks(wheels) / 2);
  return layoutChainPath(wheels, n);
};

/** Ring (wheel 0) and cog (wheel 1) angles of a `layoutChain` two-wheel chain. */
export const gearAngles = (path: ChainPath, u0: number): { ring: number; cog: number } => ({
  ring: wheelAngle(path, 0, u0),
  cog: wheelAngle(path, 1, u0),
});

/** Re-exported for callers that want to place points on the path in 3D. */
export const chainPoint3 = (path: ChainPath, u: number, z = 0): THREE.Vector3 => {
  const [x, y] = chainPoint(path, u);
  return new THREE.Vector3(x, y, z);
};
