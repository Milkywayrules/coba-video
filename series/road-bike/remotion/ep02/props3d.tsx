// Ep02 props: small 3D overlays that are NOT parts of the reference bike (no part ids): they live in the bike frame around the rear hub axle
// (origin = the axle, +Z = drive side, lengths in mm like the freehub numbers), are drawn flat in the palette (bible `overlays`) and are driven by
// ep02/choreo.ts (`FrameState.fx`):
//   WaveRing  a waveform ring around a ratchet ring (radius wobbles with a sine: denser = more clicks per turn, taller = louder)
//   BlurRing  the cartoon speed-blur of the fast buzz: soft concentric streaks (no real motion blur, so no strobing at high spin)
//   ArcSweep  the 15 degree slack arc of `engagement`, from a pawl tip's start to its current position
//   GreaseDrop a small drop of grease on a ring (`loud`)
//   DenseRing the second, denser ratchet ring of `loud` (the same ring generator as the freehub's, more teeth)
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { MM, ToonMesh, useBible, usePalette } from "../../../../shared";
import { RING } from "../bike/freehubDims";
import { ringGeometry } from "../bike/Freehub";
import { useGeometry } from "../bike/hooks";

/** Wave ring radius (mm): just outside the ratchet ring's outer wall. */
export const WAVE_RADIUS = 26.4;
/** Z of the overlay plane (mm): a hair in front of the ring's drive-side face. */
const Z_FRONT = RING.z1 + 0.5;

const flatMaterial = (color: THREE.ColorRepresentation, extra: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, ...extra });

const lightTeal = (pairB: string): THREE.Color => new THREE.Color(pairB).lerp(new THREE.Color("#FFFFFF"), 0.55);

// --- waveform ring ----------------------------------------------------------------------------------------------------------

export interface WaveProps {
  /** Peak height of the wave (mm). */
  amp: number;
  /** Number of waves around the ring (may be fractional: two neighbouring whole numbers are blended). */
  k: number;
  /** Phase (rad): the wave travels. */
  phase: number;
  opacity: number;
  /** Mid radius (mm). */
  radius?: number;
  /** Line width (mm). */
  width?: number;
}

const waveGeometry = (radius: number, amp: number, k: number, phase: number, width: number): THREE.BufferGeometry => {
  const N = 240;
  const ki = Math.floor(k);
  const fr = k - ki;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2;
    const wv = (1 - fr) * Math.sin(ki * th + phase) + fr * Math.sin((ki + 1) * th + phase);
    const env = 0.82 + 0.18 * Math.sin(3 * th + phase * 0.5); // a slow swell: it reads as a signal, not a gear
    const r = radius + amp * wv * env;
    for (const s of [-0.5, 0.5]) pos.push(Math.cos(th) * (r + s * width) * MM, Math.sin(th) * (r + s * width) * MM, 0);
    if (i < N) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
};

export const WaveRing: React.FC<WaveProps> = ({ amp, k, phase, opacity, radius = WAVE_RADIUS, width = 1.1 }) => {
  const pal = usePalette();
  const geo = useMemo(() => waveGeometry(radius, amp, k, phase, width), [radius, amp, k, phase, width]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => flatMaterial(lightTeal(pal.pair_b)), [pal.pair_b]);
  useEffect(() => () => mat.dispose(), [mat]);
  mat.opacity = Math.min(1, Math.max(0, opacity));
  return <mesh geometry={geo} material={mat} position={[0, 0, Z_FRONT * MM]} visible={opacity > 0.01} renderOrder={8} />;
};

// --- cartoon blur ring -----------------------------------------------------------------------------------------------------

interface Streak {
  r0: number;
  w: number;
  start: number;
  len: number;
  speed: number;
  a: number;
}

/** Seeded, so every frame (and every render tab) draws the same streaks. */
const streaks = (): Streak[] => {
  let s = 20260906;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: 18 }, (_, i) => ({
    r0: 13.5 + rnd() * 11,
    w: 0.7 + rnd() * 2.1,
    start: rnd() * Math.PI * 2,
    len: 0.8 + rnd() * 2.4,
    speed: (i % 2 === 0 ? 1 : -1) * (0.35 + rnd() * 0.7),
    a: 0.2 + rnd() * 0.25,
  }));
};

const BAND_RADII: [number, number, number][] = [
  [16.2, 3.4, 0.16],
  [20.2, 2.6, 0.2],
  [23.4, 1.4, 0.26],
];

export const BlurRing: React.FC<{ opacity: number; spin: number }> = ({ opacity, spin }) => {
  const pal = usePalette();
  const list = useMemo(streaks, []);
  const geos = useMemo(() => list.map((s) => [new THREE.RingGeometry(s.r0 * MM, (s.r0 + s.w * 2.4) * MM, 40, 1, 0, s.len), new THREE.RingGeometry((s.r0 + s.w * 0.7) * MM, (s.r0 + s.w * 1.7) * MM, 40, 1, 0, s.len)]), [list]);
  const bands = useMemo(() => BAND_RADII.map(([r, w]) => new THREE.RingGeometry((r - w / 2) * MM, (r + w / 2) * MM, 64)), []);
  const matSoft = useMemo(() => flatMaterial(lightTeal(pal.pair_b)), [pal.pair_b]);
  const matCore = useMemo(() => flatMaterial(pal.card_bg), [pal.card_bg]);
  const matBand = useMemo(() => flatMaterial(new THREE.Color(pal.pair_b)), [pal.pair_b]);
  useEffect(
    () => () => {
      geos.flat().forEach((g) => g.dispose());
      bands.forEach((g) => g.dispose());
      matSoft.dispose();
      matCore.dispose();
      matBand.dispose();
    },
    [geos, bands, matSoft, matCore, matBand],
  );
  if (opacity < 0.01) return null;
  return (
    <group position={[0, 0, (Z_FRONT + 0.2) * MM]}>
      {bands.map((g, i) => (
        <mesh key={`b${i}`} geometry={g} material={matBand} renderOrder={7} />
      ))}
      {list.map((s, i) => (
        <group key={i} rotation={[0, 0, s.start + spin * s.speed]}>
          <mesh geometry={geos[i][0]} material={matSoft} renderOrder={8} />
          <mesh geometry={geos[i][1]} material={matCore} renderOrder={9} />
        </group>
      ))}
      <OpacityDriver opacity={opacity} soft={matSoft} core={matCore} band={matBand} bandBase={BAND_RADII[0][2]} />
    </group>
  );
};

/** Sets the opacities of the blur ring's three materials (soft streaks, bright core streaks, concentric bands). */
const OpacityDriver: React.FC<{ opacity: number; soft: THREE.MeshBasicMaterial; core: THREE.MeshBasicMaterial; band: THREE.MeshBasicMaterial; bandBase: number }> = ({ opacity, soft, core, band, bandBase }) => {
  soft.opacity = 0.26 * opacity;
  core.opacity = 0.22 * opacity;
  band.opacity = (bandBase + 0.04) * opacity;
  return null;
};

// --- the 15 degree arc -----------------------------------------------------------------------------------------------------

export interface ArcProps {
  /** Start and current angle (rad, CCW): the arc is drawn from `to` up to `from` (the pawl tip travels from `from` towards smaller angles). */
  from: number;
  to: number;
  alpha: number;
  /** 0..1 contact flash at the catch (the arc turns bright). */
  hit: number;
}

export const ArcSweep: React.FC<ArcProps> = ({ from, to, alpha, hit }) => {
  const pal = usePalette();
  const span = Math.max(0, from - to);
  const segs = Math.max(2, Math.ceil(span / 0.03));
  // the wedge of the slack across the ring's teeth, a bright arc just outside the ring, and radial end ticks
  const wedge = useMemo(() => new THREE.RingGeometry(13 * MM, 22.4 * MM, segs, 1, to, Math.max(0.002, span)), [from, to, span, segs]);
  const arc = useMemo(() => new THREE.RingGeometry(23.4 * MM, 25.4 * MM, segs, 1, to, Math.max(0.002, span)), [from, to, span, segs]);
  const tickA = useMemo(() => new THREE.RingGeometry(13 * MM, 27 * MM, 2, 1, from - 0.01, 0.02), [from]);
  const tickB = useMemo(() => new THREE.RingGeometry(13 * MM, 27 * MM, 2, 1, to - 0.01, 0.02), [to]);
  useEffect(() => () => [wedge, arc, tickA, tickB].forEach((g) => g.dispose()), [wedge, arc, tickA, tickB]);
  const matWedge = useMemo(() => flatMaterial(pal.accent, { depthTest: false }), [pal.accent]);
  const matArc = useMemo(() => flatMaterial(pal.accent, { depthTest: false }), [pal.accent]);
  const matTick = useMemo(() => flatMaterial(pal.card_bg, { depthTest: false }), [pal.card_bg]);
  useEffect(() => () => [matWedge, matArc, matTick].forEach((m) => m.dispose()), [matWedge, matArc, matTick]);
  const white = new THREE.Color(pal.card_bg);
  matWedge.color.set(pal.accent).lerp(white, Math.min(1, hit));
  matArc.color.set(pal.accent).lerp(white, Math.min(1, hit));
  matWedge.opacity = Math.min(1, alpha) * (0.5 + 0.25 * hit);
  matArc.opacity = Math.min(1, alpha);
  matTick.opacity = Math.min(1, alpha);
  if (alpha < 0.01) return null;
  return (
    <group position={[0, 0, Z_FRONT * MM]}>
      <mesh geometry={wedge} material={matWedge} renderOrder={12} />
      <mesh geometry={arc} material={matArc} renderOrder={13} />
      <mesh geometry={tickA} material={matTick} renderOrder={13} />
      <mesh geometry={tickB} material={matTick} renderOrder={13} />
    </group>
  );
};

// --- grease drop -------------------------------------------------------------------------------------------------------------

export const GreaseDrop: React.FC<{ size: number; slide: number; angle?: number }> = ({ size, slide, angle = 0.95 }) => {
  const pal = usePalette();
  const geo = useGeometry(() => new THREE.SphereGeometry(1, 22, 16));
  if (size < 0.01) return null;
  const r = 21.2 + slide * 3;
  const th = angle - slide * 0.9; // it slides off along the ring's wall
  const s = size * (1 - 0.35 * slide);
  return (
    <group position={[Math.cos(th) * r * MM, Math.sin(th) * r * MM, (RING.z1 + 1.4) * MM]} rotation={[0, 0, th + Math.PI / 2]} scale={[4.6 * s * MM, 3.4 * s * MM, 2.2 * s * MM]}>
      <ToonMesh geometry={geo} color={pal.gold} outline={0.2} />
    </group>
  );
};

// --- the denser ring ---------------------------------------------------------------------------------------------------------

export const DenseRing: React.FC<{ teeth: number; angle: number; scale: number; x: number }> = ({ teeth, angle, scale, x }) => {
  const pal = usePalette();
  const geo = useGeometry(() => ringGeometry(teeth), [teeth]);
  if (scale < 0.005) return null;
  return (
    <group position={[x * MM, 0, 0]} rotation={[0, 0, angle]} scale={scale}>
      <ToonMesh geometry={geo} color={pal.pair_b} extrusionAxis="z" outline={0.02} />
    </group>
  );
};

// --- the plain hub's thread (freewheel) -------------------------------------------------------------------------------------

/** Male thread of the plain hub: a threaded stud (core + a helical rib), static: the cog cluster screws onto it (it advances `pitch` per turn). */
export const THREAD = { z0: -2, z1: 70, turns: 2.25, r: 17.4, core: 16.2, tube: 2.3, pitch: 32 } as const;
export const ThreadHelix: React.FC<{ amount: number }> = ({ amount }) => {
  const { materials } = useBible();
  const helix = useGeometry(() => {
    const pts: THREE.Vector3[] = [];
    const n = 150;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * THREE.MathUtils.degToRad(360 * THREAD.turns);
      pts.push(new THREE.Vector3(Math.cos(a) * THREAD.r * MM, Math.sin(a) * THREAD.r * MM, (THREAD.z0 + (THREAD.pitch * a) / (Math.PI * 2)) * MM));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, THREAD.tube * MM, 8, false);
  }, []);
  const core = useGeometry(() => new THREE.CylinderGeometry(THREAD.core * MM, THREAD.core * MM, (THREAD.z1 - THREAD.z0) * MM, 28, 1), []);
  if (amount < 0.02) return null;
  return (
    <group scale={[amount, amount, 1]}>
      <group position={[0, 0, ((THREAD.z0 + THREAD.z1) / 2) * MM]} rotation={[Math.PI / 2, 0, 0]}>
        <ToonMesh geometry={core} color={materials.alloy_silver} metal={1} outline={0.016} />
      </group>
      <ToonMesh geometry={helix} color={materials.alloy_silver} metal={1} outline={0.016} />
    </group>
  );
};
