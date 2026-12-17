// Procedural bicycle sprocket geometry. Real ISO chain dimensions, so a 50T ring and an 11T cog have the
// correct relative size. World units: 1 unit = 100 mm (see MM), so a 50T ring (~101 mm pitch radius) is ~1.0 unit.
import * as THREE from "three";

/** World units per millimetre. */
export const MM = 0.01;
/** 1/2" bicycle chain pitch. */
export const CHAIN_PITCH_MM = 12.7;
/** Roller diameter of a 1/2" x 3/32" bicycle chain. */
export const ROLLER_DIAMETER_MM = 7.75;

/** Pitch-circle radius (where chain rollers sit) in mm: p / (2 sin(pi/N)). */
export const pitchRadiusMm = (teeth: number): number => CHAIN_PITCH_MM / (2 * Math.sin(Math.PI / teeth));
/** Tip radius in mm (ISO 606 style: OD = p (0.6 + cot(pi/N))). */
export const tipRadiusMm = (teeth: number): number => 0.3 * CHAIN_PITCH_MM + (CHAIN_PITCH_MM / 2) / Math.tan(Math.PI / teeth);
/** Root radius in mm (bottom of the roller seat). */
export const rootRadiusMm = (teeth: number): number => pitchRadiusMm(teeth) - ROLLER_DIAMETER_MM / 2 - 0.1;

type V2 = [number, number];

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, maxStep = 0.12): V2[] => {
  const steps = Math.max(3, Math.ceil(Math.abs(a1 - a0) / maxStep));
  const out: V2[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
};

export interface GearPockets {
  /** Number of spider arms (= number of pockets). 5 is the classic crankset look. */
  count: number;
  armWidthMm: number;
  /** Inner radius of the pockets (outside the hub), mm. */
  innerRadiusMm: number;
  /** Outer radius of the pockets, mm (should stay inside the tooth root, leaving a rim). */
  outerRadiusMm: number;
  cornerRadiusMm?: number;
  /** Rotation of the first arm, radians. */
  phase?: number;
}

export interface GearHoles {
  count: number;
  radiusMm: number;
  atRadiusMm: number;
  phase?: number;
}

export interface GearOptions {
  teeth: number;
  /** Plate thickness in mm. Stylised thicker than a real ring (~2 mm) so it reads on a phone. Default 6. */
  thicknessMm?: number;
  /** Spider-arm cutouts between arms. */
  pockets?: GearPockets;
  /** Round holes (bolt holes, lightening holes). */
  holes?: GearHoles[];
}

/**
 * 2D sprocket outline in world units. Roller seats (valleys) are centred on angles k * 2pi/N, k = 0..N-1,
 * so rotating the gear by psi puts valleys at psi + k * 2pi/N (the chain code relies on this).
 */
export const createGearShape = ({ teeth, pockets, holes = [] }: GearOptions): THREE.Shape => {
  const R = pitchRadiusMm(teeth);
  const rho = ROLLER_DIAMETER_MM / 2 + 0.1; // seat radius slightly larger than the roller
  const rTip = tipRadiusMm(teeth);
  const step = (Math.PI * 2) / teeth;
  const seatHalf = (75 * Math.PI) / 180;
  const tipHalfAngle = 0.6 / rTip;

  const pts: V2[] = [];
  for (let k = 0; k < teeth; k++) {
    const th = k * step;
    const er: V2 = [Math.cos(th), Math.sin(th)];
    const et: V2 = [-Math.sin(th), Math.cos(th)];
    // roller seat: lower arc of the roller circle, swept in +tangent direction
    for (let i = 0; i <= 8; i++) {
      const phi = -seatHalf + (2 * seatHalf * i) / 8;
      pts.push([
        R * er[0] + rho * (-er[0] * Math.cos(phi) + et[0] * Math.sin(phi)),
        R * er[1] + rho * (-er[1] * Math.cos(phi) + et[1] * Math.sin(phi)),
      ]);
    }
    // tooth tip (flat, narrow), centred halfway to the next valley
    const tl = th + step / 2 - tipHalfAngle;
    const tr = th + step / 2 + tipHalfAngle;
    pts.push([rTip * Math.cos(tl), rTip * Math.sin(tl)]);
    pts.push([rTip * Math.cos(tr), rTip * Math.sin(tr)]);
  }

  const s = MM;
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, y * s)));

  if (pockets) {
    const { count, armWidthMm, innerRadiusMm: rIn, outerRadiusMm: rOut, cornerRadiusMm: f = 5, phase = 0 } = pockets;
    const w = armWidthMm / 2;
    const cxIn = Math.sqrt((rIn + f) ** 2 - (w + f) ** 2);
    const cxOut = Math.sqrt((rOut - f) ** 2 - (w + f) ** 2);
    const phiIn = Math.atan2(w + f, cxIn);
    const phiOut = Math.atan2(w + f, cxOut);
    const rot = (a: number, x: number, y: number): V2 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    for (let i = 0; i < count; i++) {
      const a0 = phase + (i * Math.PI * 2) / count;
      const a1 = a0 + (Math.PI * 2) / count;
      const loop: V2[] = [];
      // L1 (arm i side), outward
      loop.push(rot(a0, cxIn, w));
      loop.push(rot(a0, cxOut, w));
      // outer-left fillet
      const cf0 = rot(a0, cxOut, w + f);
      loop.push(...arc(cf0[0], cf0[1], f, a0 - Math.PI / 2, a0 + phiOut));
      // outer arc, CCW
      loop.push(...arc(0, 0, rOut, a0 + phiOut, a1 - phiOut));
      // outer-right fillet
      const cf1 = rot(a1, cxOut, -(w + f));
      loop.push(...arc(cf1[0], cf1[1], f, a1 - phiOut, a1 + Math.PI / 2));
      // L2 inward
      loop.push(rot(a1, cxOut, -w));
      loop.push(rot(a1, cxIn, -w));
      // inner-right fillet
      const cf2 = rot(a1, cxIn, -(w + f));
      loop.push(...arc(cf2[0], cf2[1], f, a1 + Math.PI / 2, a1 - phiIn + Math.PI));
      // inner arc, CW
      loop.push(...arc(0, 0, rIn, a1 - phiIn, a0 + phiIn));
      // inner-left fillet
      const cf3 = rot(a0, cxIn, w + f);
      loop.push(...arc(cf3[0], cf3[1], f, a0 + phiIn + Math.PI, a0 + (3 * Math.PI) / 2));
      shape.holes.push(new THREE.Path(loop.map(([x, y]) => new THREE.Vector2(x * s, y * s))));
    }
  }

  for (const h of holes) {
    for (let i = 0; i < h.count; i++) {
      const a = (h.phase ?? 0) + (i * Math.PI * 2) / h.count;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * h.atRadiusMm * s, Math.sin(a) * h.atRadiusMm * s, h.radiusMm * s, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }
  return shape;
};

/** Extruded sprocket, axis along Z, centred on z = 0, in world units. */
export const createGearGeometry = (opts: GearOptions): THREE.ExtrudeGeometry => {
  const depth = (opts.thicknessMm ?? 6) * MM;
  const g = new THREE.ExtrudeGeometry(createGearShape(opts), { depth, bevelEnabled: false, steps: 1, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  return g;
};

/** Tapered crank arm: big circle (radius r0) at the origin, small circle (r1) at (length, 0). Extruded along Z. */
export const createCrankArmGeometry = (lengthMm: number, r0Mm: number, r1Mm: number, thicknessMm: number): THREE.ExtrudeGeometry => {
  const s = MM;
  const alpha = Math.asin((r0Mm - r1Mm) / lengthMm);
  const top = Math.PI / 2 - alpha;
  const pts: V2[] = [];
  pts.push(...arc(lengthMm, 0, r1Mm, -top, top));
  pts.push(...arc(0, 0, r0Mm, top, 2 * Math.PI - top));
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, y * s)));
  const depth = thicknessMm * s;
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
};
