// Small 3D props that only the episode scenes use: the distance ruler, the brake spark, the teaser's floating ratchet ring and the glow ring on the rear hub.
// All palette colors come from the bible (diagram colors pair_a / pair_b, card_bg).
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { usePalette } from "../../../../shared";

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

const RATCHET_TEETH = 18;
/** Pitch of the ratchet teeth (rad): the ring looks the same after a turn of this size. */
export const RATCHET_STEP = (Math.PI * 2) / RATCHET_TEETH;
const ratchetShape = (outer: number, inner: number, hole: number): THREE.Shape => {
  const sh = new THREE.Shape();
  for (let i = 0; i < RATCHET_TEETH; i++) {
    const a = i * RATCHET_STEP;
    // sawtooth: ramps from the root up to the tip over 85% of the pitch, then drops straight back down
    const p = (ang: number, r: number): [number, number] => [r * Math.cos(ang), r * Math.sin(ang)];
    const [rx, ry] = p(a, inner);
    const [tx, ty] = p(a + RATCHET_STEP * 0.85, outer);
    if (i === 0) sh.moveTo(rx, ry);
    else sh.lineTo(rx, ry);
    sh.lineTo(tx, ty);
  }
  sh.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  sh.holes.push(h);
  return sh;
};

export interface RatchetProps {
  /** 0..1 fade-in. */
  appear: number;
  /** Rotation (rad) about its own axis (+Z). */
  angle: number;
  /** Glow pulse 0..1. */
  pulse: number;
  /** Tilt (rad) about X and Y while it floats; 0, 0 = lying flat on the hub. */
  tilt?: [number, number];
  scale?: number;
}

/**
 * The freehub's ratchet ring as a glowing teal silhouette (the teaser for episode 2). Axis along +Z, radius ~5 cm.
 * Teal = bible pair_b (a diagram color): glow only, never paint. The scene moves it: it floats, then eases onto the rear hub.
 */
export const RatchetSilhouette: React.FC<RatchetProps> = ({ appear, angle, pulse, tilt = [0, 0], scale = 1 }) => {
  const pal = usePalette();
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(ratchetShape(0.52, 0.42, 0.3), { depth: 0.07, bevelEnabled: false });
    g.translate(0, 0, -0.035);
    return g;
  }, []);
  const hull = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(ratchetShape(0.575, 0.375, 0.27), { depth: 0.09, bevelEnabled: false });
    g.translate(0, 0, -0.045);
    return g;
  }, []);
  useEffect(() => () => { geo.dispose(); hull.dispose(); }, [geo, hull]);
  const fill = useMat(pal.pair_b, 0.5);
  const glow = useMat(pal.pair_b, 0.3);
  fill.opacity = appear * (0.62 + 0.2 * pulse);
  glow.opacity = appear * (0.2 + 0.2 * pulse);
  fill.side = THREE.DoubleSide;
  glow.side = THREE.BackSide;
  if (appear <= 0.001) return null;
  // ALWAYS explicit transforms (R3F keeps stale values when a prop goes back to undefined)
  return (
    <group rotation={[tilt[0], tilt[1], 0]} scale={scale}>
      <group rotation={[0, 0, angle]}>
        <mesh geometry={hull} material={glow} renderOrder={6} />
        <mesh geometry={geo} material={fill} renderOrder={7} />
      </group>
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
  const halo = useMemo(() => new THREE.RingGeometry(radius + 0.018, radius + 0.15, 96), [radius]);
  const inner = useMemo(() => new THREE.RingGeometry(radius - 0.12, radius - 0.018, 96), [radius]);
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
