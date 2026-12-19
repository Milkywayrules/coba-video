// Rear freehub, taken apart (Ep02 "The click"). Parts (see parts.ts, all drawn in the rear wheel's frame, +Z = drive side):
//   hub_shell_rear   the hub shell with both flanges, axle and nuts; a drive-side drum holds the ring. Meant to go Ghost (x-ray) around the internals.
//   ratchet_ring     24 saw teeth on its INSIDE (teal, the Ep01 teaser's colour); turns with the wheel
//   freehub_body     splined cylinder the cassette slides onto + 3 pawl pockets; turns with the cassette
//   pawls            3 hinged pawls, IN PHASE (120 degrees = 8 teeth apart), pose 0..1 (0 = pushed down flat, 1 = up and engaged)
//   pawl_springs     the small coil spring under each pawl (stretches with the pose; can flash)
//   cog_fixed        a single fixed-gear cog + threaded seat + lockring (for the "fixed gear" beat: use it instead of freehub_body + cassette)
// Numbers and the pose math (no three.js) live in freehubDims.ts. hub_rear (the whole-bike hub in Wheel.tsx) is untouched: wide shots keep using it,
// and the scene fades it to hidden while these parts are shown. The group is only drawn when Bike gets the `freehub` prop.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Gear, MM, ToonMesh, useBible, usePalette, usePartVisual } from "../../../../shared";
import { BikePart } from "./BikePart";
import { REAR_AXLE_HALF, Z_CHAIN } from "./dims";
import { BODY, HUB_PAWLS, HUB_PITCH, HUB_TEETH, PAWL, RING, SPRING, clamp01, pawlAlpha, pawlHingeAngle, springEnds } from "./freehubDims";
import { ball, cylZ, extrude, merge, tube, world } from "./geom";
import { useGeometry } from "./hooks";

const deg = (d: number) => (d * Math.PI) / 180;

export interface FreehubSpec {
  /** Pawl pose 0..1 (0 = pushed down flat in its pocket, 1 = up and engaged): one number for all three, or one per pawl (they flip up one by one). Default 1. */
  pawlPose?: number | number[];
  /** Per tooth 0..1: lights the tooth's front face teal-white (tooth k = the k-th valley corner counted CCW from +X in the wheel's frame). Default: none lit. */
  toothGlow?: number[];
  /** Per spring 0..1 (or one number): a flash of the diagram orange (bible pair_a) over the spring. Default 0. */
  springFlash?: number | number[];
  /** Ep02 `pawls` beat: slide the freehub body (with its pawls and springs) along the axle, mm towards the drive side (+Z). 0 = seated in the ring (default). */
  slide?: number;
  /** Ep02 `freewheel` beat: slide the ratchet ring (with its tooth glow) along the axle, mm towards the drive side (+Z), so the ring can travel with a cog cluster. 0 = seated in the hub (default). */
  ringSlide?: number;
  /**
   * Ep02 `recap`: lift the whole assembly out of the bike (axle frame, NOT turning with the wheel; world units = 100 mm). The point `pivot` of the assembly (axle-centred, where
   * the parts are drawn) goes to `pos`, and the assembly is turned about it: `yaw` about the vertical axis, then `pitch` about the horizontal one (rad). Default: stays in the hub.
   */
  lift?: { pos: [number, number, number]; yaw: number; pitch: number; pivot: [number, number, number] };
}

// --- geometry (mm in, world units out) ---------------------------------------------------------------------------

const polar = (a: number, r: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];

/** Ratchet ring: an outer wall and, on its inside, `teeth` (default 24) saw teeth. Ep02's `loud` beat builds a denser ring (48 teeth) with the same generator. Valley corner k at angle k * pitch; the gentle slope rises inwards with +angle, then the steep face drops. */
export const ringGeometry = (teeth: number = HUB_TEETH): THREE.BufferGeometry => {
  const pitch = (Math.PI * 2) / teeth;
  const outer = new THREE.Shape();
  const N = 120;
  for (let i = 0; i < N; i++) {
    const [x, y] = polar((i / N) * Math.PI * 2, RING.rOut);
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  }
  outer.closePath();
  const pts: [number, number][] = [];
  for (let k = 0; k < teeth; k++) {
    const a0 = k * pitch;
    pts.push(polar(a0, RING.rRoot), polar(a0 + pitch * RING.gentle, RING.rTip));
  }
  outer.holes.push(new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, y))));
  return extrude(outer, RING.z0, RING.z1);
};

/** One tooth's front face (a thin plate on the ring's +Z face): what lights up. */
const toothFaceGeometry = (): THREE.BufferGeometry => {
  const sh = new THREE.Shape();
  const a1 = HUB_PITCH * RING.gentle;
  const pts = [polar(0, RING.rRoot - 0.05), polar(a1, RING.rTip), polar(HUB_PITCH, RING.rRoot - 0.05), polar(HUB_PITCH, RING.rRoot + 0.7), polar(0, RING.rRoot + 0.7)];
  sh.moveTo(...pts[0]);
  for (const p of pts.slice(1)) sh.lineTo(...p);
  sh.closePath();
  return extrude(sh, RING.z1 + 0.04, RING.z1 + 0.3);
};

/** Pawl pockets: where the body outline dips in (angle ranges in the body's frame). */
const pocketSpans = (): [number, number][] => {
  const spans: [number, number][] = [];
  for (let j = 0; j < HUB_PAWLS; j++) {
    const h = pawlHingeAngle(j);
    spans.push([h - deg(26.5), h + PAWL.pocketBehind]);
  }
  return spans.sort((a, b) => a[0] - b[0]);
};

const bodyPocketShape = (): THREE.Shape => {
  const R = BODY.rRidge;
  const spans = pocketSpans();
  const start = spans[0][0];
  const pts: [number, number][] = [];
  const arc = (a0: number, a1: number, r: number) => {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / deg(3)));
    for (let i = 0; i <= n; i++) pts.push(polar(a0 + ((a1 - a0) * i) / n, r));
  };
  let cur = start;
  for (let s = 0; s < spans.length; s++) {
    const [a, b] = spans[s];
    if (a > cur) arc(cur, a, R);
    pts.push(polar(a, R));
    arc(a, b, BODY.rFloor);
    pts.push(polar(b, R));
    cur = b;
  }
  arc(cur, start + Math.PI * 2, R);
  pts.pop();
  const sh = new THREE.Shape();
  sh.moveTo(...pts[0]);
  for (const p of pts.slice(1)) sh.lineTo(...p);
  sh.closePath();
  return sh;
};

const splineShape = (): THREE.Shape => {
  const sh = new THREE.Shape();
  const N = 360;
  const period = (Math.PI * 2) / BODY.splines;
  const s01 = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const u = (a % period) / period;
    const ridge = s01(0.0, 0.07, u) * (1 - s01(0.43, 0.5, u));
    const [x, y] = polar(a, BODY.rGroove + (BODY.rRidge - BODY.rGroove) * ridge);
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  sh.closePath();
  return sh;
};

const bodyGeometry = (): THREE.BufferGeometry =>
  merge([
    cylZ(0, 0, BODY.zBack, BODY.zPocket0, BODY.rRidge, 48), // back wall of the pockets
    extrude(bodyPocketShape(), BODY.zPocket0, BODY.zPocket1), // pocket zone: round, with the three pockets cut in
    cylZ(0, 0, BODY.zPocket1, BODY.zNeck1 + 0.2, BODY.rNeck, 32), // neck, so the pockets open to the front
    extrude(splineShape(), BODY.zNeck1, BODY.zEnd), // splines
  ]);

/** The pawl: a tongue with a hooked tip and its hinge pin (hinge frame: origin = pin). */
const pawlGeometry = (): THREE.BufferGeometry =>
  merge([extrude(PAWL.profile, PAWL.z0, PAWL.z1, 0.2), cylZ(0, 0, PAWL.z0 - 0.3, PAWL.z1 + 0.3, PAWL.pinR, 16)]);

/** A coil spring along +Y (mm), axis through the origin, SPRING.length long. */
const springGeometry = (): THREE.BufferGeometry => {
  const pts = Array.from({ length: 91 }, (_, i) => {
    const t = i / 90;
    const a = t * SPRING.turns * Math.PI * 2;
    return new THREE.Vector3(SPRING.coilR * Math.cos(a), SPRING.length * t, SPRING.coilR * Math.sin(a));
  });
  return world(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 180, SPRING.wireR, 8, false));
};

/** Hub shell: flanges as in Wheel.tsx (rear: right flange z = -1, left z = -34, r 24), the thin barrel on the left, and on the drive side a drum (r 24) around the ring. */
const shellGeometry = (): THREE.BufferGeometry => {
  const zl = -34;
  const zr = -1;
  return merge([
    cylZ(0, 0, -REAR_AXLE_HALF - 3.5, REAR_AXLE_HALF + 3.5, 4.8, 16), // axle + quick-release nuts
    cylZ(0, 0, zl - 1.5, -17, 12.5, 28), // barrel
    tube([0, 0, -17], [0, 0, -13.5], 12.5, 24, 36), // flare to the drive-side drum
    cylZ(0, 0, -13.5, zr + 1.5, 24, 48), // drum around the ring (ends in the right flange)
    cylZ(0, 0, zl - 1.5, zl + 1.5, 24, 48), // left flange
    cylZ(0, 0, -REAR_AXLE_HALF, -REAR_AXLE_HALF + 3.5, 8, 18), // end nuts
    cylZ(0, 0, REAR_AXLE_HALF - 3.5, REAR_AXLE_HALF, 8, 18),
    ball([0, 0, -REAR_AXLE_HALF - 3.5], 4.8, 10),
  ]);
};

const FIXED = { teeth: 16, thick: 2.4, zSeat: 44.4, zEnd: 53.2, rBoss: 15.8, zLock0: 48.4, zLock1: 52.6, rLock: 19, rNotch: 17.2, notches: 16 };

const lockringShape = (): THREE.Shape => {
  const sh = new THREE.Shape();
  const sector = (Math.PI * 2) / FIXED.notches;
  const pts: [number, number][] = [];
  for (let k = 0; k < FIXED.notches; k++) {
    const a = k * sector;
    pts.push(polar(a, FIXED.rNotch), polar(a + sector * 0.12, FIXED.rNotch), polar(a + sector * 0.12, FIXED.rLock), polar(a + sector * 0.62, FIXED.rLock), polar(a + sector * 0.62, FIXED.rNotch));
  }
  sh.moveTo(...pts[0]);
  for (const p of pts.slice(1)) sh.lineTo(...p);
  sh.closePath();
  return sh;
};

/** Threaded seat of a fixed-gear hub: a plain boss, then thread rings, with a shoulder the cog sits against. */
const fixedSeatGeometry = (): THREE.BufferGeometry => {
  const parts = [cylZ(0, 0, 0.5, FIXED.zSeat, FIXED.rBoss - 1.6, 32), cylZ(0, 0, FIXED.zSeat - 1.6, FIXED.zSeat, 19.8, 40)];
  for (let i = 0; i < 6; i++) parts.push(cylZ(0, 0, FIXED.zSeat + 0.2 + i * 1.5, FIXED.zSeat + 0.9 + i * 1.5, FIXED.rBoss, 32));
  parts.push(cylZ(0, 0, FIXED.zSeat, FIXED.zEnd, FIXED.rBoss - 1.1, 32));
  return merge(parts);
};

// --- the component -----------------------------------------------------------------------------------------------

const asArray = (v: number | number[] | undefined, n: number, fallback: number): number[] => Array.from({ length: n }, (_, i) => (Array.isArray(v) ? v[i] ?? fallback : v ?? fallback));

/** Hinge frame of pawl j in the body's frame: origin = hinge pin, +x = tangent towards the tip, +y = radial. */
const hingeFrame = (j: number): { position: [number, number, number]; rotation: [number, number, number] } => {
  const th = pawlHingeAngle(j);
  const [x, y] = polar(th, PAWL.rHinge);
  return { position: [x * MM, y * MM, 0], rotation: [0, 0, th - Math.PI / 2] };
};

const ToothGlow: React.FC<{ glow: number[] }> = ({ glow }) => {
  const pal = usePalette();
  const vis = usePartVisual();
  const geo = useGeometry(toothFaceGeometry);
  const mats = useMemo(
    () => {
      const c = new THREE.Color(pal.pair_b).lerp(new THREE.Color("#FFFFFF"), 0.6);
      return Array.from({ length: HUB_TEETH }, () => new THREE.MeshBasicMaterial({ color: c.clone(), transparent: true, toneMapped: false, depthWrite: false }));
    },
    [pal.pair_b],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  return (
    <>
      {mats.map((m, k) => {
        const g = clamp01(glow[k] ?? 0) * vis.solid; // ALWAYS explicit values
        m.opacity = g;
        return <mesh key={k} geometry={geo} material={m} rotation={[0, 0, k * HUB_PITCH]} visible={g > 0.003} renderOrder={6} />;
      })}
    </>
  );
};

const SpringFlash: React.FC<{ geometry: THREE.BufferGeometry; flash: number }> = ({ geometry, flash }) => {
  const pal = usePalette();
  const vis = usePartVisual();
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: pal.pair_a, transparent: true, toneMapped: false, depthWrite: false }), [pal.pair_a]);
  useEffect(() => () => mat.dispose(), [mat]);
  const o = clamp01(flash) * vis.solid;
  mat.opacity = 0.9 * o;
  return <mesh geometry={geometry} material={mat} scale={[1.35, 1, 1.35]} visible={o > 0.003} renderOrder={7} />;
};

/** The freehub body: as a Ghost it is drawn WITHOUT the inverted-hull outline (a Ghost hull stacks into a milky disc over the ring when seen face-on): only the faint fresnel x-ray, so pawls and teeth stay the clearest thing. */
const BodyMesh: React.FC<{ geometry: THREE.BufferGeometry; color: string }> = ({ geometry, color }) => {
  const vis = usePartVisual();
  return <ToonMesh geometry={geometry} color={color} metal={0.8} extrusionAxis="z" outline={vis.ghost > 0.5 && vis.solid < 0.5 ? false : 0.016} />;
};

export interface RearFreehubProps {
  spec: FreehubSpec;
  /** Angle (rad) of the freehub body / cassette RELATIVE to the wheel (body angle - wheel angle). The ring and the shell are fixed to the wheel. */
  bodyRel: number;
  /** The wheel's own angle (rad): the lift is applied outside the rolling frame. */
  wheelAngle?: number;
}

/** All freehub parts, in the rear wheel's rotating frame (the wheel turns the shell, ring and fixed cog; `bodyRel` turns the body, pawls and springs against them). */
export const RearFreehub: React.FC<RearFreehubProps> = ({ spec, bodyRel, wheelAngle = 0 }) => {
  const { materials } = useBible();
  const pal = usePalette();
  const shell = useGeometry(shellGeometry);
  const ring = useGeometry(ringGeometry);
  const body = useGeometry(bodyGeometry);
  const pawl = useGeometry(pawlGeometry);
  const spring = useGeometry(springGeometry);
  const seat = useGeometry(fixedSeatGeometry);
  const lock = useGeometry(() => extrude(lockringShape(), FIXED.zLock0, FIXED.zLock1, 0.25));
  const pose = asArray(spec.pawlPose, HUB_PAWLS, 1);
  const flash = asArray(spec.springFlash, HUB_PAWLS, 0);
  const glow = spec.toothGlow ?? [];
  const frames = useMemo(() => Array.from({ length: HUB_PAWLS }, (_, j) => hingeFrame(j)), []);
  const bodyRot: [number, number, number] = [0, 0, bodyRel];
  const bodyPos: [number, number, number] = [0, 0, (spec.slide ?? 0) * MM];
  const ringPos: [number, number, number] = [0, 0, (spec.ringSlide ?? 0) * MM];

  const lift = spec.lift;
  const piv = lift?.pivot ?? [0, 0, 0];
  return (
    <group rotation={[0, 0, -wheelAngle]}>
      <group position={lift?.pos ?? [0, 0, 0]}>
        <group rotation={[0, lift?.yaw ?? 0, 0]}>
          <group rotation={[lift?.pitch ?? 0, 0, 0]}>
            <group position={[-piv[0], -piv[1], -piv[2]]}>
              <group rotation={[0, 0, wheelAngle]}>
      <BikePart id="hub_shell_rear" motion={false}>
        <ToonMesh geometry={shell} color={materials.alloy_silver} metal={1} outline={0.016} />
      </BikePart>

      <BikePart id="ratchet_ring" motion={false}>
        <group position={ringPos}>
          <ToonMesh geometry={ring} color={pal.pair_b} extrusionAxis="z" outline={0.02} />
          <ToothGlow glow={glow} />
        </group>
      </BikePart>

      <BikePart id="freehub_body" motion={false}>
        <group position={bodyPos} rotation={bodyRot}>
          <BodyMesh geometry={body} color={materials.steel_dark} />
        </group>
      </BikePart>

      <BikePart id="pawls" motion={false}>
        <group position={bodyPos} rotation={bodyRot}>
          {frames.map((f, j) => (
            <group key={j} position={f.position} rotation={f.rotation}>
              <group rotation={[0, 0, pawlAlpha(pose[j])]}>
                <ToonMesh geometry={pawl} color={materials.polished_silver} metal={1} extrusionAxis="z" outline={0.014} />
              </group>
            </group>
          ))}
        </group>
      </BikePart>

      <BikePart id="pawl_springs" motion={false}>
        <group position={bodyPos} rotation={bodyRot}>
          {frames.map((f, j) => {
            const e = springEnds(clamp01(pose[j]));
            return (
              <group key={j} position={f.position} rotation={f.rotation}>
                <group position={[e.b[0] * MM, e.b[1] * MM, ((PAWL.z0 + PAWL.z1) / 2) * MM]} rotation={[0, 0, e.tilt]} scale={[1, e.len / SPRING.length, 1]}>
                  <ToonMesh geometry={spring} color={materials.steel_mid} metal={1} outline={0.012} thin>
                    <SpringFlash geometry={spring} flash={flash[j]} />
                  </ToonMesh>
                </group>
              </group>
            );
          })}
        </group>
      </BikePart>

      <BikePart id="cog_fixed" motion={false}>
        <ToonMesh geometry={seat} color={materials.alloy_silver} metal={1} extrusionAxis="z" outline={0.014} />
        <Gear teeth={FIXED.teeth} thicknessMm={FIXED.thick} color={materials.polished_silver} metal={1} position={[0, 0, Z_CHAIN * MM]} outline={0.014} highlightTint={0} />
        <ToonMesh geometry={lock} color={materials.steel_mid} metal={1} extrusionAxis="z" outline={0.014} />
      </BikePart>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};

/** FocusPart ids drawn by RearFreehub (for scenes that list them). */
export const FREEHUB_PART_IDS = ["hub_shell_rear", "ratchet_ring", "freehub_body", "pawls", "pawl_springs", "cog_fixed"] as const;
