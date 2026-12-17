// Instanced chain: two plate layers (inner/outer links) + pins, all toon-shaded with outlines.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useBible } from "./bible";
import { chainPoint, type ChainLayout } from "./chain";
import { CHAIN_PITCH_MM, MM } from "./gear";
import { ToonMaterial, useOutlineGeometry, useOutlineMaterial } from "./toon";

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

const plateGeometry = (zInnerMm: number, thicknessMm: number): THREE.BufferGeometry => {
  const shape = stadium(CHAIN_PITCH_MM, 4.2);
  const depth = thicknessMm * MM;
  const side = (z0: number) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, z0);
    return g;
  };
  const merged = mergeGeometries([side(zInnerMm * MM), side(-(zInnerMm + thicknessMm) * MM)], false);
  return merged ?? side(0);
};

export interface ChainProps {
  layout: ChainLayout;
  /** Chain advance in link units (rollers sit at i + u0). */
  u0: number;
  /** Plate thickness of the sprocket(s) the chain runs on, mm. Plates straddle it. Default 6. */
  gearThicknessMm?: number;
  outerColor?: string;
  innerColor?: string;
  pinColor?: string;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const axisZ = new THREE.Vector3(0, 0, 1);
const pos = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);

export const Chain: React.FC<ChainProps> = ({ layout, u0, gearThicknessMm = 6, outerColor, innerColor, pinColor }) => {
  const { palette } = useBible();
  const outerC = outerColor ?? palette.gold;
  const innerC = useMemo(
    () => innerColor ?? "#" + new THREE.Color(palette.gold).lerp(new THREE.Color(palette.steel_dark), 0.28).getHexString(THREE.SRGBColorSpace),
    [innerColor, palette.gold, palette.steel_dark],
  );
  const pinC = pinColor ?? palette.steel;

  const plateT = 1.8;
  const half = gearThicknessMm / 2;
  const innerGeo = useMemo(() => plateGeometry(half + 0.5, plateT), [half]);
  const outerGeo = useMemo(() => plateGeometry(half + 0.5 + plateT + 0.35, plateT), [half]);
  const pinGeo = useMemo(() => {
    const len = (half + 0.5 + 2 * plateT + 0.35 + 0.9) * 2 * MM;
    const g = new THREE.CylinderGeometry(2.4 * MM, 2.4 * MM, len, 12);
    g.rotateX(Math.PI / 2);
    return g;
  }, [half]);
  useEffect(() => () => [innerGeo, outerGeo, pinGeo].forEach((g) => g.dispose()), [innerGeo, outerGeo, pinGeo]);

  const innerHull = useOutlineGeometry(innerGeo, 0.012, "z");
  const outerHull = useOutlineGeometry(outerGeo, 0.012, "z");
  const pinHull = useOutlineGeometry(pinGeo, 0.012, "z");
  const outlineMat = useOutlineMaterial();

  const half2 = layout.links / 2;
  const innerRef = useRef<THREE.InstancedMesh>(null);
  const innerHullRef = useRef<THREE.InstancedMesh>(null);
  const outerRef = useRef<THREE.InstancedMesh>(null);
  const outerHullRef = useRef<THREE.InstancedMesh>(null);
  const pinRef = useRef<THREE.InstancedMesh>(null);
  const pinHullRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const n = layout.links;
    const roller: [number, number][] = [];
    for (let i = 0; i < n; i++) roller.push(chainPoint(layout, i + u0));
    for (let j = 0; j < n; j++) {
      const a = roller[j];
      const b = roller[(j + 1) % n];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      q.setFromAxisAngle(axisZ, ang);
      pos.set(a[0], a[1], 0);
      m4.compose(pos, q, one);
      const isInner = j % 2 === 0;
      const idx = j >> 1;
      (isInner ? innerRef : outerRef).current?.setMatrixAt(idx, m4);
      (isInner ? innerHullRef : outerHullRef).current?.setMatrixAt(idx, m4);
      q.identity();
      pos.set(a[0], a[1], 0);
      m4.compose(pos, q, one);
      pinRef.current?.setMatrixAt(j, m4);
      pinHullRef.current?.setMatrixAt(j, m4);
    }
    for (const r of [innerRef, innerHullRef, outerRef, outerHullRef, pinRef, pinHullRef]) {
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout, u0]);

  return (
    <group>
      <instancedMesh ref={innerRef} args={[innerGeo, undefined, half2]} castShadow frustumCulled={false}>
        <ToonMaterial color={innerC} />
      </instancedMesh>
      <instancedMesh ref={innerHullRef} args={[innerHull, outlineMat, half2]} frustumCulled={false} />
      <instancedMesh ref={outerRef} args={[outerGeo, undefined, half2]} castShadow frustumCulled={false}>
        <ToonMaterial color={outerC} />
      </instancedMesh>
      <instancedMesh ref={outerHullRef} args={[outerHull, outlineMat, half2]} frustumCulled={false} />
      <instancedMesh ref={pinRef} args={[pinGeo, undefined, layout.links]} frustumCulled={false}>
        <ToonMaterial color={pinC} />
      </instancedMesh>
      <instancedMesh ref={pinHullRef} args={[pinHull, outlineMat, layout.links]} frustumCulled={false} />
    </group>
  );
};
