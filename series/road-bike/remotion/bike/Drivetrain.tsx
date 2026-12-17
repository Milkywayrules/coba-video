// Drivetrain: crankset (50T + 34T chainrings, 172.5 mm cranks, road pedals), 11-speed cassette 11-30, chain,
// rear derailleur (silver body, black cage, two jockey wheels) and front derailleur.
// Parts: chainring_big, chainring_small, crank_right, crank_left, pedal_right, pedal_left, cog_11..cog_30 (group "cassette"),
// chain, derailleur_rear, derailleur_front. All turn at the true ratio of the layout the chain is on (see driveline.ts):
// 50x11 -> the cog turns 50/11 times per pedal turn.
import React from "react";
import * as THREE from "three";
import {
  Chain,
  Gear,
  Ghost,
  MM,
  ToonMesh,
  createCrankArmGeometry,
  rootRadiusMm,
  tipRadiusMm,
  useBible,
  useFocusLookup,
  wheelAngle,
  type ChainSlope,
  type GearHoles,
  type GearPockets,
} from "../../../../shared";
import { BikePart } from "./BikePart";
import {
  BB,
  CASSETTE,
  CHAIN_LINKS,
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
import { CAGE_ANGLE, DEFAULT_DRIVE, GUIDE_POS, RD, TENSION_POS, getDrive, type Drive, type DriveSpec } from "./driveline";
import { ball, band, box, cylZ, extrude, merge, roundBox, slot, tube, type V3 } from "./geom";
import { PART_TAGS, type PartId } from "./parts";
import { useGeometry } from "./hooks";

const ARM_PHASE = Math.PI / 2;
const RING_THICK = 2.0;
const COG_THICK = 1.6;
const JOCKEY_THICK = 2.4;
const BOLT_R = 55;

/** Right crank angle (rad, from +X, CCW) the clip starts at: 4 o'clock, pedal forward and down. */
export const CRANK_START = (-48 * Math.PI) / 180;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Link coordinate offset so that at turns = 0 the right crank points at CRANK_START (for the chain layout `d`). */
export const u0Start = (d: Drive): number => {
  const teeth = d.spec.ring;
  const base = d.path.arcStart[d.ringIdx];
  const phi = d.path.arcPhi0[d.ringIdx];
  const turns = (phi + ARM_PHASE - CRANK_START) / ((Math.PI * 2) / teeth);
  return base + mod(turns, teeth);
};

/** Chain advance (link units) after the pedals have turned `pedalTurns` times (one pedal turn moves the chain `ring` links). */
export const chainAdvance = (pedalTurns: number, drive: DriveSpec = DEFAULT_DRIVE): number => {
  const d = getDrive(drive);
  return u0Start(d) + pedalTurns * d.spec.ring;
};

export interface DrivetrainAngles {
  ring: number;
  crank: number;
  cog: number;
  guide: number;
  tension: number;
}

export const drivetrainAngles = (pedalTurns: number, drive: DriveSpec = DEFAULT_DRIVE): DrivetrainAngles => {
  const d = getDrive(drive);
  const u0 = chainAdvance(pedalTurns, drive);
  const ring = wheelAngle(d.path, d.ringIdx, u0);
  return {
    ring,
    crank: ring + ARM_PHASE,
    cog: wheelAngle(d.path, d.cogIdx, u0),
    guide: d.spec.rd ? wheelAngle(d.path, 2, u0) : 0,
    tension: d.spec.rd ? wheelAngle(d.path, 1, u0) : 0,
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

/** Black part of the rear derailleur: hanger tab, B-knuckle and P-knuckle (the cage pivot). */
const rearDerailleurBlack = () => {
  const b = RD.bKnuckle;
  const p = RD.pivot;
  const zO = Z_CHAIN + 4.6;
  return merge([
    slot(REAR_AXLE, b, 7, 61.5, 65.5), // hanger tab on the dropout
    cylZ(b[0], b[1], 65, 76, 10, 20), // B-knuckle
    cylZ(p[0], p[1], zO + 1.6, 63, 10.5, 20), // P-knuckle (cage pivot)
    slot(b, p, 11, 57, 72), // parallelogram body (black anodized, like the cage: the derailleur reads as a mostly black part)
  ]);
};

/** Silver part of the rear derailleur: just the hanger bolt (the cage bolts and pulley hubs are silver too). */
const rearDerailleurSilver = () => {
  const b = RD.bKnuckle;
  const p = RD.pivot;
  return merge([
    cylZ(b[0], b[1], 76, 79, 4.5, 12), // hanger bolt head
    cylZ(p[0], p[1], 72, 74.5, 4.5, 12), // pivot bolt head
  ]);
};

const cageGeometry = () => {
  const d = dir(CAGE_ANGLE);
  const p = RD.pivot;
  const end: P2 = [TENSION_POS[0] + 11 * d[0], TENSION_POS[1] + 11 * d[1]];
  const zi = Z_CHAIN + 4.6;
  return merge([
    slot(p, end, 9, zi, zi + 1.6), // outer plate
    slot(p, end, 9, 2 * Z_CHAIN - zi - 1.6, 2 * Z_CHAIN - zi), // inner plate
  ]);
};

/** The two pulley bolts through the cage (silver). */
const cageBolts = () =>
  merge([
    cylZ(TENSION_POS[0], TENSION_POS[1], Z_CHAIN - 4.6, Z_CHAIN + 4.6, 4.2, 14),
    cylZ(GUIDE_POS[0], GUIDE_POS[1], Z_CHAIN - 4.6, Z_CHAIN + 4.6, 4.2, 14),
  ]);

const jockeyHub = (pos: P2) => cylZ(pos[0], pos[1], Z_CHAIN - 6, Z_CHAIN + 7.3, 5.5, 14);

/** Dark spacer between cog i-1 and cog i (relative to the axle): a disc a little smaller than the smaller of the two cogs. */
const cassetteSpacer = (i: number) => () => {
  if (i === 0) return cylZ(0, 0, 0, 0.01, 0.01, 4);
  const z0 = cogZ(i) + COG_THICK / 2 - 0.2;
  const z1 = cogZ(i - 1) - COG_THICK / 2 + 0.2;
  // Next to a cog with spider arms (21T and up) the spacer is only a small carrier ring around the freehub: a full dark disc would fill the
  // arm cut-outs and the big cogs read as filled discs. Between the small, solid cogs it stays a disc (hidden behind them anyway).
  if (CASSETTE[i] >= 21 || CASSETTE[i - 1] >= 21) return band([0, 0, z0], [0, 0, z1], 15, 21.5, 36);
  return cylZ(0, 0, z0, z1, Math.max(18, rootRadiusMm(CASSETTE[i - 1]) - 2.5), 36);
};

// Front derailleur (a real one, drawn from the side like the photo reference): a band clamp around the seat tube with a mounting arm on the
// drive side, a parallelogram of two short links, and a cage of two curved plates (the outer one larger, its lower edge following the big
// chainring) that the chain runs between, hanging just above the big ring. Black body + links, silver plates (bible materials).
// Parts: one part id (derailleur_front). The links + cage follow the chain sideways when it shifts between the rings (see `fdShift`).
const FD_CLAMP_T0 = 140;
const FD_CLAMP_T1 = 164;
/** Chain plane on the big ring; the cage is built around it and shifted by the ring's Z offset while the chain changes ring. */
const FD_Z_INNER = Z_CHAIN - 5.8; // inner plate (towards the frame): the face towards the chain
const FD_Z_OUTER = Z_CHAIN + 5.8; // outer plate: the face towards the chain
const FD_PLATE_T = 1.7;
const FD_Y_TOP = BB[1] + 118;
const FD_RING_R = tipRadiusMm(RING_BIG) + 3.4; // the outer plate's lower edge hugs the big ring at this radius (about the BB)
/** Link ends on the clamp arm (fixed) and on the cage body (they move with the cage), mm, bike frame; y relative to the BB. */
const FD_LINK_ARM: [P2, P2] = [
  [-48, 150],
  [-34, 142],
];
const FD_LINK_BODY: [P2, P2] = [
  [-69, 127],
  [-55, 119],
];
const FD_ARM_Z = 30;
const FD_BODY_Z = 45;

/** Plate outline: x from `xf` (front) to `xr` (rear), lower edge = the ring arc of radius `r`, held up at `yFloor` so it clears the chain; top edge flat then dropping towards the rear tail. */
const fdPlateOutline = (xf: number, xr: number, r: number, yFloor: number, rise: number): P2[] => {
  const n = 22;
  const xs = Array.from({ length: n + 1 }, (_, i) => xf + ((xr - xf) * i) / n);
  const yb = (x: number) => BB[1] + Math.max(yFloor - 24, Math.min(Math.sqrt(Math.max(0, r * r - x * x)), yFloor));
  const yt = (x: number) => Math.min(FD_Y_TOP, yb(x) + rise);
  const bottom: P2[] = xs.map((x) => [x, yb(x)]);
  const top: P2[] = xs.map((x): P2 => [x, yt(x)]).reverse();
  return [...bottom, ...top];
};

const fdClampBody = () => {
  const c0 = seatPoint(FD_CLAMP_T0);
  const c1 = seatPoint(FD_CLAMP_T1);
  const cm: P2 = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];
  return merge([
    // band clamp: a hollow ring around the seat tube (16.5 mm radius), so it reads as a clamp even when the tube is a Ghost
    band([c0[0], c0[1], 0], [c1[0], c1[1], 0], 16.8, 20.2, 28),
    // mounting arm: from the band out to the drive side, where the links hang
    roundBox([cm[0] - 5, cm[1] - 2, 21], [24, 26, 26], 2.5, 0, 3),
    // clamp bolt
    tube([cm[0] + 8, cm[1] + 10, -20.5], [cm[0] + 8, cm[1] + 10, -17], 4.2, 4.2, 12),
  ]);
};

/** The two links (black bars with pins) from the arm to the cage body: `dz` mm = how far the cage has moved sideways. */
const fdLinks = (dz: number) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 2; k++) {
    const a: V3 = [FD_LINK_ARM[k][0], BB[1] + FD_LINK_ARM[k][1], FD_ARM_Z];
    const b: V3 = [FD_LINK_BODY[k][0], BB[1] + FD_LINK_BODY[k][1], FD_BODY_Z + dz];
    parts.push(tube(a, b, 3, 3, 10));
    parts.push(ball(a, 4.2, 10));
    parts.push(ball(b, 4.2, 10));
  }
  return merge(parts);
};

/** Cage body + the bridge that joins the two plates over the chain (black). Built around the big ring's chain plane. */
const fdCageBody = () =>
  merge([
    roundBox([-62, FD_Y_TOP + 5, (FD_Z_INNER + FD_Z_OUTER) / 2], [34, 10, FD_Z_OUTER - FD_Z_INNER + 2 * FD_PLATE_T + 2], 2.5, 0, 3),
  ]);

const fdPlateOuter = () => extrude(fdPlateOutline(-34, -88, FD_RING_R, 91, 42), FD_Z_OUTER, FD_Z_OUTER + FD_PLATE_T, 0.35);
const fdPlateInner = () => extrude(fdPlateOutline(-38, -78, FD_RING_R - 3.5, 91, 38), FD_Z_INNER - FD_PLATE_T, FD_Z_INNER, 0.35);
const fdPlateBolts = () => merge([cylZ(-47, BB[1] + 108, FD_Z_OUTER + FD_PLATE_T, FD_Z_OUTER + FD_PLATE_T + 1.8, 3.4, 14), cylZ(-76, BB[1] + 103, FD_Z_OUTER + FD_PLATE_T, FD_Z_OUTER + FD_PLATE_T + 1.8, 2.6, 14)]);

export interface DrivetrainProps {
  /** Pedal (chainring) turns completed so far; 1.0 = one full revolution. */
  pedalTurns: number;
  /** Layout the chain is on (default 50x11 through the derailleur). */
  drive?: DriveSpec;
  /** Morph the chain (and derailleur cage) towards another layout by `blend` (0..1): shifting gears. */
  driveTo?: DriveSpec;
  blend?: number;
  /** 0..1: how much of the chain exists (links are fed in around the wheels). Default 1. */
  chainReveal?: number;
  /** Absolute angle of the cassette (rad), for scenes where the chain does not drive it (e.g. coasting). Default: from the chain. */
  cogAngle?: number;
  /** Absolute angle of the chainring/cranks (rad), likewise. Default: from the pedal turns. */
  ringAngle?: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Clean rim glow ring around the largest highlighted cog (a mesh tint on 11 stacked cogs is just noise). */
const CassetteGlow: React.FC = () => {
  const lookup = useFocusLookup();
  const { highlight } = useBible();
  let idx = -1;
  let amount = 0;
  let pulse = 0;
  let color: string | undefined;
  CASSETTE.forEach((teeth, i) => {
    const id = `cog_${teeth}` as PartId;
    const v = lookup(id, PART_TAGS[id]);
    if (v.highlight > 0.001 && v.solid + v.ghost > 0.01 && i >= idx) {
      idx = i;
      amount = v.highlight;
      pulse = v.pulse;
      color = v.highlightColor;
    }
  });
  const r = tipRadiusMm(idx >= 0 ? CASSETTE[idx] : 11) + 1.2;
  const coreGeo = useGeometry(() => new THREE.RingGeometry((r - 1.7) * MM, (r + 1.7) * MM, 72), [r]);
  const haloGeo = useGeometry(() => new THREE.RingGeometry((r + 1.7) * MM, (r + 9) * MM, 72), [r]);
  const coreMat = React.useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), []);
  const haloMat = React.useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), []);
  React.useEffect(
    () => () => {
      coreMat.dispose();
      haloMat.dispose();
    },
    [coreMat, haloMat],
  );
  if (idx < 0) return null;
  coreMat.color.set(color ?? highlight.color);
  haloMat.color.set(color ?? highlight.color);
  coreMat.opacity = amount * (0.82 + 0.18 * pulse);
  haloMat.opacity = amount * (0.14 + 0.1 * pulse);
  return (
    <group position={[0, 0, (cogZ(idx) + COG_THICK / 2 + 0.3) * MM]}>
      <mesh geometry={haloGeo} material={haloMat} renderOrder={4} />
      <mesh geometry={coreGeo} material={coreMat} renderOrder={5} />
    </group>
  );
};

/** Everything in the bike frame (world units, bike origin); place the parent group where the bike stands. */
export const Drivetrain: React.FC<DrivetrainProps> = ({
  pedalTurns,
  drive = DEFAULT_DRIVE,
  driveTo,
  blend = 0,
  chainReveal = 1,
  cogAngle,
  ringAngle,
}) => {
  const { materials } = useBible();
  const A = getDrive(drive);
  const B = driveTo ? getDrive(driveTo) : undefined;
  const t = B ? Math.min(1, Math.max(0, blend)) : 0;
  const cur = B && t > 0.5 ? B : A;
  const curSpec = cur.spec;
  const u0A = chainAdvance(pedalTurns, A.spec);
  const u0B = B ? chainAdvance(pedalTurns, B.spec) : 0;
  const a = drivetrainAngles(pedalTurns, curSpec);
  const ring = ringAngle ?? a.ring;
  const crank = ringAngle !== undefined ? ringAngle + ARM_PHASE : a.crank;
  const cog = cogAngle ?? a.cog;

  const bolts = useGeometry(boltGeometry);
  const crankR = useGeometry(crankArm(57));
  const crankL = useGeometry(crankArm(-67));
  const boss = useGeometry(spiderBoss);
  const spindleL = useGeometry(leftSpindle);
  const axleR = useGeometry(pedalAxle(1));
  const axleL = useGeometry(pedalAxle(-1));
  const bodyR = useGeometry(pedalBody(1));
  const bodyL = useGeometry(pedalBody(-1));
  const rdBlack = useGeometry(rearDerailleurBlack);
  const rdSilver = useGeometry(rearDerailleurSilver);
  const cage = useGeometry(cageGeometry);
  const cageBoltsG = useGeometry(cageBolts);
  const hubG = useGeometry(() => jockeyHub(GUIDE_POS));
  const hubT = useGeometry(() => jockeyHub(TENSION_POS));
  const fdClamp = useGeometry(fdClampBody);
  const fdBody = useGeometry(fdCageBody);
  const fdOuter = useGeometry(fdPlateOuter);
  const fdInner = useGeometry(fdPlateInner);
  const fdBolts = useGeometry(fdPlateBolts);
  // the front derailleur pushes the chain sideways between the rings: the cage + links follow the chain plane (mm)
  const fdShift = lerp(A.ringZ, B ? B.ringZ : A.ringZ, t) - Z_CHAIN;
  const fdLinkGeo = useGeometry(() => fdLinks(fdShift), [fdShift]);
  const spacerGeos = CASSETTE.map((_, i) => useGeometry(cassetteSpacer(i), [i])); // eslint-disable-line react-hooks/rules-of-hooks -- constant length

  const crankEnd = (angle: number): P2 => [BB[0] + CRANK_LENGTH * Math.cos(angle), BB[1] + CRANK_LENGTH * Math.sin(angle)];
  const pr = crankEnd(crank);
  const pl = crankEnd(crank + Math.PI);
  const bb: [number, number, number] = [BB[0] * MM, BB[1] * MM, 0];

  const slopeOf = (d: Drive): ChainSlope => ({
    ringZ: (d.ringZ - Z_CHAIN) * MM,
    cogZ: (d.cogZ - Z_CHAIN) * MM,
    ringX: BB[0] * MM,
    cogX: REAR_AXLE[0] * MM,
  });

  // Rear derailleur: the cage swings about its pivot and the whole derailleur slides across with the cog it follows.
  const phi = lerp(A.cageAngle, B ? B.cageAngle : A.cageAngle, t);
  const dz = lerp(A.cogZ, B ? B.cogZ : A.cogZ, t) - Z_CHAIN; // mm, <= 0: towards the spokes
  const cageRot = phi - CAGE_ANGLE;
  const pivot: [number, number, number] = [RD.pivot[0] * MM, RD.pivot[1] * MM, 0];

  return (
    <>
      <BikePart id="chainring_big">
        <group position={[bb[0], bb[1], Z_CHAIN * MM]}>
          <Gear teeth={RING_BIG} thicknessMm={RING_THICK} pockets={BIG_POCKETS} holes={BIG_HOLES} color={materials.anodized_black} angle={ring} />
        </group>
        <group position={[bb[0], bb[1], 0]} rotation={[0, 0, 0]}>
          <ToonMesh geometry={bolts} color={materials.polished_silver} metal={1} outline={0.012} rotation={[0, 0, ring]} />
        </group>
      </BikePart>
      <BikePart id="chainring_small">
        <group position={[bb[0], bb[1], Z_RING_SMALL * MM]}>
          <Gear teeth={RING_SMALL} thicknessMm={RING_THICK} holes={SMALL_HOLES} color={materials.anodized_black} angle={ring} />
        </group>
      </BikePart>
      <BikePart id="crank_right">
        <group position={bb} rotation={[0, 0, crank]}>
          <ToonMesh geometry={crankR} color={materials.anodized_black} extrusionAxis="z" />
        </group>
        <group position={bb} rotation={[0, 0, ring]}>
          <ToonMesh geometry={boss} color={materials.anodized_black} extrusionAxis="z" />
        </group>
      </BikePart>
      <BikePart id="crank_left">
        <group position={bb} rotation={[0, 0, crank + Math.PI]}>
          <ToonMesh geometry={crankL} color={materials.anodized_black} extrusionAxis="z" />
        </group>
        <group position={bb}>
          <ToonMesh geometry={spindleL} color={materials.alloy_silver} metal={1} outline={0.016} />
        </group>
      </BikePart>
      <BikePart id="pedal_right">
        <group position={[pr[0] * MM, pr[1] * MM, 0]}>
          <ToonMesh geometry={axleR} color={materials.steel_mid} metal={1} outline={0.014} />
          <ToonMesh geometry={bodyR} color={materials.rubber_black} />
        </group>
      </BikePart>
      <BikePart id="pedal_left">
        <group position={[pl[0] * MM, pl[1] * MM, 0]}>
          <ToonMesh geometry={axleL} color={materials.steel_mid} metal={1} outline={0.014} />
          <ToonMesh geometry={bodyL} color={materials.rubber_black} />
        </group>
      </BikePart>

      {CASSETTE.map((teeth, i) => {
        const id = `cog_${teeth}` as PartId;
        return (
          <BikePart key={id} id={id}>
            <group position={[REAR_AXLE[0] * MM, REAR_AXLE[1] * MM, 0]}>
              <Gear
                teeth={teeth}
                thicknessMm={COG_THICK}
                pockets={cogPockets(teeth, i)}
                color={materials.polished_silver}
                metal={1}
                angle={cog}
                position={[0, 0, cogZ(i) * MM]}
                outline={0.014}
                highlightTint={0}
                highlightHull={false}
              />
              {i > 0 ? <ToonMesh geometry={spacerGeos[i]} color={materials.spacer_dark} outline={0.01} highlightTint={0} highlightHull={false} /> : null}
            </group>
          </BikePart>
        );
      })}
      <group position={[REAR_AXLE[0] * MM, REAR_AXLE[1] * MM, 0]}>
        <CassetteGlow />
      </group>

      <BikePart id="chain">
        <group position={[0, 0, Z_CHAIN * MM]}>
          <Chain
            path={A.path}
            u0={u0A}
            slope={slopeOf(A)}
            pathB={B?.path}
            u0B={u0B}
            slopeB={B ? slopeOf(B) : undefined}
            blend={t}
            reveal={chainReveal}
            capacity={CHAIN_LINKS}
            gearThicknessMm={RING_THICK}
            plateMm={0.9}
            plateHalfHeightMm={3.6}
            pinOverMm={0.2}
          />
        </group>
      </BikePart>

      <BikePart id="derailleur_rear">
        <group position={[0, 0, dz * MM * 0.4]}>
          <ToonMesh geometry={rdBlack} color={materials.anodized_black} outline={0.014} />
          <ToonMesh geometry={rdSilver} color={materials.polished_silver} metal={1} outline={0.014} />
        </group>
        <group position={[0, 0, dz * MM]}>
          <group position={pivot} rotation={[0, 0, cageRot]}>
            <group position={[-pivot[0], -pivot[1], 0]}>
              <ToonMesh geometry={cage} color={materials.anodized_black} extrusionAxis="z" outline={0.016} />
              <ToonMesh geometry={cageBoltsG} color={materials.polished_silver} metal={1} outline={0.01} highlightHull={false} />
              <group position={[GUIDE_POS[0] * MM, GUIDE_POS[1] * MM, Z_CHAIN * MM]}>
                <Gear teeth={11} thicknessMm={JOCKEY_THICK} color={materials.jockey_black} angle={a.guide - cageRot} outline={0.012} highlightHull={false} />
              </group>
              <group position={[TENSION_POS[0] * MM, TENSION_POS[1] * MM, Z_CHAIN * MM]}>
                <Gear teeth={11} thicknessMm={JOCKEY_THICK} color={materials.jockey_black} angle={a.tension - cageRot} outline={0.012} highlightHull={false} />
              </group>
              <ToonMesh geometry={hubG} color={materials.polished_silver} metal={1} outline={0.012} highlightHull={false} />
              <ToonMesh geometry={hubT} color={materials.polished_silver} metal={1} outline={0.012} highlightHull={false} />
            </group>
          </group>
        </group>
      </BikePart>

      <BikePart id="derailleur_front">
        <ToonMesh geometry={fdClamp} color={materials.anodized_black} outline={0.016} />
        <ToonMesh geometry={fdLinkGeo} color={materials.anodized_black} outline={0.012} />
        <group position={[0, 0, fdShift * MM]}>
          <ToonMesh geometry={fdBody} color={materials.anodized_black} outline={0.016} />
          <ToonMesh geometry={fdOuter} color={materials.polished_silver} metal={1} extrusionAxis="z" outline={0.016} />
          <ToonMesh geometry={fdInner} color={materials.polished_silver} metal={1} extrusionAxis="z" outline={0.016} />
          <ToonMesh geometry={fdBolts} color={materials.steel_dark} metal={0.6} outline={0.01} highlightHull={false} />
        </group>
      </BikePart>
    </>
  );
};

/**
 * Two cranks with pedals on a hub (the first bikes had the pedals right on the front wheel). SOLID: the narrator is talking about them
 * (bible ghost.focus_rule). `appear` fades it in; the pedals stay level like real pedals.
 */
export const PennyCranks: React.FC<{ position: [number, number, number]; angle: number; appear: number }> = ({ position, angle, appear }) => {
  const { materials } = useBible();
  const crankR = useGeometry(crankArm(57));
  const crankL = useGeometry(crankArm(-67));
  const axleR = useGeometry(pedalAxle(1));
  const axleL = useGeometry(pedalAxle(-1));
  const bodyR = useGeometry(pedalBody(1));
  const bodyL = useGeometry(pedalBody(-1));
  const end = (ang: number): [number, number] => [CRANK_LENGTH * Math.cos(ang) * MM, CRANK_LENGTH * Math.sin(ang) * MM];
  const pr = end(angle);
  const pl = end(angle + Math.PI);
  if (appear <= 0.001) return null;
  return (
    <Ghost amount={0} appear={appear}>
      <group position={position}>
        <group rotation={[0, 0, angle]}>
          <ToonMesh geometry={crankR} color={materials.anodized_black} extrusionAxis="z" castShadow={false} />
        </group>
        <group rotation={[0, 0, angle + Math.PI]}>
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
    </Ghost>
  );
};
