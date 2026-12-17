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
