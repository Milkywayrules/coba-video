// Ep04 3D props: things drawn over the reference bike that are NOT parts of it (no part ids). Palette colours only (bible `palette`), flat shading:
//   Ruler        the distance ruler on the road (copied from ep01/props3d.tsx; ticks at each wheel turn instead of each metre, sized for the camera distance)
//   SpokeMarker  one accent "spoke" on the rear wheel, so two wheel speeds can be compared and turns counted
//   CogMarker    the turn marker on the cog of `ratio`, with a ring that flashes at each full turn
//   GlowLink     the teaser's lit chain link with its pin wobbling in its hole
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { MM, useBible, usePalette } from "../../../../shared";

type V3 = [number, number, number];

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

const useMat = (color: string, order = false) => {
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, depthWrite: !order, side: THREE.DoubleSide }), [color, order]);
  useEffect(() => () => m.dispose(), [m]);
  return m;
};

export interface RulerProps {
  /** X range (world units) on the road: from the start mark `x0` to the rear tyre contact `x1`. */
  x0: number;
  x1: number;
  /** Z of the ruler's centre line (on the road, beside the bike). */
  z: number;
  /** World units between two ticks: one wheel turn (2.1 m = 21 units). */
  step: number;
  color: "pair_a" | "pair_b";
  /** World units per screen pixel at the ruler: the strip and ticks keep their size on screen while the camera pulls back. */
  upp: number;
  alpha: number;
}

export const Ruler: React.FC<RulerProps> = ({ x0, x1, z, step, color, upp, alpha }) => {
  const pal = usePalette();
  const { look } = useBible();
  const strip = useMat(pal[color]);
  const tick = useMat(pal.card_bg);
  const ink = useMat(look.outline_color);
  for (const m of [strip, tick, ink]) m.opacity = alpha;
  if (alpha < 0.01) return null;
  const len = Math.max(0.001, x1 - x0);
  const h = 14 * upp;
  const ticks: number[] = [];
  for (let k = 0; x0 + k * step <= x1 + 1e-6; k++) ticks.push(x0 + k * step);
  return (
    <group position={[0, 0, z]}>
      <mesh geometry={boxGeo} material={ink} position={[(x0 + x1) / 2, h / 2, -0.05]} scale={[len + 6 * upp, h + 6 * upp, 0.04]} />
      <mesh geometry={boxGeo} material={strip} position={[(x0 + x1) / 2, h / 2, 0]} scale={[len, h, 0.06]} />
      {ticks.map((x, i) => (
        <group key={i} position={[x, 1.4 * h, 0.08]}>
          <mesh geometry={boxGeo} material={ink} position={[0, 0, -0.02]} scale={[14 * upp, 2.8 * h + 6 * upp, 0.04]} />
          <mesh geometry={boxGeo} material={tick} scale={[8 * upp, 2.8 * h, 0.06]} />
        </group>
      ))}
    </group>
  );
};

export interface SpokeMarkerProps {
  /** Rear axle (world units, the frame of the bike group). */
  axle: V3;
  /** Angle (rad, CCW seen from +Z; decreases while the wheel rolls forward). */
  angle: number;
  /** Inner and outer radius (mm). */
  r0: number;
  r1: number;
  alpha: number;
  /** Width of the accent bar (mm). */
  w?: number;
}

/** One marked spoke: an accent bar with the ink outline, just outboard of the spokes. */
export const SpokeMarker: React.FC<SpokeMarkerProps> = ({ axle, angle, r0, r1, alpha, w = 9 }) => {
  const pal = usePalette();
  const { look } = useBible();
  const core = useMat(pal.accent);
  const ink = useMat(look.outline_color);
  core.opacity = ink.opacity = alpha;
  if (alpha < 0.01) return null;
  const len = (r1 - r0) * MM;
  const mid = ((r0 + r1) / 2) * MM;
  return (
    <group position={[axle[0], axle[1], axle[2] + 1.5 * MM]} rotation={[0, 0, angle]}>
      <mesh geometry={boxGeo} material={ink} position={[mid, 0, -0.01]} scale={[len + 6 * MM, (w + 6) * MM, 0.01]} />
      <mesh geometry={boxGeo} material={core} position={[mid, 0, 0]} scale={[len, w * MM, 0.012]} />
    </group>
  );
};

export interface CogMarkerProps {
  /** Centre on the cog face (world units, bike frame). */
  at: V3;
  angle: number;
  alpha: number;
  /** 0..1 since the last full turn (1 = just now). */
  flash: number;
}

/** A bar on the cog face that turns with it, and a thin accent ring that bursts from the cog at each full turn (the bible `tick_ring` look). */
export const CogMarker: React.FC<CogMarkerProps> = ({ at, angle, alpha, flash }) => {
  const pal = usePalette();
  const { look } = useBible();
  const core = useMat(pal.accent, true);
  const ink = useMat(look.outline_color, true);
  const burst = useMat(pal.accent, true);
  const k = 1 - flash; // 0 -> 1 while the ring grows
  const R = (40 + 36 * (1 - (1 - k) ** 3)) * MM;
  const ringGeo = useMemo(() => new THREE.RingGeometry(1 - 0.07, 1, 72), []);
  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  core.opacity = ink.opacity = alpha;
  burst.opacity = alpha * Math.min(1, flash * 1.6);
  if (alpha < 0.01) return null;
  const s = 1 + 0.35 * flash;
  return (
    <group position={at}>
      <group rotation={[0, 0, angle]}>
        <mesh geometry={boxGeo} material={ink} position={[22 * MM, 0, 0]} scale={[30 * MM * s, 14 * MM * s, 0.008]} renderOrder={10} />
        <mesh geometry={boxGeo} material={core} position={[22 * MM, 0, 0.006]} scale={[26 * MM * s, 9 * MM * s, 0.008]} renderOrder={11} />
      </group>
      {flash > 0.01 ? <mesh geometry={ringGeo} material={burst} scale={[R, R, 1]} position={[0, 0, 0.01]} renderOrder={12} /> : null}
    </group>
  );
};

export interface GlowLinkProps {
  /** The two pin centres of the link, on the outboard face (world units, bike frame). */
  a: V3;
  b: V3;
  alpha: number;
  /** Wobble of the pin in its hole (mm). */
  wobble: [number, number];
  /** 0..1 pulse of the glow. */
  pulse: number;
}

const stadiumShape = (len: number, r: number): THREE.Shape => {
  const sh = new THREE.Shape();
  sh.moveTo(0, -r);
  sh.lineTo(len, -r);
  sh.absarc(len, 0, r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(0, r);
  sh.absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return sh;
};

/**
 * "One link glows and its pin wobbles in its hole": an accent outline round the link, and at its front pin an open hole (dark) with the pin end (silver)
 * loose inside it. A hint only: nothing is measured or explained.
 */
export const GlowLink: React.FC<GlowLinkProps> = ({ a, b, alpha, wobble, pulse }) => {
  const pal = usePalette();
  const { look, materials } = useBible();
  const glow = useMat(pal.accent, true);
  const halo = useMat(pal.accent, true);
  const ink = useMat(look.outline_color, true);
  const pin = useMat(materials.polished_silver, true);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const geos = useMemo(() => {
    const rim = (inner: number, outer: number) => {
      const s = stadiumShape(len, outer * MM);
      s.holes.push(new THREE.Path(stadiumShape(len, inner * MM).getPoints(24)));
      return new THREE.ShapeGeometry(s, 24);
    };
    return {
      ring: rim(3.9, 4.8),
      halo: rim(4.8, 7.6),
      hole: new THREE.CircleGeometry(3.0 * MM, 40),
      holeRim: new THREE.RingGeometry(3.0 * MM, 3.5 * MM, 40),
      pin: new THREE.CircleGeometry(1.9 * MM, 32),
      pinRim: new THREE.RingGeometry(1.9 * MM, 2.3 * MM, 32),
    };
  }, [len]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  glow.opacity = alpha;
  halo.opacity = alpha * (0.22 + 0.18 * pulse);
  ink.opacity = pin.opacity = alpha;
  if (alpha < 0.01) return null;
  return (
    <group position={a}>
      <group rotation={[0, 0, ang]}>
        <mesh geometry={geos.halo} material={halo} renderOrder={9} />
        <mesh geometry={geos.ring} material={glow} position={[0, 0, 0.002]} renderOrder={10} />
      </group>
      <group position={[0, 0, 0.004]}>
        <mesh geometry={geos.hole} material={ink} renderOrder={11} />
        <mesh geometry={geos.holeRim} material={pin} position={[0, 0, 0.001]} renderOrder={12} />
        <group position={[wobble[0] * MM, wobble[1] * MM, 0.002]}>
          <mesh geometry={geos.pin} material={pin} renderOrder={13} />
          <mesh geometry={geos.pinRim} material={glow} position={[0, 0, 0.001]} renderOrder={14} />
        </group>
      </group>
    </group>
  );
};
