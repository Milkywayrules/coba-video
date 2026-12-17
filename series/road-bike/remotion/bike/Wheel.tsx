// 700c wheel: 622 mm bead seat, ~25 mm deep black rim with a silver brake track, 25 mm tire (672 mm outer diameter),
// 24 (front) / 28 (rear) 2-cross spokes, silver hub. Parts: tire_*, rim_*, spokes_*, hub_* (see parts.ts).
import React from "react";
import * as THREE from "three";
import { ToonMesh, useBible } from "../../../../shared";
import { BikePart } from "./BikePart";
import { BEAD_R, FRONT_AXLE, FRONT_AXLE_HALF, MM, REAR_AXLE, REAR_AXLE_HALF, RIM_DEPTH, TIRE_R, TIRE_SECTION, Z_CHAIN } from "./dims";
import { ball, cylZ, lathe, merge, tube, world, type V3 } from "./geom";
import { useGeometry } from "./hooks";

export type WheelSide = "front" | "rear";

interface WheelSpec {
  spokes: number;
  /** Hub flange z (mm) on the +Z (drive/right) and -Z sides. */
  flangeRight: number;
  flangeLeft: number;
  axleHalf: number;
}

const SPEC: Record<WheelSide, WheelSpec> = {
  front: { spokes: 24, flangeRight: 30, flangeLeft: -30, axleHalf: FRONT_AXLE_HALF },
  rear: { spokes: 28, flangeRight: -1, flangeLeft: -34, axleHalf: REAR_AXLE_HALF },
};

const FLANGE_R = 22;
const SPOKE_END_R = BEAD_R - RIM_DEPTH + 3;
const SPOKE_R = 1.9;

const rimGeometry = (): THREE.BufferGeometry => {
  const inner = BEAD_R - RIM_DEPTH;
  // closed cross-section (radius, z): 25 mm deep alloy rim, ~20.6 mm wide
  const body = lathe(
    [
      [inner, -7],
      [inner, 7],
      [inner + 9, 10.3],
      [BEAD_R - 2, 10.3],
      [BEAD_R, 8.5],
      [BEAD_R, -8.5],
      [BEAD_R - 2, -10.3],
      [inner + 9, -10.3],
      [inner, -7],
    ],
    96,
  );
  return body;
};

const brakeTrackGeometry = (): THREE.BufferGeometry => {
  const r0 = BEAD_R - RIM_DEPTH + 12;
  const r1 = BEAD_R - 4;
  const ring = (z: number) =>
    lathe(
      [
        [r0, z - 0.3],
        [r1, z - 0.3],
        [r1, z + 0.3],
        [r0, z + 0.3],
        [r0, z - 0.3],
      ],
      96,
    );
  return merge([ring(10.6), ring(-10.6)]);
};

const tireGeometry = (): THREE.BufferGeometry => {
  const g = new THREE.TorusGeometry(BEAD_R + TIRE_SECTION / 2, TIRE_SECTION / 2, 16, 128);
  return world(g);
};

const spokeGeometry = (spec: WheelSpec): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = [];
  const nSide = spec.spokes / 2;
  const cross = ((2 * 360) / nSide) * (Math.PI / 180);
  for (const side of [1, -1] as const) {
    const zf = side === 1 ? spec.flangeRight : spec.flangeLeft;
    for (let i = 0; i < nSide; i++) {
      const th = ((i + (side === 1 ? 0.5 : 0)) / nSide) * Math.PI * 2;
      const lead = i % 2 === 0 ? 1 : -1;
      const tr = th + lead * cross;
      const a: V3 = [FLANGE_R * Math.cos(th), FLANGE_R * Math.sin(th), zf];
      const b: V3 = [SPOKE_END_R * Math.cos(tr), SPOKE_END_R * Math.sin(tr), 0];
      parts.push(tube(a, b, SPOKE_R, SPOKE_R, 5));
    }
  }
  return merge(parts);
};

const hubGeometry = (spec: WheelSpec, side: WheelSide): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = [];
  const zr = spec.flangeRight;
  const zl = spec.flangeLeft;
  parts.push(cylZ(0, 0, -spec.axleHalf - 3.5, spec.axleHalf + 3.5, 4.8, 16)); // axle + quick-release nuts
  parts.push(cylZ(0, 0, zl - 1.5, zr + 1.5, 12.5, 28)); // hub shell
  parts.push(cylZ(0, 0, zl - 1.5, zl + 1.5, FLANGE_R + 2, 36)); // flanges
  parts.push(cylZ(0, 0, zr - 1.5, zr + 1.5, FLANGE_R + 2, 36));
  parts.push(cylZ(0, 0, -spec.axleHalf, -spec.axleHalf + 3.5, 8, 18)); // end nuts
  parts.push(cylZ(0, 0, spec.axleHalf - 3.5, spec.axleHalf, 8, 18));
  parts.push(ball([0, 0, -spec.axleHalf - 3.5], 4.8, 10));
  if (side === "front") parts.push(ball([0, 0, spec.axleHalf + 3.5], 4.8, 10));
  return merge(parts);
};

const freehubGeometry = (): THREE.BufferGeometry => cylZ(0, 0, 0.5, Z_CHAIN + 5, 16.5, 28);

export interface WheelProps {
  side: WheelSide;
  /** Rotation about the axle in radians (CCW seen from +Z; a wheel rolling forward turns clockwise = negative). */
  angle: number;
}

export const Wheel: React.FC<WheelProps> = ({ side, angle }) => {
  const { materials } = useBible();
  const spec = SPEC[side];
  const axle = side === "front" ? FRONT_AXLE : REAR_AXLE;
  const tire = useGeometry(tireGeometry);
  const rim = useGeometry(rimGeometry);
  const track = useGeometry(brakeTrackGeometry);
  const spokes = useGeometry(() => spokeGeometry(spec), [side]);
  const hub = useGeometry(() => hubGeometry(spec, side), [side]);
  const freehub = useGeometry(freehubGeometry);
  const id = <T extends string>(base: string) => `${base}_${side}` as T;

  return (
    <group position={[axle[0] * MM, axle[1] * MM, 0]} rotation={[0, 0, angle]}>
      <BikePart id={id("tire")}>
        <ToonMesh geometry={tire} color={materials.rubber_black} outline={0.034} />
      </BikePart>
      <BikePart id={id("rim")}>
        <ToonMesh geometry={rim} color={materials.rim} outline={0.034} />
        <ToonMesh geometry={track} color={materials.brake_track} outline={false} />
      </BikePart>
      <BikePart id={id("spokes")}>
        <ToonMesh geometry={spokes} color={materials.steel_dark} outline={0.012} />
      </BikePart>
      <BikePart id={id("hub")}>
        <ToonMesh geometry={hub} color={materials.alloy_silver} outline={0.016} />
        {side === "rear" ? <ToonMesh geometry={freehub} color={materials.steel_dark} outline={0.016} /> : null}
      </BikePart>
    </group>
  );
};

export const TIRE_OUTER_R = TIRE_R;
