// Toon look: 3-band cel shading + inverted-hull outlines. Everything 3D in every series goes through these.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useBible } from "./bible";

/** Light level of the three bands, darkest -> brightest (linear). Band edges are at N.L = -1/3 and +1/3. */
export const TOON_BANDS = [0.38, 0.68, 1.0];

let gradientMap: THREE.DataTexture | null = null;

/** Shared 3-step gradient map (NearestFilter => hard cel bands). */
export const getToonGradient = (): THREE.DataTexture => {
  if (!gradientMap) {
    const data = new Uint8Array(TOON_BANDS.map((b) => Math.round(b * 255)));
    gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat, THREE.UnsignedByteType);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
};

export type ToonMaterialProps = Omit<React.ComponentProps<"meshToonMaterial">, "gradientMap">;

/** MeshToonMaterial with the shared 3-step gradient map. Pass `color` as a #RRGGBB palette value. */
export const ToonMaterial: React.FC<ToonMaterialProps> = (props) => (
  <meshToonMaterial gradientMap={getToonGradient()} {...props} />
);

export type Axis = "x" | "y" | "z";

/** World units the planar hull caps are pulled inward along the extrusion axis. */
const HULL_CAP_INSET = 0.0012;

/**
 * Build an inverted-hull geometry: the same mesh with vertices pushed outward along smoothed normals.
 * Render it with BackSide + a flat dark material to get a constant-width outline.
 */
export const makeOutlineGeometry = (
  source: THREE.BufferGeometry,
  thickness: number,
  extrusionAxis?: Axis,
): THREE.BufferGeometry => {
  const g = source.clone();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const merged = mergeVertices(g, 1e-5);
  merged.computeVertexNormals();
  const pos = merged.getAttribute("position") as THREE.BufferAttribute;
  const nor = merged.getAttribute("normal") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(nor, i);
    if (extrusionAxis) {
      // Extruded 2D shapes: offset only in the shape plane. Offsetting the caps along the extrusion axis makes the
      // triangulated cap flip and poke dark slivers through the front face.
      v[extrusionAxis] = 0;
    }
    v.normalize().multiplyScalar(thickness);
    pos.setXYZ(i, pos.getX(i) + v.x, pos.getY(i) + v.y, pos.getZ(i) + v.z);
  }
  if (extrusionAxis) {
    // Pull the hull caps a hair inside the original caps so flipped cap slivers can never z-fight with the real faces.
    merged.computeBoundingBox();
    const box = merged.boundingBox!;
    const lo = box.min[extrusionAxis];
    const hi = box.max[extrusionAxis];
    const mid = (lo + hi) / 2;
    const k = Math.max(0, 1 - (2 * HULL_CAP_INSET) / Math.max(hi - lo, 1e-6));
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v[extrusionAxis] = mid + (v[extrusionAxis] - mid) * k;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  g.dispose();
  return merged;
};

/** Default outline thickness: ~2% of object size (bible look.outline), clamped so tiny parts stay visible. */
export const defaultOutlineThickness = (geometry: THREE.BufferGeometry, ratio = 0.02, min = 0.014, max = 0.04): number => {
  geometry.computeBoundingSphere();
  const diameter = (geometry.boundingSphere?.radius ?? 1) * 2;
  return Math.min(max, Math.max(min, diameter * ratio));
};

/** Flat outline material (color from bible look.outline_color). */
export const useOutlineMaterial = (): THREE.MeshBasicMaterial => {
  const { look } = useBible();
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({
        color: look.outline_color,
        side: THREE.BackSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    [look.outline_color],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
};

/** Hull geometry for `geometry`, rebuilt only when geometry/thickness change, disposed on unmount. */
export const useOutlineGeometry = (geometry: THREE.BufferGeometry, thickness?: number, extrusionAxis?: Axis): THREE.BufferGeometry => {
  const t = thickness ?? defaultOutlineThickness(geometry);
  const hull = useMemo(() => makeOutlineGeometry(geometry, t, extrusionAxis), [geometry, t, extrusionAxis]);
  useEffect(() => () => hull.dispose(), [hull]);
  return hull;
};

export interface ToonMeshProps extends Omit<React.ComponentProps<"group">, "children"> {
  geometry: THREE.BufferGeometry;
  /** #RRGGBB, normally a bible palette value. */
  color: string;
  /** false = no outline; number = outline thickness in world units; default ~2% of size (min 0.014, max 0.04). */
  outline?: boolean | number;
  /** For extruded 2D shapes (gears, plates, slab): the extrusion axis; the outline is then offset only in the shape plane. */
  extrusionAxis?: Axis;
  castShadow?: boolean;
  receiveShadow?: boolean;
  children?: React.ReactNode;
}

/**
 * Reusable wrapper: a toon-shaded mesh + its inverted-hull outline. Transform props (position, rotation,
 * scale) go on the wrapping group so the outline follows. Children are attached inside the group.
 */
export const ToonMesh: React.FC<ToonMeshProps> = ({
  geometry,
  color,
  outline = true,
  extrusionAxis,
  castShadow = true,
  receiveShadow = true,
  children,
  ...groupProps
}) => {
  const { look } = useBible();
  const outlineMaterial = useOutlineMaterial();
  const wantOutline = outline !== false && look.outlines;
  const hull = useOutlineGeometry(geometry, typeof outline === "number" ? outline : undefined, extrusionAxis);
  return (
    <group {...groupProps}>
      <mesh geometry={geometry} castShadow={castShadow} receiveShadow={receiveShadow}>
        <ToonMaterial color={color} />
      </mesh>
      {wantOutline ? <mesh geometry={hull} material={outlineMaterial} /> : null}
      {children}
    </group>
  );
};
