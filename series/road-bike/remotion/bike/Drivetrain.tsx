// Drivetrain: crankset (50T + 34T chainrings, 172.5 mm cranks, road pedals), 11-speed cassette 11-30, chain on 50x11,
// rear derailleur (silver body, black cage, two jockey wheels) and front derailleur.
// Parts: chainring_big, chainring_small, crank_right, crank_left, pedal_right, pedal_left, cassette, chain,
// derailleur_rear, derailleur_front. All turn at the true ratio: the cog turns 50/11 times per pedal turn.
import React from "react";
import * as THREE from "three";
import {
  Chain,
  Gear,
  MM,
  ToonMesh,
  createCrankArmGeometry,
  rootRadiusMm,
  useBible,
  wheelAngle,
  type GearHoles,
  type GearPockets,
} from "../../../../shared";
import { BikePart } from "./BikePart";
import {
  BB,
  CASSETTE,
  CRANK_LENGTH,
  RING_BIG,
  RING_SMALL,
  REAR_AXLE,
  Z_CHAIN,
  Z_RING_SMALL,
  cogZ,
  seatPoint,
  type P2,
} from "./dims";
import { CAGE_ANGLE, CHAIN_PATH, GUIDE_POS, RD, TENSION_POS, W_COG, W_GUIDE, W_RING, W_TENSION } from "./driveline";
import { box, cylZ, extrude, merge, roundBox, slot, tube, type V3 } from "./geom";
import { useGeometry } from "./hooks";

const ARM_PHASE = Math.PI / 2;
const RING_THICK = 2.0;
const COG_THICK = 1.6;
const JOCKEY_THICK = 2.4;
const BOLT_R = 55;

/** Right crank angle (rad, from +X, CCW) the clip starts at: 4 o'clock, pedal forward and down. */
export const CRANK_START = (-48 * Math.PI) / 180;

/** Link coordinate offset so that at turns = 0 the right crank points at CRANK_START. */
export const U0_START = (() => {
  const base = CHAIN_PATH.arcStart[W_RING];
  const phi = CHAIN_PATH.arcPhi0[W_RING];
  const turns = (phi + ARM_PHASE - CRANK_START) / ((Math.PI * 2) / RING_BIG);
  return base + (((turns % RING_BIG) + RING_BIG) % RING_BIG);
})();

/** Chain advance (link units) after the pedals have turned `pedalTurns` times (one pedal turn moves the chain 50 links). */
export const chainAdvance = (pedalTurns: number): number => U0_START + pedalTurns * RING_BIG;

export interface DrivetrainAngles {
  ring: number;
  crank: number;
  cog: number;
  guide: number;
  tension: number;
}

export const drivetrainAngles = (pedalTurns: number): DrivetrainAngles => {
  const u0 = chainAdvance(pedalTurns);
  const ring = wheelAngle(CHAIN_PATH, W_RING, u0);
  return {
    ring,
    crank: ring + ARM_PHASE,
    cog: wheelAngle(CHAIN_PATH, W_COG, u0),
    guide: wheelAngle(CHAIN_PATH, W_GUIDE, u0),
    tension: wheelAngle(CHAIN_PATH, W_TENSION, u0),
  };
};

const BIG_POCKETS: GearPockets = {
  count: 5,
  armWidthMm: 16,
  innerRadiusMm: 27,
  outerRadiusMm: rootRadiusMm(RING_BIG) - 13,
  cornerRadiusMm: 6,
  phase: ARM_PHASE,
};
const BIG_HOLES: GearHoles[] = [{ count: 5, radiusMm: 5.2, atRadiusMm: BOLT_R, phase: ARM_PHASE }];
const SMALL_HOLES: GearHoles[] = [{ count: 1, radiusMm: 55, atRadiusMm: 0 }];

const cogPockets = (teeth: number, i: number): GearPockets | undefined =>
  teeth >= 21
    ? { count: 5, armWidthMm: 9, innerRadiusMm: 19, outerRadiusMm: rootRadiusMm(teeth) - 7, cornerRadiusMm: 3, phase: (i % 2) * 0.3 }
    : undefined;

const boltGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = ARM_PHASE + (i * Math.PI * 2) / 5;
    const x = BOLT_R * Math.cos(a);
    const y = BOLT_R * Math.sin(a);
    parts.push(cylZ(x, y, Z_RING_SMALL + 1, Z_CHAIN + 3.6, 4.2, 14));
  }
  return merge(parts);
};

const crankArm = (z0: number) => () => {
  const g = createCrankArmGeometry(CRANK_LENGTH, 17, 10, 10);
  g.translate(0, 0, z0 * MM);
  return g;
};
const spiderBoss = () => merge([cylZ(0, 0, Z_RING_SMALL - 1, 58, 20, 28), cylZ(0, 0, 30, 60, 9, 20)]);
const leftSpindle = () => cylZ(0, 0, -60, -30, 9, 20);

const pedalAxle = (s: 1 | -1) => () => cylZ(0, 0, s * 67, s * 118, 4.6, 14);
const pedalBody = (s: 1 | -1) => () => {
  const z0 = s === 1 ? 70 : -134;
  const z1 = z0 + 64;
  return merge([
    slot([-26, 0], [26, 0], 11, z0, z1),
    roundBox([0, 12.5, (z0 + z1) / 2], [60, 5, 52], 2, 0, 2),
    cylZ(-33, 3, z0 + 4, z1 - 4, 5, 14),
  ]);
};

// --- cassette geometry is plain Gear meshes; derailleurs below ------------------------------------------------------

const dir = (phi: number): P2 => [Math.sin(phi), -Math.cos(phi)];

const rearDerailleurBody = () => {
  const zO = Z_CHAIN + 4.6; // outer cage plate inner face
  const parts: THREE.BufferGeometry[] = [];
  const b = RD.bKnuckle;
  const p = RD.pivot;
  parts.push(slot(REAR_AXLE, b, 7, 61.5, 65.5)); // hanger tab on the dropout
  parts.push(cylZ(b[0], b[1], 65, 76, 10, 20)); // B-knuckle
  parts.push(slot(b, p, 11, 57, 72)); // parallelogram body
  parts.push(cylZ(p[0], p[1], zO + 1.6, 63, 10.5, 20)); // P-knuckle (cage pivot)
  parts.push(cylZ(b[0], b[1], 76, 79, 4.5, 12)); // hanger bolt head
  return merge(parts);
};

const cageGeometry = () => {
  const d = dir(CAGE_ANGLE);
  const p = RD.pivot;
  const end: P2 = [TENSION_POS[0] + 11 * d[0], TENSION_POS[1] + 11 * d[1]];
  const zi = Z_CHAIN + 4.6;
  return merge([
    slot(p, end, 9, zi, zi + 1.6), // outer plate
    slot(p, end, 9, 2 * Z_CHAIN - zi - 1.6, 2 * Z_CHAIN - zi), // inner plate
    cylZ(TENSION_POS[0], TENSION_POS[1], Z_CHAIN - 4.6, Z_CHAIN + 4.6, 4.2, 14), // pulley bolts
    cylZ(GUIDE_POS[0], GUIDE_POS[1], Z_CHAIN - 4.6, Z_CHAIN + 4.6, 4.2, 14),
  ]);
};

const jockeyHub = (pos: P2) => cylZ(pos[0], pos[1], Z_CHAIN - 6, Z_CHAIN + 7.3, 5.5, 14);

// Front derailleur: clamp on the seat tube, two links, and a cage around the chain just above the big ring.
const FD_CLAMP_T = 198;
const FD_CAGE_X = -66;
const FD_CAGE_Y_BOTTOM = BB[1] + 86;
const FD_CAGE_Y_TOP = BB[1] + 117;

const frontDerailleur = () => {
  const c = seatPoint(FD_CLAMP_T);
  const zo = Z_CHAIN + 5.2;
  const zi = Z_CHAIN - 6.8;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tube([c[0], c[1], 0], [seatPoint(FD_CLAMP_T + 24)[0], seatPoint(FD_CLAMP_T + 24)[1], 0], 19.4, 19.4, 22)); // band clamp
  // arm from the clamp, outward to the cage (two links)
  const top: V3 = [FD_CAGE_X - 4, FD_CAGE_Y_TOP + 4, zo + 0.8];
  parts.push(tube([c[0] - 6, c[1] + 8, 14], [top[0], top[1] + 2, top[2] - 3], 5.2, 5.2, 10));
  parts.push(tube([c[0] + 8, c[1] - 6, 14], [top[0] + 22, top[1] - 6, top[2] - 3], 5.2, 5.2, 10));
  // cage: outer + inner plates (open at the front), canopy over the chain, joined at the rear
  const x0 = FD_CAGE_X - 30;
  const x1 = FD_CAGE_X + 28;
  parts.push(box([(x0 + x1) / 2, (FD_CAGE_Y_BOTTOM + FD_CAGE_Y_TOP) / 2, zo + 0.8], [x1 - x0, FD_CAGE_Y_TOP - FD_CAGE_Y_BOTTOM, 1.6]));
  parts.push(box([(x0 + x1) / 2, (FD_CAGE_Y_BOTTOM + FD_CAGE_Y_TOP) / 2, zi + 0.8], [x1 - x0, FD_CAGE_Y_TOP - FD_CAGE_Y_BOTTOM, 1.6]));
  parts.push(box([(x0 + x1) / 2, FD_CAGE_Y_TOP + 0.8, (zo + zi) / 2 + 0.8], [x1 - x0, 1.6, zo - zi + 1.6]));
  return merge(parts);
};

export interface DrivetrainProps {
  /** Pedal (chainring) turns completed so far; 1.0 = one full revolution. */
  pedalTurns: number;
}

/** Everything in the bike frame (world units, bike origin); place the parent group where the bike stands. */
export const Drivetrain: React.FC<DrivetrainProps> = ({ pedalTurns }) => {
  const { materials } = useBible();
  const u0 = chainAdvance(pedalTurns);
  const a = drivetrainAngles(pedalTurns);

  const bolts = useGeometry(boltGeometry);
  const crankR = useGeometry(crankArm(57));
  const crankL = useGeometry(crankArm(-67));
  const boss = useGeometry(spiderBoss);
  const spindleL = useGeometry(leftSpindle);
  const axleR = useGeometry(pedalAxle(1));
  const axleL = useGeometry(pedalAxle(-1));
  const bodyR = useGeometry(pedalBody(1));
  const bodyL = useGeometry(pedalBody(-1));
  const rdBody = useGeometry(rearDerailleurBody);
  const cage = useGeometry(cageGeometry);
  const hubG = useGeometry(() => jockeyHub(GUIDE_POS));
  const hubT = useGeometry(() => jockeyHub(TENSION_POS));
  const fd = useGeometry(frontDerailleur);

  const crankEnd = (angle: number): P2 => [BB[0] + CRANK_LENGTH * Math.cos(angle), BB[1] + CRANK_LENGTH * Math.sin(angle)];
  const pr = crankEnd(a.crank);
  const pl = crankEnd(a.crank + Math.PI);
  const bb: [number, number, number] = [BB[0] * MM, BB[1] * MM, 0];

  return (
    <>
      <BikePart id="chainring_big">
        <group position={[bb[0], bb[1], Z_CHAIN * MM]}>
          <Gear teeth={RING_BIG} thicknessMm={RING_THICK} pockets={BIG_POCKETS} holes={BIG_HOLES} color={materials.anodized_black} angle={a.ring} />
        </group>
        <group position={[bb[0], bb[1], 0]} rotation={[0, 0, 0]}>
          <ToonMesh geometry={bolts} color={materials.steel_dark} outline={0.012} rotation={[0, 0, a.ring - 0]} />
        </group>
      </BikePart>
      <BikePart id="chainring_small">
        <group position={[bb[0], bb[1], Z_RING_SMALL * MM]}>
          <Gear teeth={RING_SMALL} thicknessMm={RING_THICK} holes={SMALL_HOLES} color={materials.anodized_black} angle={a.ring} />
        </group>
      </BikePart>
      <BikePart id="crank_right">
        <group position={bb} rotation={[0, 0, a.crank]}>
          <ToonMesh geometry={crankR} color={materials.anodized_black} extrusionAxis="z" />
        </group>
        <group position={bb} rotation={[0, 0, a.ring]}>
          <ToonMesh geometry={boss} color={materials.anodized_black} extrusionAxis="z" />
        </group>
      </BikePart>
      <BikePart id="crank_left">
        <group position={bb} rotation={[0, 0, a.crank + Math.PI]}>
          <ToonMesh geometry={crankL} color={materials.anodized_black} extrusionAxis="z" />
        </group>
        <group position={bb}>
          <ToonMesh geometry={spindleL} color={materials.alloy_silver} outline={0.016} />
        </group>
      </BikePart>
      <BikePart id="pedal_right">
        <group position={[pr[0] * MM, pr[1] * MM, 0]}>
          <ToonMesh geometry={axleR} color={materials.alloy_silver} outline={0.014} />
          <ToonMesh geometry={bodyR} color={materials.rubber_black} />
        </group>
      </BikePart>
      <BikePart id="pedal_left">
        <group position={[pl[0] * MM, pl[1] * MM, 0]}>
          <ToonMesh geometry={axleL} color={materials.alloy_silver} outline={0.014} />
          <ToonMesh geometry={bodyL} color={materials.rubber_black} />
        </group>
      </BikePart>

      <BikePart id="cassette">
        <group position={[REAR_AXLE[0] * MM, REAR_AXLE[1] * MM, 0]}>
          {CASSETTE.map((teeth, i) => (
            <Gear
              key={teeth}
              teeth={teeth}
              thicknessMm={COG_THICK}
              pockets={cogPockets(teeth, i)}
              color={materials.alloy_silver}
              angle={a.cog}
              position={[0, 0, cogZ(i) * MM]}
              outline={0.014}
            />
          ))}
        </group>
      </BikePart>

      <BikePart id="chain">
        <group position={[0, 0, Z_CHAIN * MM]}>
          <Chain path={CHAIN_PATH} u0={u0} gearThicknessMm={RING_THICK} plateMm={0.9} plateHalfHeightMm={3.6} pinOverMm={0.2} />
        </group>
      </BikePart>

      <BikePart id="derailleur_rear">
        <ToonMesh geometry={rdBody} color={materials.alloy_silver} />
        <ToonMesh geometry={cage} color={materials.anodized_black} extrusionAxis="z" outline={0.016} />
        <group position={[GUIDE_POS[0] * MM, GUIDE_POS[1] * MM, Z_CHAIN * MM]}>
          <Gear teeth={11} thicknessMm={JOCKEY_THICK} color={materials.steel_dark} angle={a.guide} outline={0.012} />
        </group>
        <group position={[TENSION_POS[0] * MM, TENSION_POS[1] * MM, Z_CHAIN * MM]}>
          <Gear teeth={11} thicknessMm={JOCKEY_THICK} color={materials.steel_dark} angle={a.tension} outline={0.012} />
        </group>
        <ToonMesh geometry={hubG} color={materials.alloy_silver} outline={0.012} />
        <ToonMesh geometry={hubT} color={materials.alloy_silver} outline={0.012} />
      </BikePart>

      <BikePart id="derailleur_front">
        <ToonMesh geometry={fd} color={materials.alloy_silver} />
      </BikePart>
    </>
  );
};
