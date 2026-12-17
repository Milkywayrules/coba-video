// The set every episode is built on: navy void with a fading floor grid, an asphalt slab, and a dashed road line.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { usePalette } from "./bible";
import { ToonMesh } from "./toon";

const roundedRect = (w: number, d: number, r: number): THREE.Shape => {
  const x = -w / 2;
  const y = -d / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r);
  s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d);
  s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2, false);
  return s;
};

const gridVertex = /* glsl */ `
varying vec2 vXZ;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vXZ = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const gridFragment = /* glsl */ `
uniform vec3 uBg;
uniform vec3 uLine;
uniform float uCell;
uniform float uHalfWidth;
uniform float uFadeStart;
uniform float uFadeEnd;
varying vec2 vXZ;
void main() {
  vec2 p = vXZ / uCell;
  vec2 d = abs(fract(p - 0.5) - 0.5) * uCell;          // world distance to nearest grid line
  vec2 aa = fwidth(vXZ) * 0.75;
  vec2 l = 1.0 - smoothstep(uHalfWidth - aa, uHalfWidth + aa, d);
  float line = max(l.x, l.y);
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, length(vXZ));
  gl_FragColor = vec4(mix(uBg, uLine, line * fade), 1.0);
  #include <colorspace_fragment>
}`;

export interface FloorGridProps {
  y: number;
  /** Grid cell size in world units. */
  cell?: number;
  /** Half line width in world units. */
  halfWidth?: number;
  fadeStart?: number;
  fadeEnd?: number;
}

export const FloorGrid: React.FC<FloorGridProps> = ({ y, cell = 2, halfWidth = 0.02, fadeStart = 10, fadeEnd = 34 }) => {
  const { background, grid } = usePalette();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: gridVertex,
        fragmentShader: gridFragment,
        uniforms: {
          uBg: { value: new THREE.Color(background) },
          uLine: { value: new THREE.Color(grid) },
          uCell: { value: cell },
          uHalfWidth: { value: halfWidth },
          uFadeStart: { value: fadeStart },
          uFadeEnd: { value: fadeEnd },
        },
      }),
    [background, grid, cell, halfWidth, fadeStart, fadeEnd],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} material={material} receiveShadow={false}>
      <planeGeometry args={[120, 120]} />
    </mesh>
  );
};

export interface StageProps {
  /** Slab size in world units (1 unit = 100 mm): X = direction of travel, Z = road width. */
  width?: number;
  depth?: number;
  thickness?: number;
  cornerRadius?: number;
  /** Dashed road centre line along X. */
  dashLength?: number;
  dashGap?: number;
  dashWidth?: number;
}

/** Slab top is at y = 0. Floor grid sits just under the slab bottom. */
export const Stage: React.FC<StageProps> = ({
  width = 7.2,
  depth = 3.4,
  thickness = 0.4,
  cornerRadius = 0.3,
  dashLength = 0.9,
  dashGap = 0.6,
  dashWidth = 0.14,
}) => {
  const palette = usePalette();
  const slabGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(roundedRect(width, depth, cornerRadius), { depth: thickness, bevelEnabled: false, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); // shape XY -> XZ, extrusion up (+Y)
    g.translate(0, -thickness, 0);
    return g;
  }, [width, depth, thickness, cornerRadius]);
  const dashGeo = useMemo(() => new THREE.BoxGeometry(dashLength, 0.012, dashWidth), [dashLength, dashWidth]);
  useEffect(() => () => slabGeo.dispose(), [slabGeo]);
  useEffect(() => () => dashGeo.dispose(), [dashGeo]);

  const dashes = useMemo(() => {
    const pitch = dashLength + dashGap;
    const n = Math.floor((width - 0.8) / pitch);
    const x0 = -((n - 1) * pitch) / 2;
    return Array.from({ length: n }, (_, i) => x0 + i * pitch);
  }, [width, dashLength, dashGap]);

  return (
    <group>
      <FloorGrid y={-thickness - 0.002} />
      <ToonMesh geometry={slabGeo} color={palette.stage} outline={0.04} extrusionAxis="y" castShadow={false} rimLight={false} />
      {dashes.map((x) => (
        <mesh key={x} geometry={dashGeo} position={[x, 0.006, 0]}>
          <meshBasicMaterial color={palette.stage_line} />
        </mesh>
      ))}
    </group>
  );
};
