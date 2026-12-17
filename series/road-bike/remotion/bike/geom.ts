// Geometry helpers for the procedural road bike. Inputs are millimetres in the bike frame; outputs are BufferGeometries
// in world units (1 unit = 100 mm), ready to hand to ToonMesh.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MM, type P2 } from "./dims";

export type V3 = [number, number, number];

const Y = new THREE.Vector3(0, 1, 0);
const vec = (a: V3) => new THREE.Vector3(...a);

/** mm -> world units, in place. */
export const world = <G extends THREE.BufferGeometry>(g: G): G => {
  g.scale(MM, MM, MM);
  return g;
};

/** Merge several geometries (any mix of indexed/non-indexed, already in world units) into one. */
export const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const prepared = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    n.deleteAttribute("uv");
    for (const name of Object.keys(n.attributes)) {
      if (name !== "position" && name !== "normal") n.deleteAttribute(name);
    }
    if (!n.getAttribute("normal")) n.computeVertexNormals();
    return n;
  });
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  if (!merged) throw new Error("merge(): geometries are incompatible");
  return merged;
};

/** Cylinder / cone from a to b (mm), radius r0 at a and r1 at b. */
export const tube = (a: V3, b: V3, r0: number, r1 = r0, segments = 14): THREE.BufferGeometry => {
  const pa = vec(a);
  const pb = vec(b);
  const dir = pb.clone().sub(pa);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, segments, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize()));
  const mid = pa.clone().add(pb).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return world(g);
};

/** Hollow band (ring) from a to b (mm) around the a-b axis: inner radius rIn, outer radius rOut (a clamp around a tube). */
export const band = (a: V3, b: V3, rIn: number, rOut: number, segments = 28): THREE.BufferGeometry => {
  const pa = vec(a);
  const pb = vec(b);
  const dir = pb.clone().sub(pa);
  const h = dir.length() / 2;
  const g = new THREE.LatheGeometry(
    [
      new THREE.Vector2(rIn, -h),
      new THREE.Vector2(rOut, -h),
      new THREE.Vector2(rOut, h),
      new THREE.Vector2(rIn, h),
      new THREE.Vector2(rIn, -h),
    ],
    segments,
  );
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize()));
  const mid = pa.clone().add(pb).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return world(g);
};

export const ball = (c: V3, r: number, segments = 14): THREE.BufferGeometry => {
  const g = new THREE.SphereGeometry(r, segments, Math.max(6, Math.round(segments / 2)));
  g.translate(...c);
  return world(g);
};

/** Cylinder whose axis is Z, spanning z0..z1, centred on (x, y). */
export const cylZ = (x: number, y: number, z0: number, z1: number, r: number, segments = 28): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), segments);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, (z0 + z1) / 2);
  return world(g);
};

export const box = (center: V3, size: V3, rotZ = 0): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(...size);
  g.rotateZ(rotZ);
  g.translate(...center);
  return world(g);
};

export const roundBox = (center: V3, size: V3, radius: number, rotZ = 0, segments = 3): THREE.BufferGeometry => {
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], segments, radius);
  g.rotateZ(rotZ);
  g.translate(...center);
  return world(g);
};

/** Stadium (slot) outline from a to b in the XY plane (mm), radius r, extruded along Z from z0 to z1. */
export const slot = (a: P2, b: P2, r: number, z0: number, z1: number): THREE.BufferGeometry => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.lineTo(len, -r);
  s.absarc(len, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(0, r);
  s.absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.abs(z1 - z0), bevelEnabled: false, curveSegments: 10 });
  g.rotateZ(ang);
  g.translate(a[0], a[1], Math.min(z0, z1));
  return world(g);
};

/** Extrude a closed 2D outline (mm, XY plane) along Z from z0 to z1, optionally with a rounded bevel. */
export const extrude = (outline: P2[] | THREE.Shape, z0: number, z1: number, bevel = 0): THREE.BufferGeometry => {
  const shape = outline instanceof THREE.Shape ? outline : new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const depth = Math.abs(z1 - z0) - 2 * bevel;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  g.translate(0, 0, Math.min(z0, z1) + bevel);
  return world(g);
};

/**
 * Solid of revolution around the Z axis. `profile` = [radius, z] points (mm); the first point is repeated at the end
 * by the caller for a closed cross-section.
 */
export const lathe = (profile: P2[], segments = 72): THREE.BufferGeometry => {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), segments);
  g.rotateX(Math.PI / 2);
  return world(g);
};

export interface SweepOptions {
  radial?: number;
  samples?: number;
  caps?: boolean;
}

/** Tube along a smooth curve through `points` (mm) with a radius that may vary along its length (t = 0..1). */
export const sweep = (points: V3[], radius: number | ((t: number) => number), opts: SweepOptions = {}): THREE.BufferGeometry => {
  const { radial = 12, samples = Math.max(10, points.length * 10), caps = true } = opts;
  const curve = new THREE.CatmullRomCurve3(points.map(vec), false, "centripetal");
  const frames = curve.computeFrenetFrames(samples, false);
  const rad = typeof radius === "number" ? () => radius : radius;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = rad(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = c * N.x + s * B.x;
      const ny = c * N.y + s * B.y;
      const nz = c * N.z + s * B.z;
      pos.push(P.x + r * nx, P.y + r * ny, P.z + r * nz);
      nor.push(nx, ny, nz);
    }
  }
  const ring = radial + 1;
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  if (caps) {
    for (const end of [0, samples]) {
      const base = pos.length / 3;
      curve.getPointAt(end / samples, P);
      const T = frames.tangents[end].clone().multiplyScalar(end === 0 ? -1 : 1);
      pos.push(P.x, P.y, P.z);
      nor.push(T.x, T.y, T.z);
      for (let j = 0; j <= radial; j++) {
        const o = (end * ring + j) * 3;
        pos.push(pos[o], pos[o + 1], pos[o + 2]);
        nor.push(T.x, T.y, T.z);
      }
      for (let j = 0; j < radial; j++) {
        if (end === 0) idx.push(base, base + 2 + j, base + 1 + j);
        else idx.push(base, base + 1 + j, base + 2 + j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return world(g);
};

/** Mirror a point list across the Z = 0 plane. */
export const mirrorZ = (pts: V3[]): V3[] => pts.map(([x, y, z]) => [x, y, -z]);

/** Linear interpolation of two 3D points. */
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Point at distance `d` from a towards b. */
export const toward = (a: P2, b: P2, d: number): P2 => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [a[0] + (dx / l) * d, a[1] + (dy / l) * d];
};

/** Closed smooth outline (centripetal Catmull-Rom through `pts`) as a Shape, for extruding organic shapes. */
export const smoothShape = (pts: P2[], samples = 72): THREE.Shape => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal");
  return new THREE.Shape(curve.getSpacedPoints(samples).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y)));
};

/** Weld vertices and recompute normals: soft shading across bevels (Extrude geometries are faceted by default). */
export const smooth = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-5);
  m.computeVertexNormals();
  g.dispose();
  return m;
};
