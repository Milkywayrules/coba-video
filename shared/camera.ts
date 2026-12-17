// Deterministic camera helpers. The same pose function drives the 3D camera and the 2D overlays (callouts),
// so a label can point at a 3D spot with no drift.
import * as THREE from "three";

export type Vec3 = [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view in degrees. */
  fov: number;
}

export interface OrbitParams {
  target: Vec3;
  /** Degrees around Y. 0 = camera on +Z looking back at the target (drive side of a bike facing +X). */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  distance: number;
  fov?: number;
}

export const orbitPose = ({ target, azimuth, elevation, distance, fov = 30 }: OrbitParams): CameraPose => {
  const az = (azimuth * Math.PI) / 180;
  const el = (elevation * Math.PI) / 180;
  return {
    position: [
      target[0] + distance * Math.sin(az) * Math.cos(el),
      target[1] + distance * Math.sin(el),
      target[2] + distance * Math.cos(az) * Math.cos(el),
    ],
    target,
    fov,
  };
};

/** Project a world point to pixel coordinates (origin top-left) as the render camera would see it. */
export const projectToScreen = (world: Vec3, pose: CameraPose, width: number, height: number): [number, number] => {
  const cam = new THREE.PerspectiveCamera(pose.fov, width / height, 0.5, 300);
  cam.position.set(...pose.position);
  cam.lookAt(...pose.target);
  cam.updateMatrixWorld(true);
  const v = new THREE.Vector3(...world).project(cam);
  return [(v.x * 0.5 + 0.5) * width, (-v.y * 0.5 + 0.5) * height];
};

/** Pixel radius of a world-space sphere/circle of radius `worldRadius` centred at `center` (for sizing Callout markers). */
export const projectedRadius = (center: Vec3, worldRadius: number, pose: CameraPose, width: number, height: number): number => {
  const cam = new THREE.PerspectiveCamera(pose.fov, width / height, 0.5, 300);
  cam.position.set(...pose.position);
  cam.lookAt(...pose.target);
  cam.updateMatrixWorld(true);
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const c = new THREE.Vector3(...center);
  const a = c.clone().project(cam);
  const b = c.clone().addScaledVector(right, worldRadius).project(cam);
  return Math.abs((b.x - a.x) * 0.5 * width);
};

export interface PixelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The stage zone of the bible `safe_zones` as a pixel rectangle: full width minus side margins, stage_zone of the height. */
export const stageRect = (
  safe: { stage_zone: [number, number]; side_margin: number },
  width: number,
  height: number,
): PixelRect => ({
  x0: safe.side_margin * width,
  x1: width * (1 - safe.side_margin),
  y0: safe.stage_zone[0] * height,
  y1: safe.stage_zone[1] * height,
});

export interface FitOrbitParams {
  /** Subject: world points whose projected bounding box must fit inside `rect` (e.g. sampled extremes of the object). */
  points: Vec3[];
  azimuth: number;
  elevation: number;
  fov?: number;
  rect: PixelRect;
  width: number;
  height: number;
  /** 1 = subject touches the rect, 0.95 = 5% air. Default 1. */
  fill?: number;
}

/**
 * Find the orbit target + distance so that `points` fill (and stay inside) `rect` at the given azimuth/elevation.
 * Pure and deterministic, so it can be evaluated per frame; this is how the subject is kept in the bible stage zone.
 */
export const fitOrbit = ({ points, azimuth, elevation, fov = 30, rect, width, height, fill = 1 }: FitOrbitParams): OrbitParams => {
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const p of points) {
    lo.min(new THREE.Vector3(...p));
    hi.max(new THREE.Vector3(...p));
  }
  const target = lo.clone().add(hi).multiplyScalar(0.5);
  const radius = lo.distanceTo(hi) / 2;
  let distance = Math.max(radius * 3, 10);
  const rw = (rect.x1 - rect.x0) * fill;
  const rh = (rect.y1 - rect.y0) * fill;
  const rcx = (rect.x0 + rect.x1) / 2;
  const rcy = (rect.y0 + rect.y1) / 2;
  const cam = new THREE.PerspectiveCamera(fov, width / height, 0.5, 300);
  const v = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (let it = 0; it < 14; it++) {
    const pose = orbitPose({ target: [target.x, target.y, target.z], azimuth, elevation, distance, fov });
    cam.position.set(...pose.position);
    cam.lookAt(...pose.target);
    cam.updateMatrixWorld(true);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of points) {
      v.set(...p).project(cam);
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    const scale = Math.max((x1 - x0) / rw, (y1 - y0) / rh);
    const pxPerUnit = height / (2 * distance * Math.tan((fov * Math.PI) / 360));
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    up.setFromMatrixColumn(cam.matrixWorld, 1);
    target.addScaledVector(right, -(rcx - (x0 + x1) / 2) / pxPerUnit);
    target.addScaledVector(up, (rcy - (y0 + y1) / 2) / pxPerUnit);
    distance *= scale;
  }
  return { target: [target.x, target.y, target.z], azimuth, elevation, distance, fov };
};

/** Linear blend of two orbit descriptions (target, azimuth, elevation, distance, fov). */
export const lerpOrbit = (a: OrbitParams, b: OrbitParams, t: number): OrbitParams => ({
  target: [a.target[0] + (b.target[0] - a.target[0]) * t, a.target[1] + (b.target[1] - a.target[1]) * t, a.target[2] + (b.target[2] - a.target[2]) * t],
  azimuth: a.azimuth + (b.azimuth - a.azimuth) * t,
  elevation: a.elevation + (b.elevation - a.elevation) * t,
  distance: a.distance + (b.distance - a.distance) * t,
  fov: (a.fov ?? 30) + ((b.fov ?? 30) - (a.fov ?? 30)) * t,
});

/** Screen-space bounding box (px) of world points: use it to assert a subject stays inside the safe zones. */
export const projectedBounds = (points: Vec3[], pose: CameraPose, width: number, height: number): PixelRect => {
  const r: PixelRect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of points) {
    const [x, y] = projectToScreen(p, pose, width, height);
    r.x0 = Math.min(r.x0, x);
    r.x1 = Math.max(r.x1, x);
    r.y0 = Math.min(r.y0, y);
    r.y1 = Math.max(r.y1, y);
  }
  return r;
};
