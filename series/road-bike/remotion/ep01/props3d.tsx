// Small 3D props that only the episode scenes use: the distance ruler, the brake spark, the teaser's floating ratchet ring and the glow ring on the rear hub.
// All palette colors come from the bible (diagram colors pair_a / pair_b, card_bg).
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useBible, usePalette } from "../../../../shared";
import { HUB_PAWLS, HUB_TEETH } from "../bike/dims";

const useMat = (color: string, opacity = 1) => {
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, depthWrite: opacity >= 1 }), [color, opacity]);
  useEffect(() => () => m.dispose(), [m]);
  return m;
};

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

export interface RulerProps {
  /** X range (world units) the ruler covers on the road; it is drawn from `x0` to `x1`. */
  x0: number;
  x1: number;
  /** Z of the ruler's centre line (on the road, beside the bike) and the road level. */
  z: number;
  /** World units per metre on the ruler (1 unit = 100 mm, so 10). */
  perMetre?: number;
}

/**
 * Distance ruler lying on the road along the dashed line: a teal strip with a tick every metre (pair_b = a diagram color) and
 * taller end caps. Built from unit boxes, so a frame-driven length costs nothing.
 */
export const Ruler: React.FC<RulerProps> = ({ x0, x1, z, perMetre = 10 }) => {
  const pal = usePalette();
  const strip = useMat(pal.pair_b);
  const tick = useMat(pal.stage_line);
  const cap = useMat(pal.card_bg);
  const len = Math.max(0.001, x1 - x0);
  // Ticks are painted on the road: they start at the trailing end `x0` and ride along with it.
  const ticks: number[] = [];
  for (let m = 0; x0 + m * perMetre <= x1 + 1e-6; m++) ticks.push(x0 + m * perMetre);
  return (
    <group position={[0, 0.02, z]}>
      <mesh geometry={boxGeo} material={strip} position={[(x0 + x1) / 2, 0, 0]} scale={[len, 0.04, 0.9]} />
      {ticks.map((x, i) => (
        <mesh key={i} geometry={boxGeo} material={tick} position={[x, 0.03, 0]} scale={[0.22, 0.05, 1.5]} />
      ))}
      <mesh geometry={boxGeo} material={cap} position={[x1, 0.1, 0]} scale={[0.5, 0.2, 2.1]} />
      <mesh geometry={boxGeo} material={cap} position={[x0, 0.1, 0]} scale={[0.5, 0.2, 2.1]} />
    </group>
  );
};

export interface SparksProps {
  /** Seconds since the spark started (<= 0 or > 0.5: nothing drawn). */
  t: number;
  position: [number, number, number];
}

const SPARK_DIRS: [number, number, number][] = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.3;
  const r = 0.55 + 0.45 * ((i * 7) % 5) / 4;
  return [Math.cos(a) * r, Math.sin(a) * r + 0.3, ((i % 3) - 1) * 0.5];
});

/** A burst of small off-white sparks (bible `card_bg`: `gold` is reserved for the caption Live highlight) where the pads grab the rim. */
export const Sparks: React.FC<SparksProps> = ({ t, position }) => {
  const pal = usePalette();
  const mat = useMat(pal.card_bg);
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.09, 0), []);
  useEffect(() => () => geo.dispose(), [geo]);
  if (t <= 0 || t > 0.5) return null;
  const k = t / 0.5;
  return (
    <group position={position}>
      {SPARK_DIRS.map((d, i) => (
        <mesh key={i} geometry={geo} material={mat} position={[d[0] * 5 * k, d[1] * 5 * k - 6 * k * k, d[2] * 2 * k]} scale={1 - 0.85 * k} />
      ))}
    </group>
  );
};

export const RATCHET_TEETH = HUB_TEETH; // = 24, canon (the new Ep02 hub parts in bike/Freehub.tsx use the same number)
/** Pitch of the ratchet teeth (rad). */
export const RATCHET_STEP = (Math.PI * 2) / RATCHET_TEETH;
/** Number of spring pawls riding the ratchet ring. */
export const PAWLS = HUB_PAWLS; // = 3
/**
 * The ratchet (a simplified freehub cutaway), world units (1 = 100 mm): a clean ROUND ring with fine saw teeth on its INSIDE, and the three short spring-loaded pawls sit INSIDE it
 * (on a small carrier hub between the axle and the ring), each tilted so its tip leans on the teeth. Nothing sticks out of the ring: it fits in the freehub body (radius 0.165).
 */
const R_OUT = 0.15; // ring outside (a clean circle)
const R_ROOT = 0.118; // tooth roots (the ring wall is R_ROOT..R_OUT)
const R_TIP = 0.097; // tooth tips
const R_CARRIER = 0.068; // the pawl carrier disc
const R_HOLE = 0.022; // axle hole
const RING_Z = 0.07;

const polar = (ang: number, r: number): [number, number] => [r * Math.cos(ang), r * Math.sin(ang)];
const toothShape = (i: number): THREE.Shape => {
  const a0 = i * RATCHET_STEP;
  const sh = new THREE.Shape();
  // internal saw tooth: a ramp inwards to the tip over 85% of the pitch, then a straight drop (overlaps the ring wall a little)
  const pts = [polar(a0, R_ROOT + 0.006), polar(a0, R_ROOT), polar(a0 + RATCHET_STEP * 0.85, R_TIP), polar(a0 + RATCHET_STEP, R_ROOT), polar(a0 + RATCHET_STEP, R_ROOT + 0.006)];
  sh.moveTo(...pts[0]);
  for (const q of pts.slice(1)) sh.lineTo(...q);
  sh.closePath();
  return sh;
};
/** A pawl in its own frame: a short tapered tongue, its pivot on the carrier (radius ~0.078) leaning outwards at ~35 degrees to the radius, tip at radius ~0.104. */
const PAWL_PIVOT: [number, number] = [0.078, -0.012];
const pawlShape = (): THREE.Shape => {
  const sh = new THREE.Shape();
  sh.moveTo(0.072, -0.024);
  sh.lineTo(0.088, -0.004);
  sh.lineTo(0.106, 0.026);
  sh.lineTo(0.1, 0.032);
  sh.lineTo(0.074, 0.01);
  sh.closePath();
  return sh;
};
/** The pawl's spring: a small zig-zag between the carrier and the back of the pawl. */
const springCurve = (): THREE.CatmullRomCurve3 => {
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3(0.056 + k * 0.0075, 0.021 - k * 0.0035 + (k % 2 === 0 ? 1 : -1) * 0.007 * (k === 0 || k === 6 ? 0 : 1), 0));
  return new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1);
};

export interface FreehubCoreProps {
  /** 0..1 fade-in (the cutaway reveals it). */
  appear: number;
  /** Rotation (rad) of the pawl carrier inside the ring: the hub shell turns around the carrier while the wheel coasts (slowed right down, one step per tick). */
  phi: number;
  /** Per tooth 0..1: lit by a tick (dark teal -> bright teal, fading). */
  glow: number[];
  /** Per pawl 0..1: lifted over a tooth (it snaps back with the tick). */
  kick: number[];
  /** Gentle teal pulse 0..1 (end hold). */
  pulse: number;
}

/**
 * "The click was inside all along": the freehub's ratchet ring with spring pawls inside it (axis +Z, the scene places it inside the rear hub).
 * Solid and teal (bible pair_b: the teaser's diagram colour): unlit = dark teal, lit = bright teal. The wheel's hub / cassette are Ghost around it; each tick lights one tooth and flicks one pawl.
 */
export const FreehubCore: React.FC<FreehubCoreProps> = ({ appear, phi, glow, kick, pulse }) => {
  const pal = usePalette();
  const { look } = useBible();
  const ring = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, R_OUT, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, R_ROOT + 0.004, 0, Math.PI * 2, true);
    sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: RING_Z, bevelEnabled: false, curveSegments: 64 });
    g.translate(0, 0, -RING_Z / 2);
    return g;
  }, []);
  const ringHull = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, R_OUT + 0.012, 0, Math.PI * 2, false);
    const g = new THREE.ExtrudeGeometry(sh, { depth: RING_Z, bevelEnabled: false, curveSegments: 64 });
    g.translate(0, 0, -RING_Z / 2 - 0.005);
    return g;
  }, []);
  const carrier = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, R_CARRIER, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, R_HOLE, 0, Math.PI * 2, true);
    sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 48 });
    g.translate(0, 0, -0.025);
    return g;
  }, []);
  const carrierHull = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, R_CARRIER + 0.01, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, R_HOLE - 0.008, 0, Math.PI * 2, true);
    sh.holes.push(h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 48 });
    g.translate(0, 0, -0.025 - 0.01);
    return g;
  }, []);
  const teeth = useMemo(
    () =>
      Array.from({ length: RATCHET_TEETH }, (_, i) => {
        const g = new THREE.ExtrudeGeometry(toothShape(i), { depth: RING_Z, bevelEnabled: false });
        g.translate(0, 0, -RING_Z / 2);
        return g;
      }),
    [],
  );
  const pawl = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(pawlShape(), { depth: 0.05, bevelEnabled: false });
    g.translate(0, 0, -0.025 + 0.012);
    return g;
  }, []);
  const pawlHull = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(pawlShape(), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.01, bevelSegments: 1 });
    g.translate(0, 0, -0.025 - 0.004);
    return g;
  }, []);
  const spring = useMemo(() => new THREE.TubeGeometry(springCurve(), 20, 0.0045, 6, false), []);
  useEffect(() => () => { ring.dispose(); ringHull.dispose(); carrier.dispose(); carrierHull.dispose(); teeth.forEach((g) => g.dispose()); pawl.dispose(); pawlHull.dispose(); spring.dispose(); }, [ring, ringHull, carrier, carrierHull, teeth, pawl, pawlHull, spring]);

  const teal = useMemo(() => new THREE.Color(pal.pair_b), [pal.pair_b]);
  const dark = useMemo(() => new THREE.Color(pal.pair_b).lerp(new THREE.Color(pal.background), 0.6), [pal.pair_b, pal.background]);
  const mid = useMemo(() => new THREE.Color(pal.pair_b).lerp(new THREE.Color(pal.background), 0.5), [pal.pair_b, pal.background]);
  const bright = useMemo(() => new THREE.Color(pal.pair_b).lerp(new THREE.Color("#FFFFFF"), 0.6), [pal.pair_b]);
  const ink = useMemo(() => new THREE.Color(look.outline_color), [look.outline_color]);
  const mk = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c.clone(), transparent: true, toneMapped: false });
  const mats = useMemo(
    () => ({ ring: mk(mid), carrier: mk(dark), ink: mk(ink), pawl: mk(teal), spring: mk(bright), teeth: Array.from({ length: RATCHET_TEETH }, () => mk(dark)) }),
    [dark, mid, ink, teal, bright], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => { mats.ring.dispose(); mats.carrier.dispose(); mats.ink.dispose(); mats.pawl.dispose(); mats.spring.dispose(); mats.teeth.forEach((m) => m.dispose()); }, [mats]);

  const a = Math.min(1, Math.max(0, appear));
  if (a <= 0.001) return null;
  // ALWAYS explicit values (R3F keeps stale ones)
  for (const m of [mats.ring, mats.carrier, mats.ink, mats.pawl, mats.spring]) m.opacity = a;
  mats.ring.color.copy(mid).lerp(teal, 0.2 * pulse);
  mats.teeth.forEach((m, i) => {
    const g = Math.min(1, Math.max(0, glow[i] ?? 0));
    m.opacity = a;
    // unlit = dark teal, lit = bright teal (with a white-ish flash right after the tick)
    m.color.copy(dark).lerp(teal, Math.min(1, g * 1.7)).lerp(bright, Math.max(0, g - 0.5) * 2);
  });
  const pawlBase = (j: number) => phi - 0.24 + j * (((Math.PI * 2) / PAWLS) + RATCHET_STEP / PAWLS); // -0.24: the pawl tip leans 0.24 rad ahead of its base, so it ends on the tooth that lights
  return (
    <group scale={0.85 + 0.15 * a}>
      <mesh geometry={ringHull} material={mats.ink} renderOrder={8} />
      <mesh geometry={ring} material={mats.ring} renderOrder={9} />
      {teeth.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.teeth[i]} renderOrder={9} />
      ))}
      <group rotation={[0, 0, phi]}>
        <mesh geometry={carrierHull} material={mats.ink} renderOrder={8} />
        <mesh geometry={carrier} material={mats.carrier} renderOrder={9} />
      </group>
      {Array.from({ length: PAWLS }, (_, j) => {
        const k = Math.min(1, Math.max(0, kick[j] ?? 0));
        return (
          <group key={j} rotation={[0, 0, pawlBase(j)]}>
            {/* the pawl turns about its pivot on the carrier: a kick lifts its tip off the tooth (rotates it inwards) */}
            <group position={[PAWL_PIVOT[0], PAWL_PIVOT[1], 0]} rotation={[0, 0, -0.5 * k]}>
              <group position={[-PAWL_PIVOT[0], -PAWL_PIVOT[1], 0]}>
                <mesh geometry={pawlHull} material={mats.ink} renderOrder={10} />
                <mesh geometry={pawl} material={mats.pawl} renderOrder={11} />
              </group>
            </group>
            <mesh geometry={spring} material={mats.spring} renderOrder={11} position={[0, 0, 0.03]} />
          </group>
        );
      })}
    </group>
  );
};

export interface HubGlowProps {
  /** 0..1 fade-in. */
  appear: number;
  /** Glow pulse 0..1 (gentle). */
  pulse: number;
  /** Ring radius in world units. */
  radius?: number;
}

/**
 * A soft teal ring around the rear hub (the teaser for episode 2: "what lives inside the hub?"). Lies in the XY plane (axis along +Z)
 * and is drawn on top of the cassette; the bike's own parts stay untouched. Colors: bible `pair_b` (a diagram color, glow only).
 */
export const HubGlow: React.FC<HubGlowProps> = ({ appear, pulse, radius = 0.68 }) => {
  const pal = usePalette();
  const core = useMemo(() => new THREE.RingGeometry(radius - 0.018, radius + 0.018, 96), [radius]);
  const halo = useMemo(() => new THREE.RingGeometry(radius + 0.018, radius + 0.075, 96), [radius]);
  const inner = useMemo(() => new THREE.RingGeometry(radius - 0.05, radius - 0.018, 96), [radius]);
  useEffect(() => () => { core.dispose(); halo.dispose(); inner.dispose(); }, [core, halo, inner]);
  const coreMat = useMat(pal.pair_b, 0.5);
  const haloMat = useMat(pal.pair_b, 0.3);
  coreMat.opacity = appear * (0.8 + 0.2 * pulse);
  haloMat.opacity = appear * (0.14 + 0.1 * pulse);
  coreMat.side = haloMat.side = THREE.DoubleSide;
  if (appear <= 0.001) return null;
  return (
    <group>
      <mesh geometry={halo} material={haloMat} renderOrder={6} />
      <mesh geometry={inner} material={haloMat} renderOrder={6} />
      <mesh geometry={core} material={coreMat} renderOrder={7} />
    </group>
  );
};
