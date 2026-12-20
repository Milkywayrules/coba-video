// Ep03 props: small 3D overlays that are NOT parts of the reference bike (no part ids): they live in the bike frame (mm like the derailleur numbers,
// +Z = drive side), are drawn flat in the palette (bible `palette`: accent / pair_b) with the ink outline of the look, and are driven by ep03/choreo.ts
// (`FrameState.fx`):
//   Arrow3D  a straight arrow from one point to another: the sideways push of `cogs`, the cable pull and the spring pull of `cable`.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { MM, useBible } from "../../../../shared";

export type V3 = [number, number, number];

export interface ArrowProps {
  from: V3;
  to: V3;
  /** 0..1: opacity (the arrow also grows out of its tail with it). */
  alpha: number;
  /** Palette key of the colour: the signal orange or the teal of the pair. */
  color: "accent" | "pair_b";
  /** Shaft thickness (mm). */
  width?: number;
}

const flat = (color: string, opacity: number, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false, side });

/** Shaft + head along +Y, unit length: the group scales it to the real length. */
export const Arrow3D: React.FC<ArrowProps> = ({ from, to, alpha, color, width = 2.2 }) => {
  const { palette, look } = useBible();
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = dir.length();
  const grow = Math.min(1, Math.max(0, alpha * 1.4));
  const headLen = Math.min(len * 0.42, width * 3.4);
  const geos = useMemo(() => {
    const shaft = new THREE.CylinderGeometry(width * 0.5 * MM, width * 0.5 * MM, 1, 12);
    shaft.translate(0, 0.5, 0);
    const head = new THREE.ConeGeometry(width * 1.55 * MM, 1, 16);
    head.translate(0, 0.5, 0);
    return { shaft, head };
  }, [width]);
  useEffect(() => () => [geos.shaft, geos.head].forEach((g) => g.dispose()), [geos]);
  const body = useMemo(() => flat(palette[color], 1), [palette, color]);
  const ink = useMemo(() => flat(look.outline_color, 1, THREE.BackSide), [look.outline_color]);
  useEffect(() => () => [body, ink].forEach((m) => m.dispose()), [body, ink]);
  body.opacity = alpha;
  ink.opacity = alpha;
  if (alpha < 0.01 || len < 0.01) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const shaftLen = (len - headLen) * grow * MM;
  const headL = headLen * MM * grow;
  const tail: [number, number, number] = [from[0] * MM, from[1] * MM, from[2] * MM];
  const outline = 1.5 * MM; // ink line thickness (world)
  return (
    <group position={tail} quaternion={[q.x, q.y, q.z, q.w]}>
      <mesh geometry={geos.shaft} material={body} scale={[1, shaftLen, 1]} renderOrder={9} />
      <mesh geometry={geos.shaft} material={ink} scale={[1 + outline / (width * 0.5 * MM), shaftLen + outline, 1 + outline / (width * 0.5 * MM)]} position={[0, -outline / 2, 0]} renderOrder={8} />
      <group position={[0, shaftLen, 0]}>
        <mesh geometry={geos.head} material={body} scale={[1, headL, 1]} renderOrder={9} />
        <mesh geometry={geos.head} material={ink} scale={[1 + outline / (width * 1.55 * MM), headL + outline, 1 + outline / (width * 1.55 * MM)]} position={[0, -outline / 2, 0]} renderOrder={8} />
      </group>
    </group>
  );
};
