// Road-bike drivetrain rig for the smoke test: 50T chainring + 11T cog, 410 mm apart, real chain pitch.
// Gears turn at the true ratio (cog turns 50/11 times per ring turn) and the chain stays seated on both.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  Chain,
  Gear,
  MM,
  ToonMesh,
  createCrankArmGeometry,
  gearAngles,
  layoutChain,
  rootRadiusMm,
  tipRadiusMm,
  usePalette,
  type GearHoles,
  type GearPockets,
} from "../../../shared";

export const RING_TEETH = 50;
export const COG_TEETH = 11;
export const CHAINSTAY_MM = 410;
export const LAYOUT = layoutChain(RING_TEETH, COG_TEETH, CHAINSTAY_MM);

/** Height of both axles above the slab (world units). Crank (172.5 mm) + pedal must clear the slab at the bottom. */
export const AXLE_Y = 2.0;
/** Plates are drawn thicker than real (6 mm vs ~2 mm) so they read on a phone. */
export const GEAR_THICKNESS_MM = 6;

const ARM_PHASE = Math.PI / 2;
const RING_POCKETS: GearPockets = {
  count: 5,
  armWidthMm: 15,
  innerRadiusMm: 27,
  outerRadiusMm: rootRadiusMm(RING_TEETH) - 14,
  cornerRadiusMm: 6,
  phase: ARM_PHASE,
};
const RING_HOLES: GearHoles[] = [{ count: 5, radiusMm: 5.5, atRadiusMm: 62, phase: ARM_PHASE }];
const COG_HOLES: GearHoles[] = [{ count: 4, radiusMm: 2.2, atRadiusMm: 13.6, phase: Math.PI / 4 }];

const cylinderZ = (radius: number, z0: number, z1: number, segments = 24): THREE.CylinderGeometry => {
  const g = new THREE.CylinderGeometry(radius, radius, z1 - z0, segments);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
};

/** Memoised geometry that is disposed when the component unmounts. */
const useGeometry = (make: () => THREE.BufferGeometry, deps: React.DependencyList): THREE.BufferGeometry => {
  const g = useMemo(make, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => g.dispose(), [g]);
  return g;
};

export interface DrivetrainProps {
  /** Pedal (ring) turns completed so far; 1.0 = one full revolution. */
  ringTurns: number;
}

/** Everything sits in the chain frame (origin midway between axles); place this group where you want the drivetrain. */
export const Drivetrain: React.FC<DrivetrainProps> = ({ ringTurns }) => {
  const palette = usePalette();
  const u0 = ringTurns * RING_TEETH;
  const { ring: ringAngle, cog: cogAngle } = gearAngles(LAYOUT, u0);
  const [rx] = LAYOUT.ring;
  const [cx] = LAYOUT.cog;

  const crankLen = 172.5;
  const crankGeo = useGeometry(() => {
    const g = createCrankArmGeometry(crankLen, 18, 11, 7);
    g.translate(0, 0, 0.09);
    return g;
  }, []);
  const ringSpindle = useGeometry(() => cylinderZ(0.17, -0.3, 0.1), []);
  const ringBolt = useGeometry(() => cylinderZ(0.075, 0.16, 0.2, 16), []);
  const cogHub = useGeometry(() => cylinderZ(0.085, -0.3, 0.17), []);
  const cogCap = useGeometry(() => cylinderZ(0.045, 0.17, 0.2, 16), []);
  const pedalAxle = useGeometry(() => cylinderZ(0.05, 0.16, 0.75, 16), []);
  const pedalBody = useGeometry(() => new THREE.BoxGeometry(0.55, 0.16, 0.45).translate(0, 0, 0.5), []);
  const postGeo = useGeometry(() => new THREE.BoxGeometry(0.34, AXLE_Y + 0.1, 0.14).translate(0, (AXLE_Y + 0.1) / 2 - AXLE_Y, 0), []);
  const stayGeo = useGeometry(() => new THREE.BoxGeometry(rx - cx, 0.2, 0.14), []);

  // The crank is fixed to the ring: it turns with it (clockwise seen from +Z), starting pointing down and slightly forward.
  const crankAngle = -Math.PI / 2 + 0.5 - u0 * ((Math.PI * 2) / RING_TEETH);

  return (
    <group>
      {/* frame rig behind the chain: chainstay bar + two posts down to the slab */}
      <ToonMesh geometry={stayGeo} color={palette.steel_dark} outline={0.025} position={[(rx + cx) / 2, 0, -0.24]} />
      <ToonMesh geometry={postGeo} color={palette.steel_dark} outline={0.025} position={[rx, 0, -0.24]} />
      <ToonMesh geometry={postGeo} color={palette.steel_dark} outline={0.025} position={[cx, 0, -0.24]} />

      {/* chainring + spindle + crank + pedal */}
      <group position={[rx, 0, 0]}>
        <Gear teeth={RING_TEETH} thicknessMm={GEAR_THICKNESS_MM} pockets={RING_POCKETS} holes={RING_HOLES} color={palette.gold} angle={ringAngle} />
        <ToonMesh geometry={ringSpindle} extrusionAxis="z" color={palette.steel} outline={0.02} />
        <group rotation={[0, 0, crankAngle]}>
          <ToonMesh geometry={crankGeo} color={palette.accent} extrusionAxis="z" />
          <ToonMesh geometry={ringBolt} extrusionAxis="z" color={palette.steel} outline={0.015} />
          <group position={[crankLen * MM, 0, 0]} rotation={[0, 0, -crankAngle]}>
            <ToonMesh geometry={pedalAxle} extrusionAxis="z" color={palette.steel} outline={0.015} />
            <ToonMesh geometry={pedalBody} color={palette.steel_dark} outline={0.02} />
          </group>
        </group>
      </group>

      {/* rear cog + hub */}
      <group position={[cx, 0, 0]}>
        <Gear teeth={COG_TEETH} thicknessMm={GEAR_THICKNESS_MM} holes={COG_HOLES} color={palette.gold} angle={cogAngle} />
        <ToonMesh geometry={cogHub} extrusionAxis="z" color={palette.steel} outline={0.02} />
        <ToonMesh geometry={cogCap} extrusionAxis="z" color={palette.steel_dark} outline={0.015} />
      </group>

      <Chain layout={LAYOUT} u0={u0} gearThicknessMm={GEAR_THICKNESS_MM} />
    </group>
  );
};

export const RING_TIP = tipRadiusMm(RING_TEETH) * MM;
