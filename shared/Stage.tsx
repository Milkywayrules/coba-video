// The set every episode is built on: navy void with a fading floor grid, an asphalt slab, and a dashed road line.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useVideoConfig } from "remotion";
import * as THREE from "three";
import { hasGradientBackdrop, useBible, usePalette } from "./bible";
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
uniform vec2 uScroll;
uniform float uCenterX;
uniform float uOpaque;
varying vec2 vXZ;
void main() {
  vec2 p = (vXZ - uScroll) / uCell;
  vec2 d = abs(fract(p - 0.5) - 0.5) * uCell;          // world distance to nearest grid line (the pattern moves with uScroll)
  vec2 aa = fwidth(vXZ) * 0.75;
  vec2 l = 1.0 - smoothstep(uHalfWidth - aa, uHalfWidth + aa, d);
  float line = max(l.x, l.y);
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, length(vXZ - vec2(uCenterX, 0.0)));
  float a = line * fade;
  // opaque: the plane carries the background color; otherwise only the lines are drawn (the CSS gradient backdrop shows through)
  gl_FragColor = vec4(mix(uBg, uLine, a), mix(a, 1.0, uOpaque));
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
  /** Moves the grid pattern along X (world units) without moving the fade: a treadmill floor for "the bike rolls" shots. */
  scrollX?: number;
  /** World X the grid (and its fade-out) is centred on: follow the subject when it travels far from the origin. Default 0. */
  centerX?: number;
}

export const FloorGrid: React.FC<FloorGridProps> = ({ y, cell = 2, halfWidth = 0.02, fadeStart = 10, fadeEnd = 34, scrollX = 0, centerX = 0 }) => {
  const bible = useBible();
  const { background, grid } = bible.palette;
  const opaque = !hasGradientBackdrop(bible);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: gridVertex,
        fragmentShader: gridFragment,
        transparent: !opaque,
        uniforms: {
          uOpaque: { value: opaque ? 1 : 0 },
          uBg: { value: new THREE.Color(background) },
          uLine: { value: new THREE.Color(grid) },
          uCell: { value: cell },
          uHalfWidth: { value: halfWidth },
          uFadeStart: { value: fadeStart },
          uFadeEnd: { value: fadeEnd },
          uScroll: { value: new THREE.Vector2(0, 0) },
          uCenterX: { value: 0 },
        },
      }),
    [background, grid, cell, halfWidth, fadeStart, fadeEnd, opaque],
  );
  material.uniforms.uScroll.value.set(scrollX, 0);
  material.uniforms.uCenterX.value = centerX;
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, y, 0]} material={material} receiveShadow={false} renderOrder={-10}>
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
  /** Slab X extent (world units). Default: centred, `width` long. A road split in two (flat + ramp) uses one Stage per piece. */
  xMin?: number;
  xMax?: number;
  /** Draw the floor grid under the slab (default true; false for the second piece of a split road). */
  grid?: boolean;
  /** Treadmill: the road dashes and the floor grid slide this far along X (world units), so a rolling bike can stay put. */
  scrollX?: number;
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
  xMin,
  xMax,
  grid = true,
  scrollX = 0,
}) => {
  const palette = usePalette();
  const x0 = xMin ?? -width / 2;
  const x1 = xMax ?? width / 2;
  const length = x1 - x0;
  const slabGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(roundedRect(length, depth, cornerRadius), { depth: thickness, bevelEnabled: false, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); // shape XY -> XZ, extrusion up (+Y)
    g.translate(0, -thickness, 0);
    return g;
  }, [length, depth, thickness, cornerRadius]);
  const dashGeo = useMemo(() => new THREE.BoxGeometry(dashLength, 0.012, dashWidth), [dashLength, dashWidth]);
  useEffect(() => () => slabGeo.dispose(), [slabGeo]);
  useEffect(() => () => dashGeo.dispose(), [dashGeo]);

  // Dashes sit on a fixed lattice (centres at k * pitch + scroll) so two road pieces line up, and slide with `scrollX`.
  // Dashes crossing an end of the slab are clipped to it (a road split in two pieces keeps its dashes while they roll over the join).
  const pitch = dashLength + dashGap;
  const first = Math.floor((x0 - dashLength / 2 - scrollX) / pitch);
  const last = Math.ceil((x1 + dashLength / 2 - scrollX) / pitch);
  const dashes: { k: number; x: number; len: number }[] = [];
  for (let k = first; k <= last; k++) {
    const c = k * pitch + scrollX;
    const a = Math.max(x0 + 0.3, c - dashLength / 2);
    const b = Math.min(x1 - 0.3, c + dashLength / 2);
    if (b - a > 0.02) dashes.push({ k, x: (a + b) / 2, len: b - a });
  }

  return (
    <group>
      {grid ? <FloorGrid y={-thickness - 0.002} scrollX={scrollX} /> : null}
      <group position={[(x0 + x1) / 2, 0, 0]}>
        <ToonMesh geometry={slabGeo} color={palette.stage} outline={0.04} extrusionAxis="y" castShadow={false} rimLight={false} />
      </group>
      {dashes.map(({ k, x, len }) => (
        <mesh key={k} geometry={dashGeo} position={[x, 0.006, 0]} scale={[len / dashLength, 1, 1]}>
          <meshBasicMaterial color={palette.stage_line} />
        </mesh>
      ))}
    </group>
  );
};

/** Small deterministic PRNG (mulberry32): the grain is the same on every frame and every tab. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Fine static film grain over the backdrop gradient (bible look.backdrop.grain = amplitude 0..1). It dithers the smooth
 * gradient, so it does not band after the platform re-compresses the video. Mount it BELOW the 3D canvas: only the backdrop gets it.
 * Black and white speckles of random alpha (zero mean: it never shifts the palette). Static, seeded: identical on every frame.
 */
export const BackdropGrain: React.FC = () => {
  const amount = useBible().look.backdrop?.grain ?? 0;
  const { width, height } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const img = ctx.createImageData(width, height);
    const rnd = mulberry32(20240611);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = rnd() < 0.5 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = Math.round(255 * amount * rnd() * 2); // mean alpha = amount
    }
    ctx.putImageData(img, 0, 0);
  }, [width, height, amount]);
  if (amount <= 0) return null;
  return <canvas ref={ref} width={width} height={height} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
};

export interface ContactShadowProps {
  /** Length along the road and width across it (world units). */
  size?: [number, number];
  /** Peak opacity 0..1 (already multiplied by how solid the part is). */
  opacity: number;
}

/**
 * Soft dark blob lying on the road (local y = 0, +Y up): the contact shadow under a tire. Drawn only when the bible says so
 * (look.backdrop.contact_shadow). Colour = palette.background_edge, so it stays in the palette.
 */
export const ContactShadow: React.FC<ContactShadowProps> = ({ size = [3.2, 1.0], opacity }) => {
  const bible = useBible();
  const on = bible.look.backdrop?.contact_shadow ?? false;
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.75)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; // a round blob; the plane is long and narrow, which stretches it into an ellipse
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texture, color: bible.palette.background_edge ?? bible.palette.background, transparent: true, depthWrite: false, toneMapped: false }),
    [texture, bible.palette.background_edge, bible.palette.background],
  );
  useEffect(() => () => { texture.dispose(); material.dispose(); }, [texture, material]);
  if (!on || opacity <= 0.004) return null;
  material.opacity = Math.min(1, opacity);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={material} renderOrder={1}>
      <planeGeometry args={size} />
    </mesh>
  );
};
