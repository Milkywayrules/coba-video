// Frame (bible frame_paint, plain shapes, thin pinstripe on the down tube, no text/logos) and fork with 45 mm rake.
// Parts: top_tube, down_tube, seat_tube, head_tube, seat_stays, chain_stays, bb_shell, fork.
import React from "react";
import * as THREE from "three";
import { ToonMesh, useBible } from "../../../../shared";
import { BikePart } from "./BikePart";
import {
  BB,
  BB_SHELL_HALF,
  FORK_BLADE_Z_CROWN,
  FORK_RAKE,
  FRONT_AXLE_HALF,
  HEAD_T_BOTTOM,
  HEAD_T_TOP,
  REAR_AXLE,
  REAR_STAY_Z,
  STEER_FWD,
  seatPoint,
  steerPoint,
} from "./dims";
import { ball, cylZ, merge, sweep, tube, world, type V3 } from "./geom";
import { useGeometry } from "./hooks";

/** Clear-coat gloss of the paint: a fraction of the polished-metal look (sky reflection band + specular band). */
const PAINT_GLOSS = 0.4;

const v3 = (p: [number, number], z = 0): V3 => [p[0], p[1], z];

export const SEAT_TUBE_TOP_T = 545;
export const TOP_TUBE_SEAT = seatPoint(525);
export const TOP_TUBE_HEAD = steerPoint(490);
export const DOWN_TUBE_HEAD = steerPoint(415);
export const SEAT_STAY_TOP_T = 495;
export const FORK_CROWN_T = HEAD_T_BOTTOM - 10;

const topTube = () => tube(v3(TOP_TUBE_SEAT), v3(TOP_TUBE_HEAD), 16.5, 18, 20);
const downTube = () => tube(v3(BB), v3(DOWN_TUBE_HEAD), 21, 22.5, 22);
const seatTube = () => tube(v3(BB), v3(seatPoint(SEAT_TUBE_TOP_T)), 16.5, 16, 20);
const headTube = () =>
  merge([
    tube(v3(steerPoint(HEAD_T_BOTTOM)), v3(steerPoint(HEAD_T_TOP)), 25, 25, 28),
    tube(v3(steerPoint(HEAD_T_BOTTOM - 1)), v3(steerPoint(HEAD_T_BOTTOM + 13)), 27.5, 25, 28),
    tube(v3(steerPoint(HEAD_T_TOP - 13)), v3(steerPoint(HEAD_T_TOP + 1)), 25, 27.5, 28),
  ]);
const bbShell = () => cylZ(BB[0], BB[1], -BB_SHELL_HALF, BB_SHELL_HALF, 21, 32);

const seatStays = () => {
  const top = seatPoint(SEAT_STAY_TOP_T);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    parts.push(tube([top[0], top[1], 12 * s], [REAR_AXLE[0], REAR_AXLE[1], REAR_STAY_Z * s], 7.4, 6.6, 12));
  }
  // seat-stay bridge where the rear brake caliper bolts on (position shared with Brakes.tsx)
  parts.push(tube([SEAT_BRIDGE[0], SEAT_BRIDGE[1], -SEAT_BRIDGE_Z], [SEAT_BRIDGE[0], SEAT_BRIDGE[1], SEAT_BRIDGE_Z], 6, 6, 12));
  parts.push(tube([top[0] - 3, top[1] + 4, -14], [top[0] - 3, top[1] + 4, 14], 9, 9, 14)); // seat cluster
  return merge(parts);
};

/** Rear brake bridge: on the seat-stay line at the height where the caliper pivots. */
const stayLineAt = (y: number): { x: number; z: number } => {
  const top = seatPoint(SEAT_STAY_TOP_T);
  const f = (top[1] - y) / (top[1] - REAR_AXLE[1]);
  return { x: top[0] + (REAR_AXLE[0] - top[0]) * f, z: 12 + (REAR_STAY_Z - 12) * f };
};
const bridge = stayLineAt(646);
export const SEAT_BRIDGE: [number, number] = [bridge.x, 646];
export const SEAT_BRIDGE_Z = bridge.z;

const chainStays = () => {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    parts.push(tube([BB[0], BB[1], 26 * s], [REAR_AXLE[0], REAR_AXLE[1], REAR_STAY_Z * s], 10.5, 7.8, 14));
    // dropout plate
    parts.push(cylZ(REAR_AXLE[0], REAR_AXLE[1], REAR_STAY_Z * s - 3.2, REAR_STAY_Z * s + 3.2, 13, 20));
  }
  // chain-stay bridge near the bottom bracket
  parts.push(tube([-88, BB[1] + 15.4, -34], [-88, BB[1] + 15.4, 34], 6.5, 6.5, 12));
  return merge(parts);
};

const pinstripe = () => {
  // A thin partial shell on the camera-side (+Z) face of the down tube, a hair proud of the tube (21 mm radius at the
  // bottom bracket end, 22.5 mm at the head tube end). CylinderGeometry: theta = 0 points +Z.
  const a = new THREE.Vector3(BB[0], BB[1], 0);
  const b = new THREE.Vector3(...v3(DOWN_TUBE_HEAD));
  const len = a.distanceTo(b);
  const f0 = 0.11;
  const f1 = 0.89;
  const rAt = (f: number) => 21 + 1.5 * f + 0.5;
  const g = new THREE.CylinderGeometry(rAt(f1), rAt(f0), len * (f1 - f0), 16, 1, true, -0.11, 0.22);
  const dir = b.clone().sub(a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  const mid = a.clone().lerp(b, (f0 + f1) / 2);
  g.translate(mid.x, mid.y, mid.z);
  return world(g);
};

const forkGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  const crown = steerPoint(FORK_CROWN_T);
  // blades: straight along the steering axis, then curving forward to the axle (45 mm rake)
  const tCrown = FORK_CROWN_T;
  for (const s of [1, -1]) {
    const pts: V3[] = [];
    const steps = [tCrown, 300, 230, 170, 120, 80, 45, 18, 0];
    for (const t of steps) {
      const f = t >= 170 ? 0 : 1 - (t / 170) * (t / 170) * (3 - 2 * (t / 170));
      const off = FORK_RAKE * f;
      const p = steerPoint(t);
      const z = FRONT_AXLE_HALF - (FRONT_AXLE_HALF - FORK_BLADE_Z_CROWN) * (t / tCrown);
      pts.push([p[0] + STEER_FWD[0] * off, p[1] + STEER_FWD[1] * off, z * s]);
    }
    parts.push(sweep(pts, (t) => 13 - 4.8 * t, { radial: 14, samples: 60 }));
    parts.push(ball(pts[pts.length - 1], 9.2, 10));
  }
  // crown: arch across the blades + race around the steering axis
  const c: V3 = v3(crown);
  parts.push(tube([c[0], c[1], -FORK_BLADE_Z_CROWN], [c[0], c[1], FORK_BLADE_Z_CROWN], 15.5, 15.5, 20));
  parts.push(tube(v3(steerPoint(FORK_CROWN_T - 4)), v3(steerPoint(FORK_CROWN_T + 10)), 22, 25, 28));
  return merge(parts);
};

export const Frameset: React.FC = () => {
  const { materials } = useBible();
  const gTop = useGeometry(topTube);
  const gDown = useGeometry(downTube);
  const gSeat = useGeometry(seatTube);
  const gHead = useGeometry(headTube);
  const gBB = useGeometry(bbShell);
  const gSeatStays = useGeometry(seatStays);
  const gChainStays = useGeometry(chainStays);
  const gFork = useGeometry(forkGeometry);
  const gStripe = useGeometry(pinstripe);
  const paint = materials.frame_paint;
  return (
    <>
      <BikePart id="top_tube">
        <ToonMesh geometry={gTop} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="down_tube">
        <ToonMesh geometry={gDown} color={paint} metal={PAINT_GLOSS} />
        <ToonMesh geometry={gStripe} color={materials.frame_decal} outline={false} castShadow={false} />
      </BikePart>
      <BikePart id="seat_tube">
        <ToonMesh geometry={gSeat} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="head_tube">
        <ToonMesh geometry={gHead} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="bb_shell">
        <ToonMesh geometry={gBB} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="seat_stays">
        <ToonMesh geometry={gSeatStays} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="chain_stays">
        <ToonMesh geometry={gChainStays} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
      <BikePart id="fork">
        <ToonMesh geometry={gFork} color={paint} metal={PAINT_GLOSS} />
      </BikePart>
    </>
  );
};

