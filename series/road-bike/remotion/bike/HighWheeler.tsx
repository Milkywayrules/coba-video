// High-wheeler (penny-farthing): the "first pedal bikes" of the problem-push beat, a simple historical bike that is NOT the reference road bike.
// Very large front wheel with the cranks + pedals on its hub, small rear wheel, one curved backbone tube, saddle on the backbone just behind the
// head, a fork that reaches over the front tyre, a plain handlebar. Toon style, bible materials (dark metal, black tyres, no brand, no text).
//
// Frame (mm, then world units like the reference bike): +X = direction of travel, +Y up from the road, +Z drive side. Origin: on the road,
// straight below the FRONT axle. `frontRadius` (tyre outer radius, mm) is animated by the scene: the front wheel grows from a normal bike
// wheel to a giant one, and the fork / backbone / saddle / bar follow it (geometry is rebuilt per radius, so it is a pure function of the props).
// Parts (own ids, see parts.ts HW_PART_TAGS): hw_wheel_front, hw_wheel_rear, hw_backbone, hw_fork, hw_saddle, hw_handlebar, hw_cranks.
import React from "react";
import * as THREE from "three";
import { ContactShadow, FocusProvider, FocusPart, ToonMesh, useBible, usePartVisual, type FocusProviderProps, type Vec3 } from "../../../../shared";
import { HW_PART_TAGS, type HwPartId } from "./parts";
import { SpokesBlur } from "./Wheel";
import { MM } from "./dims";
import { ball, cylZ, lathe, merge, roundBox, slot, sweep, tube, world, type V3 } from "./geom";
import { createCrankArmGeometry } from "../../../../shared";
import { useGeometry } from "./hooks";

/** Normal bike wheel (700c: tyre outer radius, mm) and the giant wheel the gag grows to. */
export const HW_R_NORMAL = 336;
export const HW_R_GIANT = 700;
/** Small rear wheel: tyre outer radius, mm. */
export const HW_R_REAR = 190;
const CRANK = 165;

/** Distance from the front axle back to the rear axle, mm (a longer wheelbase for a bigger wheel). */
export const hwWheelbase = (R: number): number => 1000 + 0.35 * (R - HW_R_NORMAL);
/** The head: where the fork, the backbone and the stem meet, above the front tyre (mm, x behind the axle, y above the tyre top). */
const headOf = (R: number): [number, number] => [-0.12 * R, 2 * R + 52];
const FORK_Z = 56;
const TUBE_RADIUS_FRONT = (R: number) => 13 + 0.02 * R;

// --- geometry builders (mm in, world units out) -----------------------------------------------------------------------
const tireGeo = (R: number, rt: number) => () => {
  const g = new THREE.TorusGeometry(R - rt, rt, 14, R > 500 ? 144 : 120);
  return world(g);
};
const rimGeo = (R: number, rt: number, depth: number) => () => {
  const outer = R - 1.6 * rt;
  const inner = outer - depth;
  return lathe(
    [
      [inner, -9],
      [outer, -9],
      [outer, 9],
      [inner, 9],
      [inner, -9],
    ],
    R > 500 ? 120 : 96,
  );
};
const hubGeo = (R: number, flangeZ: number, flangeR: number, axleHalf: number) => () =>
  merge([
    cylZ(0, 0, -axleHalf, axleHalf, 6, 16), // axle
    cylZ(0, 0, -flangeZ, flangeZ, 21, 28), // hub shell
    cylZ(0, 0, flangeZ - 3, flangeZ + 3, flangeR, 36), // flanges
    cylZ(0, 0, -flangeZ - 3, -flangeZ + 3, flangeR, 36),
    cylZ(0, 0, axleHalf - 5, axleHalf, 10, 16), // end nuts
    cylZ(0, 0, -axleHalf, -axleHalf + 5, 10, 16),
  ]);
const spokesGeo = (R: number, rt: number, perSide: number, flangeZ: number, flangeR: number, r: number) => () => {
  const inner = R - 1.6 * rt - 18 + 3;
  const parts: THREE.BufferGeometry[] = [];
  const lace = 0.55; // radians a spoke leans from radial: a simple tangent lacing
  for (const side of [1, -1] as const) {
    for (let i = 0; i < perSide; i++) {
      const th = ((i + (side === 1 ? 0.5 : 0)) / perSide) * Math.PI * 2;
      const lead = i % 2 === 0 ? 1 : -1;
      const tr = th + lead * lace * (flangeR / inner) * 2.2;
      const a: V3 = [flangeR * Math.cos(th), flangeR * Math.sin(th), side * flangeZ];
      const b: V3 = [inner * Math.cos(tr), inner * Math.sin(tr), 0];
      parts.push(tube(a, b, r, r, 5));
    }
  }
  return merge(parts);
};

/** Backbone centre line, from the head back and down to the fork of the small rear wheel (mm). `s` = 0..1. */
const backbonePoint = (R: number, s: number): [number, number] => {
  const [hx, hy] = headOf(R);
  const L = hwWheelbase(R);
  const end: [number, number] = [-L + 34, HW_R_REAR + 175];
  const x = hx - 14 - (hx - 14 - end[0]) * s;
  const y = hy - 8 - (hy - 8 - end[1]) * (0.2 * s + 0.8 * s * s);
  return [x, y];
};
const backboneGeo = (R: number) => () => {
  const pts: V3[] = [];
  for (let k = 0; k <= 8; k++) {
    const [x, y] = backbonePoint(R, k / 8);
    pts.push([x, y, 0]);
  }
  return sweep(pts, (t) => 31 - 11 * t, { radial: 14, samples: 70 });
};
const forkGeo = (R: number) => () => {
  const [hx, hy] = headOf(R);
  const L = hwWheelbase(R);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1] as const) {
    parts.push(tube([0, R, s * FORK_Z], [hx, hy, s * FORK_Z], 14, 12, 12)); // front fork blades: axle -> crown, past the tyre top
    parts.push(tube([0, R, s * FORK_Z], [0, R, s * (FORK_Z + 20)], 12, 12, 12)); // dropout boss
  }
  parts.push(cylZ(hx, hy, -FORK_Z, FORK_Z, 13, 16)); // crown over the tyre
  parts.push(tube([hx, hy, 0], [hx + 4, hy + 62, 0], 20, 17, 14)); // head / steerer
  // the small rear wheel's fork: two blades from the end of the backbone down to its axle
  const e = backbonePoint(R, 1);
  for (const s of [1, -1] as const) parts.push(tube([e[0], e[1] - 6, 0], [-L, HW_R_REAR, s * 38], 11, 9, 12));
  parts.push(ball([e[0], e[1] - 4, 0], 17, 12));
  parts.push(cylZ(-L, HW_R_REAR, -50, 50, 4.2, 14)); // rear axle
  return merge(parts);
};
const handlebarGeo = (R: number) => () => {
  const [hx, hy] = headOf(R);
  const y = hy + 74;
  const pts: V3[] = [
    [hx - 55, y - 4, -330],
    [hx - 30, y, -255],
    [hx + 6, y + 6, -130],
    [hx + 12, y + 8, 0],
    [hx + 6, y + 6, 130],
    [hx - 30, y, 255],
    [hx - 55, y - 4, 330],
  ];
  return merge([sweep(pts, 11.5, { radial: 12, samples: 90 }), tube([hx + 4, hy + 54, 0], [hx + 12, y, 0], 17, 17, 14)]);
};
const gripsGeo = (R: number) => () => {
  const [hx, hy] = headOf(R);
  const y = hy + 74;
  return merge([
    tube([hx - 52, y - 4, -300], [hx - 55, y - 4, -336], 15, 15, 14),
    tube([hx - 52, y - 4, 300], [hx - 55, y - 4, 336], 15, 15, 14),
  ]);
};
const saddleGeo = (R: number) => () => {
  const s = 0.17;
  const [x, y] = backbonePoint(R, s);
  const [x2, y2] = backbonePoint(R, s + 0.02);
  const ang = Math.atan2(y - y2, x - x2); // forward direction of the backbone at the saddle
  const g = roundBox([0, 0, 0], [250, 34, 150], 14, 0, 3);
  g.rotateZ(ang);
  g.translate(x * MM, (y + 38) * MM, 0);
  return g;
};
const saddleSpringGeo = (R: number) => () => {
  const s = 0.17;
  const [x, y] = backbonePoint(R, s);
  return tube([x, y, 0], [x, y + 28, 0], 8, 8, 10);
};
const crankArmGeo = (z0: number) => () => {
  const g = createCrankArmGeometry(CRANK, 19, 11, 10);
  g.translate(0, 0, z0 * MM);
  return g;
};
const pedalAxleGeo = (s: 1 | -1) => () => cylZ(0, 0, s * 80, s * 128, 5, 14);
const pedalBodyGeo = (s: 1 | -1) => () => {
  const z0 = s === 1 ? 84 : -148;
  const z1 = z0 + 64;
  return merge([slot([-26, 0], [26, 0], 11, z0, z1), roundBox([0, 12.5, (z0 + z1) / 2], [60, 5, 52], 2, 0, 2)]);
};

const TireShadow: React.FC<{ size: [number, number] }> = ({ size }) => {
  const v = usePartVisual();
  return <ContactShadow size={size} opacity={0.5 * v.solid} />;
};

export interface HighWheelerProps extends Omit<FocusProviderProps, "children"> {
  /** Front tyre outer radius, mm (HW_R_NORMAL .. HW_R_GIANT). */
  frontRadius: number;
  /** Front wheel angle (rad, a wheel rolling forward turns clockwise = negative). The cranks turn with it (they are fixed to the hub). */
  roll: number;
  /** Small rear wheel angle (rad). */
  rearRoll: number;
  /** Angle (rad) each wheel turns during one frame: above ~0.09 the rear spokes are drawn as a smear. */
  rearBlur?: number;
  frontBlur?: number;
}

/** The whole high-wheeler (origin: on the road below the front axle). */
export const HighWheeler: React.FC<HighWheelerProps> = ({ frontRadius, roll, rearRoll, rearBlur = 0, frontBlur = 0, ...focus }) => {
  const { materials, look } = useBible();
  const R = Math.round(frontRadius * 2) / 2;
  const rt = 12 + 0.014 * R;
  const L = hwWheelbase(R);
  const flangeR = 44 + 0.012 * R;
  const tire = useGeometry(tireGeo(R, rt), [R]);
  const rim = useGeometry(rimGeo(R, rt, 17), [R]);
  const hub = useGeometry(hubGeo(R, 36, flangeR, 96), [R]);
  const spokes = useGeometry(spokesGeo(R, rt, 24, 36, flangeR, 2.4 + 0.0016 * R), [R]);
  const rtR = 9;
  const tireR = useGeometry(tireGeo(HW_R_REAR, rtR), []);
  const rimR = useGeometry(rimGeo(HW_R_REAR, rtR, 14), []);
  const hubR = useGeometry(hubGeo(HW_R_REAR, 28, 30, 55), []);
  const spokesR = useGeometry(spokesGeo(HW_R_REAR, rtR, 8, 28, 30, 2), []);
  const backbone = useGeometry(backboneGeo(R), [R]);
  const fork = useGeometry(forkGeo(R), [R]);
  const bar = useGeometry(handlebarGeo(R), [R]);
  const grips = useGeometry(gripsGeo(R), [R]);
  const saddle = useGeometry(saddleGeo(R), [R]);
  const spring = useGeometry(saddleSpringGeo(R), [R]);
  const crankR = useGeometry(crankArmGeo(72), []);
  const crankL = useGeometry(crankArmGeo(-82), []);
  const axleR = useGeometry(pedalAxleGeo(1), []);
  const axleL = useGeometry(pedalAxleGeo(-1), []);
  const bodyR = useGeometry(pedalBodyGeo(1), []);
  const bodyL = useGeometry(pedalBodyGeo(-1), []);

  const tag = (id: HwPartId) => HW_PART_TAGS[id];
  const pedalAt = (ang: number): [number, number] => [CRANK * Math.cos(ang) * MM, CRANK * Math.sin(ang) * MM];
  // the cranks sit on the hub: they turn with the front wheel (one pedal turn = one wheel turn); the pedals stay level
  const crankAngle = roll - 0.9;
  const pr = pedalAt(crankAngle);
  const pl = pedalAt(crankAngle + Math.PI);
  const frontY = R * MM;
  const smear = Math.abs(rearBlur) > 0.09;
  const smearF = Math.abs(frontBlur) > 0.09;

  return (
    <FocusProvider {...focus}>
      <FocusPart id="hw_wheel_front" tags={tag("hw_wheel_front")}>
        <group position={[0, frontY, 0]}>
          <group rotation={[0, 0, roll]}>
            <ToonMesh geometry={tire} color={materials.rubber_black} outline={0.04} rimScale={look.tire_rim_scale} rimStart={look.tire_rim_start} />
            <ToonMesh geometry={rim} color={materials.steel_mid} metal={0.8} outline={0.034} />
            {smearF ? (
              <SpokesBlur geometry={spokes} blur={frontBlur} color={materials.steel_mid} />
            ) : (
              <ToonMesh geometry={spokes} color={materials.steel_mid} metal={0.9} outline={0.014} thin />
            )}
            <ToonMesh geometry={hub} color={materials.alloy_silver} metal={1} outline={0.016} />
          </group>
          <group position={[0, -frontY, 0]}>
            <TireShadow size={[3.4, 1.05]} />
          </group>
        </group>
      </FocusPart>
      <FocusPart id="hw_wheel_rear" tags={tag("hw_wheel_rear")}>
        <group position={[-L * MM, HW_R_REAR * MM, 0]}>
          <group rotation={[0, 0, rearRoll]}>
            <ToonMesh geometry={tireR} color={materials.rubber_black} outline={0.034} rimScale={look.tire_rim_scale} rimStart={look.tire_rim_start} />
            <ToonMesh geometry={rimR} color={materials.steel_mid} metal={0.8} outline={0.03} />
            {smear ? (
              <SpokesBlur geometry={spokesR} blur={rearBlur} color={materials.steel_mid} />
            ) : (
              <ToonMesh geometry={spokesR} color={materials.steel_mid} metal={0.9} outline={0.014} thin />
            )}
            <ToonMesh geometry={hubR} color={materials.alloy_silver} metal={1} outline={0.016} />
          </group>
          <group position={[0, -HW_R_REAR * MM, 0]}>
            <TireShadow size={[2.2, 0.8]} />
          </group>
        </group>
      </FocusPart>
      <FocusPart id="hw_backbone" tags={tag("hw_backbone")}>
        <ToonMesh geometry={backbone} color={materials.steel_dark} metal={0.5} outline={0.026} />
      </FocusPart>
      <FocusPart id="hw_fork" tags={tag("hw_fork")}>
        <ToonMesh geometry={fork} color={materials.steel_dark} metal={0.5} outline={0.022} />
      </FocusPart>
      <FocusPart id="hw_saddle" tags={tag("hw_saddle")}>
        <ToonMesh geometry={saddle} color={materials.saddle_black} outline={0.024} />
        <ToonMesh geometry={spring} color={materials.steel_mid} metal={1} outline={0.012} />
      </FocusPart>
      <FocusPart id="hw_handlebar" tags={tag("hw_handlebar")}>
        <ToonMesh geometry={bar} color={materials.anodized_black} outline={0.02} />
        <ToonMesh geometry={grips} color={materials.bar_tape} outline={0.016} />
      </FocusPart>
      <FocusPart id="hw_cranks" tags={tag("hw_cranks")}>
        <group position={[0, frontY, 0]}>
          <group rotation={[0, 0, crankAngle]}>
            <ToonMesh geometry={crankR} color={materials.anodized_black} extrusionAxis="z" castShadow={false} />
          </group>
          <group rotation={[0, 0, crankAngle + Math.PI]}>
            <ToonMesh geometry={crankL} color={materials.anodized_black} extrusionAxis="z" castShadow={false} />
          </group>
          <group position={[pr[0], pr[1], 0]}>
            <ToonMesh geometry={axleR} color={materials.steel_mid} metal={1} outline={0.014} castShadow={false} />
            <ToonMesh geometry={bodyR} color={materials.rubber_black} castShadow={false} />
          </group>
          <group position={[pl[0], pl[1], 0]}>
            <ToonMesh geometry={axleL} color={materials.steel_mid} metal={1} outline={0.014} castShadow={false} />
            <ToonMesh geometry={bodyL} color={materials.rubber_black} castShadow={false} />
          </group>
        </group>
      </FocusPart>
    </FocusProvider>
  );
};

/** World-space points (units) that frame the high-wheeler: both tyres, the bar and the saddle, for a camera fit. `at` = where its front-axle ground point is. */
export const highWheelerPoints = (frontRadius: number, at: Vec3 = [0, 0, 0]): Vec3[] => {
  const R = frontRadius;
  const L = hwWheelbase(R);
  const pts: Vec3[] = [];
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    pts.push([R * Math.cos(a), R + R * Math.sin(a), 0]);
    pts.push([-L + HW_R_REAR * Math.cos(a), HW_R_REAR + HW_R_REAR * Math.sin(a), 0]);
  }
  const [hx, hy] = headOf(R);
  pts.push([hx - 60, hy + 100, 320], [hx - 60, hy + 100, -320]);
  return pts.map((p) => [at[0] + p[0] * MM, at[1] + p[1] * MM, at[2] + p[2] * MM] as Vec3);
};
