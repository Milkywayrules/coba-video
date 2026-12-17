// Rim brake calipers (silver arms, black pads) front and rear, plus cables. Parts: brake_front, brake_rear, cables.
// Each caliper is built in a wheel-local frame (wheel centre at the origin, +Y toward the caliper pivot, pads touching
// the silver brake track of the rim) and rotated into place.
import React from "react";
import * as THREE from "three";
import { ToonMesh, useBible } from "../../../../shared";
import { BikePart } from "./BikePart";
import {
  BAR_CLAMP,
  FRONT_AXLE,
  HEAD_T_BOTTOM,
  HEAD_T_TOP,
  MM,
  REAR_AXLE,
  STEER_FWD,
  steerPoint,
  type P2,
} from "./dims";
import { FORK_CROWN_T, SEAT_BRIDGE, TOP_TUBE_HEAD, TOP_TUBE_SEAT } from "./Frameset";
import { hoodCableExit } from "./Cockpit";
import { ball, box, merge, roundBox, sweep, tube, type V3 } from "./geom";
import { useGeometry } from "./hooks";

/** Pad contact radius on the rim brake track (mm). */
const PAD_R = 302;

interface CaliperSpec {
  pivot: P2;
  axle: P2;
}

const crownFront = steerPoint(FORK_CROWN_T);
export const FRONT_CALIPER: CaliperSpec = {
  axle: FRONT_AXLE,
  pivot: [crownFront[0] + 22 * STEER_FWD[0], crownFront[1] + 22 * STEER_FWD[1]],
};
export const REAR_CALIPER: CaliperSpec = { axle: REAR_AXLE, pivot: SEAT_BRIDGE };

const lengthOf = (c: CaliperSpec) => Math.hypot(c.pivot[0] - c.axle[0], c.pivot[1] - c.axle[1]);
/** Rotation about Z that turns local +Y into the axle -> pivot direction. */
const angleOf = (c: CaliperSpec) => Math.atan2(-(c.pivot[0] - c.axle[0]), c.pivot[1] - c.axle[1]);

/** The caliper centre (pivot block + cable anchor): stays put when the arms close. */
const caliperBody = (spec: CaliperSpec) => () => {
  const top = lengthOf(spec); // pivot radius from the wheel centre
  return merge([roundBox([0, top, 0], [32, 20, 34], 5, 0, 3), box([0, top + 12, 0], [6, 12, 6])]);
};

/** One arm (side s = +1 / -1): it moves in Z when the brake closes. */
const caliperArm = (spec: CaliperSpec, s: 1 | -1) => () => {
  const top = lengthOf(spec);
  return merge([
    tube([0, top - 4, s * 10], [0, top - 30, s * 26], 5.5, 5.5, 10),
    tube([0, top - 30, s * 26], [0, PAD_R + 6, s * 21.5], 5, 5, 10),
    ball([0, top - 30, s * 26], 5.5, 8),
    box([0, PAD_R + 3, s * 20.5], [34, 11, 4]),
  ]);
};

const caliperPad = (s: 1 | -1) => () => roundBox([0, PAD_R, s * 14.6], [36, 9.5, 7], 1.5, 0, 2);

/** Gap (mm) between each pad and the rim when the brake is fully open. Real rim brakes open ~2 mm; the film exaggerates a little. */
const OPEN_GAP = 5;
const REST_GAP = 2;

// --- cables ---------------------------------------------------------------------------------------------------------
const CABLE_R = 2.1;

const along = (a: P2, b: P2, f: number): P2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

const brakeCableRear = (): V3[] => {
  const s = 1;
  const [cx, cy] = BAR_CLAMP;
  const h = hoodCableExit(s);
  const headSide = steerPoint(HEAD_T_TOP - 34);
  const tt = (f: number): P2 => along(TOP_TUBE_HEAD, TOP_TUBE_SEAT, f);
  const p1 = tt(0.15);
  const p2 = tt(0.55);
  const p3 = tt(0.93);
  return [
    h,
    [cx + 40, cy + 26, 160],
    [cx + 14, cy + 16, 96],
    [cx + 2, cy + 12, 44],
    [headSide[0] + 8, headSide[1] + 34, 24],
    [p1[0], p1[1] + 20.5, 21.5],
    [p2[0], p2[1] + 20, 21.5],
    [p3[0], p3[1] + 19, 21],
    [SEAT_BRIDGE[0] + 4, SEAT_BRIDGE[1] + 24, 21],
    [REAR_CALIPER.pivot[0] - 2, REAR_CALIPER.pivot[1] + 15, 6],
  ].map((p) => p as V3);
};

const brakeCableFront = (): V3[] => {
  const s = -1;
  const [cx, cy] = BAR_CLAMP;
  const h = hoodCableExit(s);
  const front = steerPoint(HEAD_T_BOTTOM + 38);
  const fp = FRONT_CALIPER.pivot;
  return [
    h,
    [cx + 40, cy + 26, -160],
    [cx + 14, cy + 16, -96],
    [cx + 2, cy + 12, -44],
    [front[0] + 40, front[1] + 62, -22],
    [front[0] + 40, front[1] + 22, -9],
    [fp[0] + 12, fp[1] + 12, -2],
    [fp[0] + 4, fp[1] + 16, 0],
  ].map((p) => p as V3);
};

const shiftCable = (s: 1 | -1): V3[] => {
  const [cx, cy] = BAR_CLAMP;
  const h = hoodCableExit(s);
  const h2: V3 = [h[0] + 6, h[1] - 2, h[2] - 8 * s];
  const headSide = steerPoint(HEAD_T_TOP - 80);
  const dt0 = steerPoint(430);
  return [
    h2,
    [cx + 36, cy + 22, s * 150],
    [cx + 12, cy + 12, s * 90],
    [cx + 0, cy + 8, s * 42],
    [headSide[0] + 6, headSide[1] + 18, s * 29],
    [dt0[0] + 8, dt0[1] - 20, s * 29],
    [dt0[0] - 80, dt0[1] - 100, s * 26],
    [dt0[0] - 200, dt0[1] - 220, s * 25],
    [dt0[0] - 300, dt0[1] - 310, s * 24],
    [dt0[0] - 360, dt0[1] - 380, s * 22],
  ].map((p) => p as V3);
};

const brakeCablesGeometry = () => merge([brakeCableRear(), brakeCableFront()].map((pts) => sweep(pts, CABLE_R, { radial: 6, samples: 60, caps: true })));
const shiftCablesGeometry = () => merge([shiftCable(1), shiftCable(-1)].map((pts) => sweep(pts, CABLE_R, { radial: 6, samples: 60, caps: true })));

export interface BrakesProps {
  /** 0 = open, 1 = pads clamped on the rim. Default: resting (a hair open). */
  squeeze?: number;
}

export const Brakes: React.FC<BrakesProps> = ({ squeeze }) => {
  const { materials } = useBible();
  const bodyF = useGeometry(caliperBody(FRONT_CALIPER));
  const bodyR = useGeometry(caliperBody(REAR_CALIPER));
  const armF = [useGeometry(caliperArm(FRONT_CALIPER, 1)), useGeometry(caliperArm(FRONT_CALIPER, -1))];
  const armR = [useGeometry(caliperArm(REAR_CALIPER, 1)), useGeometry(caliperArm(REAR_CALIPER, -1))];
  const pad = [useGeometry(caliperPad(1)), useGeometry(caliperPad(-1))];
  const brakeCables = useGeometry(brakeCablesGeometry);
  const shiftCables = useGeometry(shiftCablesGeometry);
  const gap = squeeze === undefined ? REST_GAP : OPEN_GAP * (1 - squeeze);
  const place = (c: CaliperSpec): { position: [number, number, number]; rotation: [number, number, number] } => ({
    position: [c.axle[0] * MM, c.axle[1] * MM, 0],
    rotation: [0, 0, angleOf(c)],
  });
  const caliper = (c: CaliperSpec, body: THREE.BufferGeometry, arms: THREE.BufferGeometry[]) => (
    <group {...place(c)}>
      <ToonMesh geometry={body} color={materials.alloy_silver} metal={1} outline={0.018} />
      {([1, -1] as const).map((s, i) => (
        <group key={s} position={[0, 0, s * gap * MM]}>
          <ToonMesh geometry={arms[i]} color={materials.polished_silver} metal={1} outline={0.018} />
          <ToonMesh geometry={pad[i]} color={materials.rubber_black} outline={0.016} />
        </group>
      ))}
    </group>
  );
  return (
    <>
      <BikePart id="brake_front">{caliper(FRONT_CALIPER, bodyF, armF)}</BikePart>
      <BikePart id="brake_rear">{caliper(REAR_CALIPER, bodyR, armR)}</BikePart>
      <BikePart id="cable_brake">
        <ToonMesh geometry={brakeCables} color={materials.steel_dark} metal={0.6} outline={0.01} thin />
      </BikePart>
      <BikePart id="cable_shift">
        <ToonMesh geometry={shiftCables} color={materials.steel_dark} metal={0.6} outline={0.01} thin />
      </BikePart>
    </>
  );
};
