// 700c wheel: 622 mm bead seat, ~25 mm deep black rim with a silver brake track, 25 mm tire (672 mm outer diameter),
// 24 (front) / 28 (rear) 2-cross spokes, silver hub. Parts: tire_*, rim_*, spokes_*, hub_* (see parts.ts).
import React from "react";
import * as THREE from "three";
import { Alpha, ContactShadow, ToonMesh, useBible, usePartVisual } from "../../../../shared";
import { BikePart, useWheelMotion } from "./BikePart";
import { BEAD_R, FRONT_AXLE, FRONT_AXLE_HALF, MM, REAR_AXLE, REAR_AXLE_HALF, RIM_DEPTH, TIRE_R, TIRE_SECTION, Z_CHAIN } from "./dims";
import { ball, cylZ, lathe, merge, tube, world, type V3 } from "./geom";
import { RearFreehub, type FreehubSpec } from "./Freehub";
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
const SPOKE_R = 2.3;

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

/** Motion blur: the spokes at several angles across the frame's travel, each a little transparent (a Ghost wheel gets fainter copies: they add up). */
export const SpokesBlur: React.FC<{ geometry: THREE.BufferGeometry; blur: number; color: string }> = ({ geometry, blur, color }) => {
  const v = usePartVisual();
  const amount = v.solid >= v.ghost ? 0.42 : 0.15;
  return (
    <>
      {[0, 1, 2, 3].map((j) => (
        <Alpha key={j} amount={amount}>
          <group rotation={[0, 0, (j / 3 - 0.5) * Math.min(1.1, Math.abs(blur)) * Math.sign(blur)]}>
            <ToonMesh geometry={geometry} color={color} outline={false} castShadow={false} thin />
          </group>
        </Alpha>
      ))}
    </>
  );
};

/** The contact shadow of one tire: as strong as the tire is solid, fading while the wheel is dropping in. */
const TireShadow: React.FC<{ lift: number }> = ({ lift }) => {
  const v = usePartVisual();
  return <ContactShadow size={[3.4, 1.05]} opacity={0.5 * v.solid * Math.max(0, 1 - Math.max(0, lift) / 2.5)} />;
};

export interface WheelProps {
  side: WheelSide;
  /** Rotation about the axle in radians (CCW seen from +Z; a wheel rolling forward turns clockwise = negative). */
  angle: number;
  /** Angle (rad) the wheel turns during one frame. Above ~0.1 the spokes are drawn as a smear (motion blur): otherwise a fast wheel strobes. */
  blur?: number;
  /** Rear wheel only: also draw the freehub internals (hub_shell_rear, ratchet_ring, freehub_body, pawls, pawl_springs, cog_fixed; see Freehub.tsx). Their Focus states decide what is seen. */
  freehub?: FreehubSpec;
  /** Absolute angle (rad) of the freehub body / cassette (default: turns with the wheel). Only used with `freehub`. */
  bodyAngle?: number;
}

export const Wheel: React.FC<WheelProps> = ({ side, angle, blur = 0, freehub, bodyAngle }) => {
  const { materials, look } = useBible();
  const spec = SPEC[side];
  const axle = side === "front" ? FRONT_AXLE : REAR_AXLE;
  const tire = useGeometry(tireGeometry);
  const rim = useGeometry(rimGeometry);
  const track = useGeometry(brakeTrackGeometry);
  const spokes = useGeometry(() => spokeGeometry(spec), [side]);
  const hub = useGeometry(() => hubGeometry(spec, side), [side]);
  const freehubBody = useGeometry(freehubGeometry);
  const id = <T extends string>(base: string) => `${base}_${side}` as T;
  const mo = useWheelMotion(side);

  // Outer group: where the wheel is (drop-in offset, inflating wheel scaled about its axle). Inner group: the spin.
  return (
    <group position={[axle[0] * MM + (mo?.dx ?? 0), axle[1] * MM + (mo?.dy ?? 0), mo?.dz ?? 0]} scale={mo?.scale ?? 1}>
      <group rotation={[0, 0, angle]}>
        <BikePart id={id("tire")} motion={false}>
          <ToonMesh geometry={tire} color={materials.rubber_black} outline={0.034} rimScale={look.tire_rim_scale} rimStart={look.tire_rim_start} />
          {/* soft contact shadow where the tire meets the road: counter-rotated (the spin must not turn it) and pinned to the road level */}
          <group rotation={[0, 0, -angle]} position={[0, (-(axle[1] * MM + (mo?.dy ?? 0)) + 0) / (mo?.scale ?? 1), 0]}>
            <TireShadow lift={mo?.dy ?? 0} />
          </group>
        </BikePart>
        <BikePart id={id("rim")} motion={false}>
          <ToonMesh geometry={rim} color={materials.rim} outline={0.034} />
          <ToonMesh geometry={track} color={materials.brake_track} metal={0.8} outline={false} />
        </BikePart>
        <BikePart id={id("spokes")} motion={false}>
          {Math.abs(blur) > 0.09 ? (
            <SpokesBlur geometry={spokes} blur={blur} color={materials.steel_mid} />
          ) : (
            <ToonMesh geometry={spokes} color={materials.steel_mid} metal={0.9} outline={0.014} thin />
          )}
        </BikePart>
        <BikePart id={id("hub")} motion={false}>
          <ToonMesh geometry={hub} color={materials.alloy_silver} metal={1} outline={0.016} />
          {side === "rear" ? <ToonMesh geometry={freehubBody} color={materials.steel_dark} metal={0.8} outline={0.016} /> : null}
        </BikePart>
        {side === "rear" && freehub ? <RearFreehub spec={freehub} bodyRel={(bodyAngle ?? angle) - angle} wheelAngle={angle} /> : null}
      </group>
    </group>
  );
};

export const TIRE_OUTER_R = TIRE_R;
