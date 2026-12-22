// Detailed rear derailleur (Ep03 "The Shift"), opt-in with the Bike prop `rdDetail`: it replaces the simplified `derailleur_rear` part.
// Built like a real road derailleur (see driveline.ts for the geometry): the B-knuckle bolts to the frame's hanger tab behind and below the axle and
// carries the two fixed pins; two black link plates run inboard to the P-knuckle, which carries the two moving pins and the cage pivot; the cage
// (two plates, two pulleys) hangs below. Black anodized body and cage, silver pins and bolts as accents, one steel coil for the return spring.
// Parts (parts.ts; all tagged "derailleur_rear" too, so a state / highlight on that old id still reaches them):
//   guide_pulley / tension_pulley  11-tooth jockey wheels (black) with flanges and a silver centre bolt; they spin with the chain
//   rd_cage                        the two cage plates (black), swinging about the P-knuckle
//   rd_parallelogram               the two link plates (black; the outer one is the wide "face" of the body) + four small silver pins on slanted axes
//   rd_knuckles                    the frame's hanger tab (alloy), the B-knuckle (hanger boss, neck, pin bosses, barrel adjuster) and the P-knuckle (pin bosses, cage pivot)
//   rd_springs                     the parallelogram return spring (a coil between the two link plates, diagonal from the inner link's fixed pin to the outer link's moving pin, so mostly
//                                  hidden from the side) and the cage spring (coil round the P-knuckle's pivot)
//   limit_screws                   the two limit screws (H, L) side by side on the back of the B-knuckle neck
// Pose: one number from the drive, `dz` (sideways offset of the chain plane), gives the linkage (driveline.ts rdLinkAt: pins, cage pivot);
// the cage angle phi and the pulley angles are the Drive's own (the same ones the chain was solved with), so the pulleys sit exactly where
// the chain path puts them. Everything is a function of the props; nothing animates by itself.
import React from "react";
import * as THREE from "three";
import { Gear, MM, ToonMesh, rootRadiusMm, useBible } from "../../../../shared";
import { BikePart } from "./BikePart";
import { JOCKEY_TEETH, REAR_AXLE, Z_CHAIN } from "./dims";
import { RD, RD_CAGE_OFFSET, RD_PIVOT_Z, rdLinkAt, type Drive } from "./driveline";
import { ball, cylZ, extrude, merge, roundBox, slot, tube, world, type V3 } from "./geom";
import { useGeometry } from "./hooks";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ax = REAR_AXLE[0];
const ay = REAR_AXLE[1];
/** Point given relative to the rear axle (mm) -> bike frame. */
const A = (x: number, y: number, z: number): V3 => [ax + x, ay + y, z];

// --- fixed layout of the B-knuckle (mm, bike frame; z = lateral) ------------------------------------------------------------------
/** Link pose on cog 11: the pins and the pin axis (unit) the static bodies are built from. */
const LINK0 = rdLinkAt(0);
const AXIS: V3 = LINK0.axis;
/** Point + k along the pin axis. */
const along = (p: V3, k: number): V3 => [p[0] + AXIS[0] * k, p[1] + AXIS[1] * k, p[2] + AXIS[2] * k];
const mid3 = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** Hanger bolt: where the derailleur bolts to the frame's hanger tab (behind and below the axle; the tab runs from the dropout to here). */
const HANGER: V3 = [ax - 38, ay - 13, 0];
const HANGER_TAB = [62, 68.6] as const; // the frame's tab (z)
const HANGER_BOSS = [68.6, 75.6] as const; // the B-knuckle's boss on the tab's outer face
const HANGER_Z = (HANGER_BOSS[0] + HANGER_BOSS[1]) / 2;
/** Link plate faces and knuckle bodies along the pin axis (mm, 0 = pin centre): plates -2..+1, knuckle bosses +1.8..+13, pin heads outboard at -3.4. */
const PLATE = [-2, 1] as const;
const BOSS = [1.8, 13] as const;
/** Where the shift cable enters: the tip of the barrel adjuster on the back of the B-knuckle (bike frame, mm). Route the cable end here. */
export const RD_CABLE_ENTRY: V3 = [LINK0.pins[1][0] - 17, LINK0.pins[1][1] - 5, LINK0.pins[1][2] + 6];
const ADJ_FROM: V3 = [LINK0.pins[1][0] - 8, LINK0.pins[1][1] - 3, LINK0.pins[1][2] + 6];

const CAGE_PLATE_T = 2.0;
/** Cage plate faces relative to the cage pivot (z): outer plate outboard of the chain plane, inner plate inboard. */
const PL_OUT = [-6.8, -4.8] as const;
const PL_IN = [-17.2, -15.2] as const;
/** Chain plane relative to the cage pivot (z). */
const CHAIN_LOCAL_Z = Z_CHAIN - RD_PIVOT_Z;

// --- geometry ----------------------------------------------------------------------------------------------------

/** Outline (mm) of a plate hanging down from (0,0): top circle r0 at the origin, bottom circle r1 at (0,-d), joined by the outer tangents. */
const taperedOutline = (r0: number, r1: number, d: number): [number, number][] => {
  const a = Math.asin((r0 - r1) / d); // tangent normal n = (cos(-a), sin(-a)) on the right, mirrored on the left
  const nr = -a;
  const nl = Math.PI - nr;
  const pts: [number, number][] = [];
  const arc = (cx: number, cy: number, r: number, from: number, to: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const t = from + ((to - from) * i) / n;
      pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
  };
  arc(0, 0, r0, nr, nl, 20);
  arc(0, -d, r1, nl, nr + Math.PI * 2, 16);
  return pts;
};

/** Cage plates in the cage frame: origin = cage pivot, the cage hangs straight down (+y up). Both pulley centres lie on the y axis. */
const cagePlates = () => {
  const d = RD.pivotToGuide + RD.guideToTension;
  return merge([
    extrude(taperedOutline(12.5, 11, d), PL_OUT[0], PL_OUT[1], 0.3),
    extrude(taperedOutline(10, 11, d - 6).map(([x, y]) => [x, y - 6] as [number, number]), PL_IN[0], PL_IN[1], 0.3),
  ]);
};

/** A jockey wheel in its own frame (origin = its axle, z = 0 on the chain plane): the toothed wheel is a Gear; this is its flanges. */
const pulleyFlanges = () => {
  const r = rootRadiusMm(JOCKEY_TEETH) - 0.6;
  return merge([cylZ(0, 0, 1.3, 2.3, r, 36), cylZ(0, 0, -2.3, -1.3, r, 36), cylZ(0, 0, -1.4, 1.4, 8.5, 24)]);
};
/** Centre bolt of a jockey wheel: shaft through the cage plates, a big head outboard, a nut inboard (frame of the pulley, z relative to the chain plane). */
const pulleyBolt = () => {
  const outerFace = PL_OUT[1] - CHAIN_LOCAL_Z; // z (pulley frame) of the outer plate's outboard face
  const innerFace = PL_IN[0] - CHAIN_LOCAL_Z; // z of the inner plate's inboard face
  return merge([
    cylZ(0, 0, innerFace - 0.2, outerFace + 0.2, 3.2, 14),
    cylZ(0, 0, outerFace, outerFace + 1.8, 5.2, 18),
    cylZ(0, 0, innerFace - 1.8, innerFace, 4.6, 6),
  ]);
};

/** A link plate in its own frame: x along the link (pin to pin), z along the pin axis. */
const linkPlate = (len: number, r: number, z0: number, z1: number) => slot([0, 0], [len, 0], r, z0, z1);
/** One pivot pin (axis z, shared by all four): a small silver shaft with a flat head outboard of the plate and a nut behind the knuckle. */
const pinGeometry = () => merge([cylZ(0, 0, -3.3, 13.8, 2.3, 14), cylZ(0, 0, -3.4, PLATE[0], 4.0, 16), cylZ(0, 0, 12.6, 14.4, 3.3, 6)]);

/** One pin boss of a knuckle: a short solid cylinder round the pin axis, behind the link plate (axis = the pin axis). */
const pinBoss = (p: V3, r: number) => tube(along(p, BOSS[0]), along(p, BOSS[1]), r, r, 22);

/** P-knuckle in the cage frame (origin = cage pivot): pin bosses of both pins, the web between them, and the lug down to the cage pivot housing. */
const pKnuckleBody = (s: V3) => {
  const p1: V3 = [-RD_CAGE_OFFSET[0], -RD_CAGE_OFFSET[1], -RD_CAGE_OFFSET[2]];
  const p2: V3 = [p1[0] + s[0], p1[1] + s[1], p1[2] + s[2]];
  const w1 = along(p1, 7.4);
  const w2 = along(p2, 7.4);
  const housing: V3 = [0, 0, 3];
  return merge([
    pinBoss(p1, 8.4),
    pinBoss(p2, 7.2),
    tube(w1, w2, 6.6, 6.6, 16), // web between the two pin bosses
    tube(housing, w1, 6.9, 6.9, 16), // lug: cage pivot housing -> pin 1 boss
    tube(housing, w2, 6.2, 6.2, 16),
    cylZ(0, 0, PL_OUT[1], 9, 7.6, 28), // cage pivot housing (axis = the cage pivot)
  ]);
};
const pKnuckleBolt = () => merge([cylZ(0, 0, 9, 11.6, 4.8, 6)]);

/** The frame's hanger tab (alloy): from the dropout (rear axle) back to the hanger bolt, outboard of the dropout's inner face. */
const hangerTab = () => merge([slot([ax - 14, ay - 4], [HANGER[0], HANGER[1]], 7.2, HANGER_TAB[0], HANGER_TAB[1])]);

const bKnuckleBlack = () => {
  const [b1, b2] = LINK0.pins;
  const w1 = along(b1, 7.4);
  const w2 = along(b2, 7.4);
  const boss: V3 = [HANGER[0], HANGER[1], HANGER_Z];
  return merge([
    cylZ(HANGER[0], HANGER[1], HANGER_BOSS[0], HANGER_BOSS[1], 10.8, 30), // B-knuckle boss round the hanger bolt
    tube(boss, w1, 9, 8.2, 20), // neck: boss -> pin 1 boss
    pinBoss(b1, 8.6),
    pinBoss(b2, 7.4),
    tube(w1, w2, 6.8, 6.8, 16), // web between the two fixed pins
    ball(w1, 8.2, 16),
  ]);
};
const bKnuckleSilver = () =>
  merge([
    cylZ(HANGER[0], HANGER[1], HANGER_BOSS[1], HANGER_BOSS[1] + 3, 5.2, 6), // hanger bolt head
    tube(ADJ_FROM, RD_CABLE_ENTRY, 3.2, 3.2, 12), // barrel adjuster
    tube(RD_CABLE_ENTRY, [RD_CABLE_ENTRY[0] - 2.6, RD_CABLE_ENTRY[1] - 0.8, RD_CABLE_ENTRY[2]], 4.2, 4.2, 12), // its knurled end cap
  ]);

/** Where the two limit screws sit (mm, bike frame; the B-knuckle is fixed to the hanger, so this does not move with the shift): for callouts. */
export const LIMIT_SCREWS_AT: V3 = (() => {
  const m = mid3(along(LINK0.pins[0], 7.4), [HANGER[0], HANGER[1], HANGER_Z]);
  return [m[0] - 7.6 - 1, m[1], m[2]];
})();

/** Limit screws (axis -x, side by side along z on the back of the neck): threaded shank + a round head each. */
const limitScrews = () => {
  const [b1] = LINK0.pins;
  const m = mid3(along(b1, 7.4), [HANGER[0], HANGER[1], HANGER_Z]);
  const one = (z: number) => {
    const x = m[0] - 7.6;
    return merge([tube([x + 3, m[1], z], [x - 2.2, m[1], z], 1.9, 1.9, 10), tube([x - 2.2, m[1], z], [x - 5, m[1], z], 3.5, 3.5, 14)]);
  };
  return merge([one(m[2] - 4.8), one(m[2] + 4.8)]);
};

/** A coil spring along +Y (mm): axis through the origin, `length` long. */
const coilAlongY = (coilR: number, wireR: number, turns: number, length: number) => {
  const n = 12 * Math.ceil(turns);
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const ang = t * turns * Math.PI * 2;
    return new THREE.Vector3(coilR * Math.cos(ang), length * t, coilR * Math.sin(ang));
  });
  return world(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24 * Math.ceil(turns), wireR, 7, false));
};
const RETURN_SPRING_LEN = 40;
/** The return spring is slim: it lies in the gap between the two link plates (the plates are 24 mm apart, minus their widths). */
const returnSpring = () => coilAlongY(2.7, 0.8, 9, RETURN_SPRING_LEN);
/** The cage spring: a coil about the cage pivot axis (z), between the plate and the knuckle's cap. */
const cageSpring = () => {
  const turns = 4.5;
  const n = 12 * 5;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const ang = t * turns * Math.PI * 2;
    return new THREE.Vector3(9.4 * Math.cos(ang), 9.4 * Math.sin(ang), -3.2 + 9.2 * t);
  });
  return world(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24 * 5, 0.95, 7, false));
};

// --- pose --------------------------------------------------------------------------------------------------------

export interface RdPoseInput {
  /** Drive the derailleur follows (and, while shifting, the drive it morphs to with `t`). */
  A: Drive;
  B?: Drive;
  t: number;
  /** Chain wheel angles (rad, world) of the guide and tension pulleys. */
  guideAngle: number;
  tensionAngle: number;
}

const vec3 = (v: V3) => new THREE.Vector3(v[0], v[1], v[2]);
const q0 = new THREE.Quaternion();
/** Quaternion that maps local z to `axis` and local x as close as possible to `xHint`. */
const basisQ = (xHint: THREE.Vector3, axis: THREE.Vector3): THREE.Quaternion => {
  const x = xHint.clone().sub(axis.clone().multiplyScalar(xHint.dot(axis))).normalize();
  const y = axis.clone().cross(x);
  return q0.clone().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, axis));
};
const asTuple = (v: THREE.Vector3): [number, number, number] => [v.x * MM, v.y * MM, v.z * MM];
const tupleMM = (v: V3): [number, number, number] => [v[0] * MM, v[1] * MM, v[2] * MM];
const quatTuple = (q: THREE.Quaternion): [number, number, number, number] => [q.x, q.y, q.z, q.w];

/** Everything every part needs, computed once per render from the drive pose. */
const usePose = ({ A: dA, B: dB, t, guideAngle, tensionAngle }: RdPoseInput) => {
  const dz = lerp(dA.cogZ, dB ? dB.cogZ : dA.cogZ, t) - Z_CHAIN; // mm, <= 0: towards the spokes
  const phi = lerp(dA.cageAngle, dB ? dB.cageAngle : dA.cageAngle, t);
  const link = rdLinkAt(dz);
  const cage = link.cage;
  const [b1, b2, p1, p2] = link.pins;
  const axis = vec3(link.axis);
  const link1 = vec3(p1).sub(vec3(b1));
  const link2 = vec3(p2).sub(vec3(b2));
  return { dz, phi, link, cage, b1, b2, p1, p2, axis, link1, link2, guideAngle, tensionAngle };
};

/** The cage frame: origin = cage pivot (bike frame), rotated by the cage angle (the cage hangs straight down at phi = 0). */
const CageFrame: React.FC<{ cage: V3; phi: number; children: React.ReactNode }> = ({ cage, phi, children }) => (
  <group position={tupleMM(cage)}>
    <group rotation={[0, 0, phi]}>{children}</group>
  </group>
);

export const RearDerailleurDetail: React.FC<RdPoseInput> = (input) => {
  const { materials } = useBible();
  const pose = usePose(input);
  const { phi, cage, b1, b2, p1, p2, axis, link1, link2 } = pose;
  const sVec = React.useMemo(() => {
    const l = rdLinkAt(0).pins;
    return [l[3][0] - l[2][0], l[3][1] - l[2][1], l[3][2] - l[2][2]] as V3;
  }, []);

  const plates = useGeometry(cagePlates);
  const flanges = useGeometry(pulleyFlanges);
  const bolt = useGeometry(pulleyBolt);
  const pin = useGeometry(pinGeometry);
  const bBlack = useGeometry(bKnuckleBlack);
  const bSilver = useGeometry(bKnuckleSilver);
  const pBody = useGeometry(() => pKnuckleBody(sVec), [sVec]);
  const pBolt = useGeometry(pKnuckleBolt);
  const screws = useGeometry(limitScrews);
  const retSpring = useGeometry(returnSpring);
  const cSpring = useGeometry(cageSpring);
  const tab = useGeometry(hangerTab);
  const outerPlate = useGeometry(() => linkPlate(link1.length(), 9.4, PLATE[0], PLATE[1]), [Math.round(link1.length() * 100)]);
  const innerPlate = useGeometry(() => linkPlate(link2.length(), 8.2, PLATE[0], PLATE[1]), [Math.round(link2.length() * 100)]);

  const qAxis = basisQ(new THREE.Vector3(1, 0, 0), axis);
  const qLink1 = basisQ(link1.clone().normalize(), axis);
  const qLink2 = basisQ(link2.clone().normalize(), axis);

  // parallelogram return spring: the short diagonal from the inner link's fixed pin B2 to the outer link's moving pin P1, in the plane of the link plates
  // (halfway through their thickness), between the two links, its ends on the pins. The outer plate hides most of it from the side.
  const mid = axis.clone().multiplyScalar((PLATE[0] + PLATE[1]) / 2);
  const sA = vec3(b2).add(mid);
  const sB = vec3(p1).add(mid);
  const sDir = sB.clone().sub(sA);
  const sLen = sDir.length();
  const qSpring = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sDir.clone().normalize());
  // cage spring winds up as the cage swings forward (wound = 1 at the far end of its travel)
  const wound = Math.min(1, Math.max(0, (phi + 0.25) / 1.7));
  const cageSpringScale = 1 - 0.13 * wound;

  const pulley = (id: "guide_pulley" | "tension_pulley", y: number, angle: number) => (
    <BikePart id={id}>
      <CageFrame cage={cage} phi={phi}>
        <group position={[0, -y * MM, CHAIN_LOCAL_Z * MM]}>
          <Gear teeth={JOCKEY_TEETH} thicknessMm={2.4} color={materials.jockey_black} angle={angle - phi} outline={0.012} highlightHull={false} />
          <ToonMesh geometry={flanges} color={materials.jockey_black} extrusionAxis="z" outline={0.01} highlightHull={false} />
          <ToonMesh geometry={bolt} color={materials.polished_silver} metal={1} extrusionAxis="z" outline={0.01} highlightHull={false} />
        </group>
      </CageFrame>
    </BikePart>
  );

  return (
    <>
      {pulley("guide_pulley", RD.pivotToGuide, pose.guideAngle)}
      {pulley("tension_pulley", RD.pivotToGuide + RD.guideToTension, pose.tensionAngle)}

      <BikePart id="rd_cage">
        <CageFrame cage={cage} phi={phi}>
          <ToonMesh geometry={plates} color={materials.anodized_black} extrusionAxis="z" outline={0.016} />
        </CageFrame>
      </BikePart>

      <BikePart id="rd_parallelogram">
        {/* the two link plates (black), each from its fixed pin on the B-knuckle to its moving pin on the P-knuckle; the outer one is the wide face */}
        <group position={tupleMM(b1)} quaternion={quatTuple(qLink1)}>
          <ToonMesh geometry={outerPlate} color={materials.anodized_black} extrusionAxis="z" outline={0.016} rimScale={0.4} rimStart={0.55} />
        </group>
        <group position={tupleMM(b2)} quaternion={quatTuple(qLink2)}>
          <ToonMesh geometry={innerPlate} color={materials.anodized_black} extrusionAxis="z" outline={0.016} rimScale={0.4} rimStart={0.55} />
        </group>
        {[b1, b2, p1, p2].map((p, i) => (
          <group key={i} position={tupleMM(p)} quaternion={quatTuple(qAxis)}>
            <ToonMesh geometry={pin} color={materials.polished_silver} metal={1} extrusionAxis="z" outline={0.012} highlightHull={false} />
          </group>
        ))}
      </BikePart>

      <BikePart id="rd_knuckles">
        <ToonMesh geometry={tab} color={materials.alloy_silver} metal={1} extrusionAxis="z" outline={0.014} />
        <ToonMesh geometry={bBlack} color={materials.anodized_black} outline={0.016} />
        <ToonMesh geometry={bSilver} color={materials.polished_silver} metal={1} outline={0.012} highlightHull={false} />
        <group position={tupleMM(cage)}>
          <ToonMesh geometry={pBody} color={materials.anodized_black} outline={0.016} />
          <ToonMesh geometry={pBolt} color={materials.polished_silver} metal={1} outline={0.012} highlightHull={false} />
        </group>
      </BikePart>

      <BikePart id="rd_springs">
        <group position={asTuple(sA)} quaternion={quatTuple(qSpring)} scale={[1, sLen / RETURN_SPRING_LEN, 1]}>
          <ToonMesh geometry={retSpring} color={materials.steel_mid} metal={1} outline={0.012} thin />
        </group>
        <group position={tupleMM(cage)} scale={[cageSpringScale, cageSpringScale, 1]}>
          <ToonMesh geometry={cSpring} color={materials.steel_mid} metal={1} outline={0.012} thin />
        </group>
      </BikePart>

      <BikePart id="limit_screws">
        <ToonMesh geometry={screws} color={materials.steel_mid} outline={0.01} highlightHull={false} />
      </BikePart>
    </>
  );
};

/** Ids drawn by RearDerailleurDetail. */
export const RD_DETAIL_PART_IDS = ["guide_pulley", "tension_pulley", "rd_cage", "rd_parallelogram", "rd_knuckles", "rd_springs", "limit_screws", "shifter_right"] as const;
