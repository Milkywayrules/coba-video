// Instanced chain: two plate layers (inner/outer links) + pins, all toon-shaded with outlines, focus-aware.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useBible } from "./bible";
import { chainPoint, type ChainPath } from "./chain";
import { CHAIN_PITCH_MM, MM } from "./gear";
import { inkThickness, useOutlineGeometry, useToonMaterials } from "./toon";

const stadium = (lengthMm: number, halfHeightMm: number): THREE.Shape => {
  // Plate spanning pin centres at x = 0 and x = lengthMm.
  const r = halfHeightMm * MM;
  const l = lengthMm * MM;
  const sh = new THREE.Shape();
  sh.moveTo(0, -r);
  sh.lineTo(l, -r);
  sh.absarc(l, 0, r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(0, r);
  sh.absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return sh;
};

const plateGeometry = (zInnerMm: number, thicknessMm: number, halfHeightMm: number): THREE.BufferGeometry => {
  const shape = stadium(CHAIN_PITCH_MM, halfHeightMm);
  const depth = thicknessMm * MM;
  const side = (z0: number) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, z0);
    return g;
  };
  const merged = mergeGeometries([side(zInnerMm * MM), side(-(zInnerMm + thicknessMm) * MM)], false);
  return merged ?? side(0);
};

/**
 * Lateral (Z) placement of a chain: it runs in the chainring's plane at the chainring end and in the cog's plane at the
 * cog end, sloping linearly with X between the two (world units relative to the chain group's plane).
 */
export interface ChainSlope {
  ringZ: number;
  cogZ: number;
  ringX: number;
  cogX: number;
}

const slopeZ = (s: ChainSlope | undefined, x: number): number => {
  if (!s) return 0;
  const t = Math.min(1, Math.max(0, (s.ringX - x) / (s.ringX - s.cogX)));
  return s.ringZ + (s.cogZ - s.ringZ) * t;
};

export interface ChainProps {
  path: ChainPath;
  /** Chain advance in link units (rollers sit at i + u0). */
  u0: number;
  /** Lateral placement of the chain (default: everything in the group's plane). */
  slope?: ChainSlope;
  /**
   * Morph towards a second chain layout (e.g. the chain climbing to the next cog, or re-routing through the derailleur):
   * every link is blended between the two layouts by `blend` (0 = path, 1 = pathB).
   */
  pathB?: ChainPath;
  u0B?: number;
  slopeB?: ChainSlope;
  blend?: number;
  /** 0..1: how much of the chain exists. Links are fed in from link 0 on, so the chain "streams around" the wheels. Default 1. */
  reveal?: number;
  /** Instance capacity (links of the longest layout the chain will ever show). Default: path.links. Must stay constant. */
  capacity?: number;
  /** Plate thickness of the sprocket(s) the chain runs on, mm. Plates straddle it. Default 6. */
  gearThicknessMm?: number;
  /** Chain plate thickness, mm. Default 1.8. */
  plateMm?: number;
  /** Half height of the plates, mm. Default 4.2. */
  plateHalfHeightMm?: number;
  /** How far pins stick out past the outer plates, mm. Default 0.9. */
  pinOverMm?: number;
  outerColor?: string;
  innerColor?: string;
  pinColor?: string;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const axisZ = new THREE.Vector3(0, 0, 1);
const pos = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Vector3(0, 0, 0);

export const Chain: React.FC<ChainProps> = ({
  path,
  u0,
  slope,
  pathB,
  u0B = 0,
  slopeB,
  blend = 0,
  reveal = 1,
  capacity,
  gearThicknessMm = 6,
  plateMm = 1.8,
  plateHalfHeightMm = 4.2,
  pinOverMm = 0.9,
  outerColor,
  innerColor,
  pinColor,
}) => {
  const { materials } = useBible();
  const outerC = outerColor ?? materials.steel_mid;
  const innerC = innerColor ?? materials.steel_dark;
  const pinC = pinColor ?? materials.steel_dark;
  const inner = useToonMaterials(innerC, true, 1, 0.5);
  const outer = useToonMaterials(outerC, true, 1, 0.85);
  const pin = useToonMaterials(pinC, true, 1, 0.6);
  const vis = outer.vis;

  const half = gearThicknessMm / 2;
  const innerGeo = useMemo(() => plateGeometry(half + 0.5, plateMm, plateHalfHeightMm), [half, plateMm, plateHalfHeightMm]);
  const outerGeo = useMemo(() => plateGeometry(half + 0.5 + plateMm + 0.35, plateMm, plateHalfHeightMm), [half, plateMm, plateHalfHeightMm]);
  const pinGeo = useMemo(() => {
    const len = (half + 0.5 + 2 * plateMm + 0.35 + pinOverMm) * 2 * MM;
    const g = new THREE.CylinderGeometry(Math.min(2.4, plateHalfHeightMm * 0.55) * MM, Math.min(2.4, plateHalfHeightMm * 0.55) * MM, len, 12);
    g.rotateX(Math.PI / 2);
    return g;
  }, [half, plateMm, plateHalfHeightMm, pinOverMm]);
  useEffect(() => () => [innerGeo, outerGeo, pinGeo].forEach((g) => g.dispose()), [innerGeo, outerGeo, pinGeo]);

  const { look } = useBible();
  const hullT = look.outline_style === "ink" ? inkThickness(look, 0.012) : 0.012;
  const innerHull = useOutlineGeometry(innerGeo, hullT, "z");
  const outerHull = useOutlineGeometry(outerGeo, hullT, "z");
  const pinHull = useOutlineGeometry(pinGeo, hullT, "z");

  const cap = capacity ?? Math.max(path.links, pathB?.links ?? 0);
  const half2 = cap / 2;
  const innerRef = useRef<THREE.InstancedMesh>(null);
  const innerHullRef = useRef<THREE.InstancedMesh>(null);
  const outerRef = useRef<THREE.InstancedMesh>(null);
  const outerHullRef = useRef<THREE.InstancedMesh>(null);
  const pinRef = useRef<THREE.InstancedMesh>(null);
  const pinHullRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const t = pathB ? Math.min(1, Math.max(0, blend)) : 0;
    const la = path.links;
    const lb = pathB ? pathB.links : la;
    // Effective link count while morphing (even); links are sampled by fraction of the chain so both layouts stay closed.
    const nEff = Math.max(2, 2 * Math.round((la + (lb - la) * t) / 2));
    const n = Math.min(cap, nEff);
    const shown = Math.max(0, Math.min(n, Math.round(n * reveal)));
    const roller: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const a = chainPoint(path, f * la + u0);
      const za = slopeZ(slope, a[0]);
      if (t > 0 && pathB) {
        const b = chainPoint(pathB, f * lb + u0B);
        const zb = slopeZ(slopeB, b[0]);
        roller.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, za + (zb - za) * t]);
      } else roller.push([a[0], a[1], za]);
    }
    const hidden = new THREE.Vector3(0, 0, 0);
    for (let j = 0; j < cap; j++) {
      const isInner = j % 2 === 0;
      const idx = j >> 1;
      const visible = j < shown;
      if (visible) {
        const a = roller[j];
        const b = roller[(j + 1) % n];
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        q.setFromAxisAngle(axisZ, ang);
        pos.set(a[0], a[1], a[2]);
        m4.compose(pos, q, one);
        (isInner ? innerRef : outerRef).current?.setMatrixAt(idx, m4);
        (isInner ? innerHullRef : outerHullRef).current?.setMatrixAt(idx, m4);
        q.identity();
        m4.compose(pos, q, one);
        pinRef.current?.setMatrixAt(j, m4);
        pinHullRef.current?.setMatrixAt(j, m4);
      } else {
        q.identity();
        m4.compose(pos.copy(hidden), q, zero);
        (isInner ? innerRef : outerRef).current?.setMatrixAt(idx, m4);
        (isInner ? innerHullRef : outerHullRef).current?.setMatrixAt(idx, m4);
        pinRef.current?.setMatrixAt(j, m4);
        pinHullRef.current?.setMatrixAt(j, m4);
      }
    }
    for (const r of [innerRef, innerHullRef, outerRef, outerHullRef, pinRef, pinHullRef]) {
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
    }
  }, [path, pathB, u0, u0B, blend, reveal, cap, slope?.ringZ, slope?.cogZ, slope?.ringX, slope?.cogX, slopeB?.ringZ, slopeB?.cogZ, slopeB?.ringX, slopeB?.cogX]); // eslint-disable-line react-hooks/exhaustive-deps

  const cast = vis.solid > 0.5;
  const showHull = !outer.idMode;
  return (
    <group>
      <instancedMesh ref={innerRef} args={[innerGeo, inner.body, half2]} castShadow={cast} frustumCulled={false} />
      {showHull ? <instancedMesh ref={innerHullRef} args={[innerHull, inner.hull, half2]} frustumCulled={false} /> : null}
      <instancedMesh ref={outerRef} args={[outerGeo, outer.body, half2]} castShadow={cast} frustumCulled={false} />
      {showHull ? <instancedMesh ref={outerHullRef} args={[outerHull, outer.hull, half2]} frustumCulled={false} /> : null}
      <instancedMesh ref={pinRef} args={[pinGeo, pin.body, cap]} frustumCulled={false} />
      {showHull ? <instancedMesh ref={pinHullRef} args={[pinHull, pin.hull, cap]} frustumCulled={false} /> : null}
    </group>
  );
};
