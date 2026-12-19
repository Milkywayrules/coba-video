// Toon look: 3-band cel shading + inverted-hull outlines. Everything 3D in every series goes through these.
//
// On top of plain toon shading every mesh also knows the focus system (shared/focus.tsx):
//   solid  - cel shading in the part's real material color (bible `materials`), plus a fresnel rim light on dark
//            materials (bible look.rim_light) and a light-tinted outline hull on them, so black tires/saddles/chainrings
//            keep a readable edge against the navy background (bible look.min_edge_contrast).
//   ghost  - x-ray: translucent body in ghost.color with brighter fresnel edges and a faint light outline, no shadows.
//   highlight - pulsing orange rim glow + thicker orange outline hull (bible `highlight`).
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useBible, type Bible } from "./bible";
import { usePartVisual, type PartVisual } from "./focus";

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

/** MeshToonMaterial with the shared 3-step gradient map. Pass `color` as a #RRGGBB bible value. */
export const ToonMaterial: React.FC<ToonMaterialProps> = (props) => (
  <meshToonMaterial gradientMap={getToonGradient()} {...props} />
);

export type Axis = "x" | "y" | "z";

/** World units the planar hull caps are pulled inward along the extrusion axis. */
const HULL_CAP_INSET = 0.0012;

/** Hull width of parts whose line is not limited by their own size (frame, wheels): effectively no world-space cap. */
const NO_CAP = 1e3;

/**
 * Build an inverted-hull geometry: the same mesh with smoothed outward normals and a per-vertex `aHull` = (line width in px
 * at 1080 px frame width, max line width in world units). The hull material (makeHullMaterial) pushes every vertex outward IN THE
 * VERTEX SHADER by `normal * width * viewDepth / focal`, so the line is the same number of screen pixels whatever the part's size
 * and the camera distance (the old build baked a world-space thickness proportional to the part size: big parts got fat lines).
 * Render it with BackSide + a flat dark material.
 */
export const makeHullGeometry = (source: THREE.BufferGeometry, px: number, capWorld: number = NO_CAP, extrusionAxis?: Axis): THREE.BufferGeometry => {
  const g = source.clone();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const merged = mergeVertices(g, 1e-5);
  merged.computeVertexNormals();
  const pos = merged.getAttribute("position") as THREE.BufferAttribute;
  const nor = merged.getAttribute("normal") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const hull = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(nor, i);
    if (extrusionAxis) {
      // Extruded 2D shapes: offset only in the shape plane. Offsetting the caps along the extrusion axis makes the
      // triangulated cap flip and poke dark slivers through the front face.
      v[extrusionAxis] = 0;
    }
    v.normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
    hull[i * 2] = px;
    hull[i * 2 + 1] = capWorld;
  }
  nor.needsUpdate = true;
  merged.setAttribute("aHull", new THREE.BufferAttribute(hull, 2));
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

/** Size class of a part, in world units: ~2% of its diameter (bible look.outline, clamped 0.014..0.04), or an explicit number from the part. It only decides how a part's line is scaled (see hullWidth), never how thick it is in the world. */
export const defaultOutlineThickness = (geometry: THREE.BufferGeometry, ratio = 0.02, min = 0.014, max = 0.04): number => {
  geometry.computeBoundingSphere();
  const diameter = (geometry.boundingSphere?.radius ?? 1) * 2;
  return Math.min(max, Math.max(min, diameter * ratio));
};

/** Fresnel rim light on dark materials: strength of the tint and fresnel value where it starts. */
const RIM_STRENGTH = 0.7;
const RIM_START = 0.42;
/** Outline color of dark parts = outline_color lerped this far toward look.rim_light (keeps >= 3:1 vs the backdrop, less glare). */
const DARK_HULL_MIX = 1.0;
/** `light` style only: dark parts get a light line this much wider. */
const LIGHT_STYLE_DARK_WIDTH = 1.3;
/** Thin parts (spokes, cables): their line is this share of the normal one. */
const THIN_WIDTH = 0.4;
/** How far a small part's line may grow in the world, as a multiple of its size class: keeps chain links / bolts from being swallowed by a 3 px line in a wide shot. */
const SMALL_CAP_MULT = 1.6;

const smooth01 = (a: number, b: number, x: number): number => smoothstep(a, b, x);

export interface HullWidth {
  /** Line width in px at 1080 px frame width. */
  px: number;
  /** Largest width in world units (small parts only). */
  cap: number;
}

/**
 * Screen-space line width of a SOLID part: bible look.outline_px (silhouette of big parts) times, for small parts, look.inner_line_scale
 * (a mild factor: big parts end up at most ~1.3x the small ones). `base` is the part's size class in world units (0.014 = small, >= 0.034 = big).
 * Small parts also have a world-space cap, so at wide camera distances a bolt or chain link keeps a hairline instead of a blob.
 */
export const hullWidth = (look: { outline_px: number; inner_line_scale: number; outline_style?: string }, base: number, opts: { thin?: boolean; dark?: number } = {}): HullWidth => {
  const size = smooth01(0.014, 0.034, base);
  let px = look.outline_px * (look.inner_line_scale + (1 - look.inner_line_scale) * size);
  if (opts.thin) px *= THIN_WIDTH;
  if (look.outline_style !== "ink" && (opts.dark ?? 0) > 0.5) px *= LIGHT_STYLE_DARK_WIDTH;
  return { px, cap: base * SMALL_CAP_MULT * (1 + (NO_CAP - 1) * size ** 2) };
};

/** Hull geometry for `geometry`, rebuilt only when geometry/width change, disposed on unmount. */
export const useHullGeometry = (geometry: THREE.BufferGeometry, px: number, cap: number = NO_CAP, extrusionAxis?: Axis): THREE.BufferGeometry => {
  const hull = useMemo(() => makeHullGeometry(geometry, px, cap, extrusionAxis), [geometry, px, cap, extrusionAxis]);
  useEffect(() => () => hull.dispose(), [hull]);
  return hull;
};

// ---------------------------------------------------------------------------------------------------------------
// Focus-aware materials
// ---------------------------------------------------------------------------------------------------------------

type Uniform<T> = { value: T };

/**
 * Screen-space window the Ghost is allowed to be drawn in (normalised, top-left origin: x0, y0, x1, y1) and the viewport
 * size in px. Scene3D keeps them in sync with the bible safe zones; the Ghost fades out softly at the window edge, so a
 * translucent bike can never poke into the side margins or the caption zone during a camera move.
 * Solid parts are never masked: the camera frames them (fitOrbit).
 */
export const GHOST_WINDOW: Uniform<THREE.Vector4> = { value: new THREE.Vector4(0, 0, 1, 1) };
export const GHOST_VIEWPORT: Uniform<THREE.Vector2> = { value: new THREE.Vector2(1080, 1920) };
/** Camera distance to its target (world units): Scene3D keeps it in sync. Drives the distance-based ghost opacity. */
export const CAMERA_DISTANCE: Uniform<number> = { value: 40 };
/** Distance-based ghost body opacity: x = opacity at distance_far (far), y = opacity at distance_near (near), z = distance_near, w = distance_far. Scene3D keeps it in sync with the bible. */
export const GHOST_OPACITY: Uniform<THREE.Vector4> = { value: new THREE.Vector4(0.1, 0.1, 14, 70) };
/** Near-camera ghost fade (bible ghost.near_fade): x = view distance (world units) at and below which ghost body+edges are invisible, y = distance at and above which they are fully visible. Scene3D keeps it in sync. */
export const GHOST_NEAR_FADE: Uniform<THREE.Vector2> = { value: new THREE.Vector2(0, 0.001) };
/** Soft edge width of the ghost window, as a fraction of the viewport. */
const GHOST_WINDOW_FEATHER = 0.04;

interface FocusUniforms {
  uSolid: Uniform<number>;
  uGhost: Uniform<number>;
  uGhostOpacity: Uniform<number>;
  uGhostFloor: Uniform<number>;
  uGhostOp: Uniform<THREE.Vector4>;
  uCamDist: Uniform<number>;
  uNearFade: Uniform<THREE.Vector2>;
  uGhostEdge: Uniform<number>;
  uGhostColor: Uniform<THREE.Color>;
  uRimColor: Uniform<THREE.Color>;
  uRimStrength: Uniform<number>;
  uRimStart: Uniform<number>;
  uHiColor: Uniform<THREE.Color>;
  uHiAmt: Uniform<number>;
  uHiPulse: Uniform<number>;
  uHiTint: Uniform<number>;
  uMetal: Uniform<number>;
  uGhostWin: Uniform<THREE.Vector4>;
  uViewport: Uniform<THREE.Vector2>;
  uIdMode: Uniform<number>;
  uIdColor: Uniform<THREE.Color>;
}

const UNIFORM_DECLS = /* glsl */ `
uniform float uSolid;
uniform float uGhost;
uniform float uGhostOpacity;
uniform float uGhostFloor;
uniform vec4 uGhostOp;
uniform float uCamDist;
uniform vec2 uNearFade;
uniform float uGhostEdge;
uniform vec3 uGhostColor;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimStart;
uniform vec3 uHiColor;
uniform float uHiAmt;
uniform float uHiPulse;
uniform float uHiTint;
uniform float uMetal;
uniform vec4 uGhostWin;
uniform vec2 uViewport;
uniform float uIdMode;
uniform vec3 uIdColor;
`;

// 1 inside the ghost window, fading to 0 at its edge (see GHOST_WINDOW).
const GHOST_MASK_FN = /* glsl */ `
float ghostMask( vec4 win, vec2 viewport ) {
  vec2 sp = vec2( gl_FragCoord.x / viewport.x, 1.0 - gl_FragCoord.y / viewport.y );
  float f = ${GHOST_WINDOW_FEATHER.toFixed(3)};
  float mx = smoothstep( win.x, win.x + f, sp.x ) * ( 1.0 - smoothstep( win.z - f, win.z, sp.x ) );
  float my = smoothstep( win.y, win.y + f, sp.y ) * ( 1.0 - smoothstep( win.w - f, win.w, sp.y ) );
  return mx * my;
}
`;

// Replaces three's <opaque_fragment> (which would force alpha = 1 for opaque materials). Because alpha is computed here,
// `material.transparent` can be switched at runtime (solid <-> fading) without recompiling the program.
const FRAGMENT_MAIN = /* glsl */ `
{
  vec3 nrm = normalize( normal );
  float fres = 1.0 - clamp( abs( dot( nrm, normalize( vViewPosition ) ) ), 0.0, 1.0 );
  float baseL = dot( diffuse, vec3( 0.2126, 0.7152, 0.0722 ) );
  float dark = 1.0 - smoothstep( 0.05, 0.22, baseL );
  float rim = smoothstep( uRimStart, uRimStart + 0.10, fres ) * dark;
  vec3 lit = outgoingLight;
  #if NUM_DIR_LIGHTS > 0
  if ( uMetal > 0.001 ) {
    // Polished metal, still toon: the three cel bands stay, plus (1) a banded "studio sky" reflection (bright upper band,
    // dark lower band, hard edges) and (2) one hard-edged specular band from the key light.
    vec3 Ld = normalize( directionalLights[ 0 ].direction );
    vec3 V = normalize( vViewPosition );
    float ndh = max( dot( nrm, normalize( Ld + V ) ), 0.0 );
    vec3 R = reflect( -V, nrm );
    float e = R.y * 0.85 + R.x * 0.30;
    float sky = smoothstep( 0.16, 0.19, e );
    float ground = 1.0 - smoothstep( -0.32, -0.29, e );
    float spec = smoothstep( 0.962, 0.970, ndh );
    vec3 m = outgoingLight * ( 1.0 + 0.32 * sky - 0.42 * ground );
    m = mix( m, vec3( 0.97, 0.985, 1.0 ), spec * 0.92 );
    lit = mix( outgoingLight, m, uMetal );
  }
  #endif
  vec3 solidRGB = mix( lit, uRimColor, rim * uRimStrength );
  float hl = uHiAmt * uHiTint * smoothstep( 0.30, 0.75, fres ) * ( 0.55 + 0.45 * uHiPulse );
  solidRGB = mix( solidRGB, uHiColor, clamp( hl, 0.0, 1.0 ) );
  float edgeT = smoothstep( 0.25, 0.9, fres );
  // uGhostOpacity < 0: auto = by camera distance (far wide shots a little fainter, close-ups a little stronger)
  float gBody = uGhostOpacity >= 0.0 ? uGhostOpacity : mix( uGhostOp.y, uGhostOp.x, smoothstep( uGhostOp.z, uGhostOp.w, uCamDist ) );
  gBody = max( gBody, uGhostFloor );
  float ghostA = mix( gBody, max( uGhostEdge, uGhostFloor ), edgeT );
  vec3 ghostRGB = mix( uGhostColor, vec3( 1.0 ), 0.45 * edgeT );
  float aSolid = uSolid;
  // near-camera fade: ghost parts close to the lens (view distance < near_fade) vanish; and a ghost layer leaving (uSolid -> 1) goes out faster than linearly
  float nearK = smoothstep( uNearFade.x, uNearFade.y, length( vViewPosition ) );
  float aGhost = uGhost * ghostA * ghostMask( uGhostWin, uViewport ) * nearK * ( 1.0 - uSolid );
  float aTot = aSolid + aGhost;
  vec3 rgb = ( solidRGB * aSolid + ghostRGB * aGhost ) / max( aTot, 1e-4 );
  gl_FragColor = vec4( rgb, clamp( aTot, 0.0, 1.0 ) );
  if ( uIdMode > 0.5 ) gl_FragColor = vec4( uIdColor, 1.0 );
}
`;

export const linearLuminance = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 for black materials, 0 for light ones (mirrors the fragment shader). Dark materials get the rim light + light outline. */
export const darknessOf = (color: string): number => 1 - smoothstep(0.05, 0.22, linearLuminance(new THREE.Color(color)));

const stripOpaque = (shader: THREE.WebGLProgramParametersWithUniforms): void => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "gl_FragColor = vec4( outgoingLight, diffuseColor.a );");
};

interface Palette3 {
  outline: THREE.Color;
  rim: THREE.Color;
  ghost: THREE.Color;
  ghostEdge: THREE.Color;
  highlight: THREE.Color;
}

const palette3 = (bible: Bible): Palette3 => {
  const ghost = new THREE.Color(bible.ghost.color);
  return {
    outline: new THREE.Color(bible.look.outline_color),
    rim: new THREE.Color(bible.look.rim_light),
    ghost,
    ghostEdge: ghost.clone().lerp(new THREE.Color(1, 1, 1), 0.55),
    highlight: new THREE.Color(bible.highlight.color),
  };
};

const makeBodyMaterial = (color: string, bible: Bible): { material: THREE.MeshToonMaterial; uniforms: FocusUniforms } => {
  const p = palette3(bible);
  const uniforms: FocusUniforms = {
    uSolid: { value: 1 },
    uGhost: { value: 0 },
    uGhostOpacity: { value: -1 },
    uGhostFloor: { value: 0 },
    uGhostOp: GHOST_OPACITY,
    uCamDist: CAMERA_DISTANCE,
    uNearFade: GHOST_NEAR_FADE,
    uGhostEdge: { value: bible.ghost.edge_opacity },
    uGhostColor: { value: p.ghost },
    uRimColor: { value: p.rim },
    uRimStrength: { value: RIM_STRENGTH },
    uRimStart: { value: RIM_START },
    uHiColor: { value: p.highlight },
    uHiAmt: { value: 0 },
    uHiPulse: { value: 0 },
    uHiTint: { value: 1 },
    uMetal: { value: 0 },
    uGhostWin: GHOST_WINDOW,
    uViewport: GHOST_VIEWPORT,
    uIdMode: { value: 0 },
    uIdColor: { value: new THREE.Color(1, 0, 1) },
  };
  const material = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient() });
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `${UNIFORM_DECLS}\n${GHOST_MASK_FN}\nvoid main() {`).replace("#include <opaque_fragment>", FRAGMENT_MAIN);
  };
  material.customProgramCacheKey = () => "focus-toon-v5";
  return { material, uniforms };
};

// Vertex stage of every outline hull: push the vertex outward along its (view-space) normal by `aHull.x` px (at 1080 px width),
// capped at `aHull.y` world units. px -> world: one pixel at view depth d is 2 d / (P[1][1] * viewport height).
const HULL_VERTEX = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
vec3 hullN = normal;
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  hullN = mat3( instanceMatrix ) * hullN;
#endif
mvPosition = modelViewMatrix * mvPosition;
vHullDist = length( mvPosition.xyz );
float hullDepth = max( -mvPosition.z, 0.5 );
float hullWorld = min( aHull.x * ( uViewport.x / 1080.0 ) * 2.0 * hullDepth / ( projectionMatrix[ 1 ][ 1 ] * uViewport.y ), aHull.y );
mvPosition.xyz += normalize( normalMatrix * hullN ) * hullWorld;
gl_Position = projectionMatrix * mvPosition;
`;

const makeHullMaterial = (color: THREE.ColorRepresentation): THREE.MeshBasicMaterial => {
  const material = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const uGhostShare = { value: 0 };
  material.userData.uGhostShare = uGhostShare;
  // Outline of a ghost part is masked by the ghost window like the body is (share = how ghostly the part is).
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGhostWin = GHOST_WINDOW;
    shader.uniforms.uViewport = GHOST_VIEWPORT;
    shader.uniforms.uGhostShare = uGhostShare;
    shader.uniforms.uNearFade = GHOST_NEAR_FADE;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "attribute vec2 aHull;\nuniform vec2 uViewport;\nvarying float vHullDist;\nvoid main() {")
      .replace("#include <project_vertex>", HULL_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `uniform vec4 uGhostWin;\nuniform vec2 uViewport;\nuniform float uGhostShare;\nuniform vec2 uNearFade;\nvarying float vHullDist;\n${GHOST_MASK_FN}\nvoid main() {`)
      .replace("#include <opaque_fragment>", "gl_FragColor = vec4( outgoingLight, diffuseColor.a * mix( 1.0, ghostMask( uGhostWin, uViewport ) * smoothstep( uNearFade.x, uNearFade.y, vHullDist ), uGhostShare ) );");
  };
  material.customProgramCacheKey = () => "focus-hull-v4";
  return material;
};

export interface ToonMaterials {
  body: THREE.MeshToonMaterial;
  /** Outline hull material (dark navy, or light rim color on dark parts, light ghost edge in ghost state). */
  hull: THREE.MeshBasicMaterial;
  vis: PartVisual;
  /** 0..1, how dark the material is (drives the rim light). */
  dark: number;
  /** True in the part-id debug pass: draw flat colors, no outlines. */
  idMode: boolean;
}

const tmpA = new THREE.Color();

/**
 * Body + outline materials for one color, kept in sync with the focus state of the nearest FocusPart/Ghost/Highlight.
 * Share them between the meshes of one part (ToonMesh does this for you; instanced meshes call it directly).
 */
export interface ToonMaterialOptions {
  /** Multiplier of the rim light strength. Tires: bible look.tire_rim_scale. */
  rimScale?: number;
  /** Fresnel value where the rim light starts (default 0.42; higher = a thinner line at the very edge). Tires: bible look.tire_rim_start. */
  rimStart?: number;
  /** Thin part (spokes, cables): the ghost body never drops below bible ghost.thin_floor, and its ghost line is kept. */
  thin?: boolean;
}

export const useToonMaterials = (color: string, rimLight = true, highlightTint = 1, metal = 0, opts: ToonMaterialOptions = {}): ToonMaterials => {
  const bible = useBible();
  const vis = usePartVisual();
  const dark = useMemo(() => (rimLight ? darknessOf(color) : 0), [color, rimLight]);
  const { body, hull, palette } = useMemo(() => {
    const m = makeBodyMaterial(color, bible);
    return { body: m.material, hull: makeHullMaterial(bible.look.outline_color), palette: palette3(bible) };
  }, [color, bible]);
  useEffect(
    () => () => {
      body.dispose();
      hull.dispose();
    },
    [body, hull],
  );

  const u = body.userData.uniforms as FocusUniforms;
  const idMode = vis.idColor !== undefined;
  const fading = vis.solid < 0.999;
  u.uSolid.value = vis.solid;
  u.uGhost.value = vis.ghost;
  u.uGhostOpacity.value = vis.ghostOpacity;
  u.uGhostFloor.value = opts.thin ? bible.ghost.thin_floor ?? 0 : 0;
  u.uHiAmt.value = vis.highlight;
  u.uHiPulse.value = vis.pulse;
  u.uHiTint.value = highlightTint;
  u.uMetal.value = metal;
  if (vis.highlightColor) u.uHiColor.value.set(vis.highlightColor);
  else u.uHiColor.value.copy(palette.highlight);
  const rimScale = opts.rimScale ?? 1;
  u.uRimStrength.value = rimLight ? RIM_STRENGTH * rimScale : 0;
  u.uRimStart.value = opts.rimStart ?? RIM_START;
  u.uIdMode.value = idMode ? 1 : 0;
  if (vis.idColor) u.uIdColor.value.copy(vis.idColor);
  body.transparent = fading;
  body.depthWrite = !fading;

  // Outline: navy on light parts, rim-light blue on dark parts, faint light line on ghost parts.
  // ink style: every solid part gets the ink line (dark parts keep their fresnel rim light on the body for separation from the navy)
  const solidHull = tmpA.copy(palette.outline).lerp(palette.rim, bible.look.outline_style === "ink" ? 0 : dark * DARK_HULL_MIX);
  // Ghost <-> solid: the solid part materialises in its REAL colors inside the ghost. The ink hull is a back-face shell that shows
  // through a half-transparent body, so while the body is still fading in it stays (nearly) invisible and the hull keeps its solid
  // color (never lerps toward the pale ghost edge); the pale ghost line only belongs to parts that are really ghosts.
  const gShare = (vis.ghost / Math.max(vis.solid + vis.ghost, 1e-4)) * (1 - vis.solid) ** 3;
  const solidHullA = vis.solid ** 4;
  const ghostLine = 0.62; // thin parts: their hairline is drawn stronger than the generic faint ghost outline
  hull.color.copy(solidHull).lerp(palette.ghostEdge, gShare);
  const ghostHullA = bible.ghost.hull_opacity ?? 0.4;
  hull.opacity = Math.min(1, solidHullA + vis.ghost * (1 - vis.solid) * (opts.thin ? Math.max(ghostHullA, ghostLine) : ghostHullA));
  (hull.userData.uGhostShare as Uniform<number>).value = gShare;
  hull.transparent = fading;
  hull.depthWrite = !fading;
  return { body, hull, vis, dark, idMode };
};

export interface ToonMeshProps extends Omit<React.ComponentProps<"group">, "children"> {
  geometry: THREE.BufferGeometry;
  /** #RRGGBB, normally a bible `materials` value. */
  color: string;
  /** false = no outline; number = outline thickness in world units; default ~2% of size (min 0.014, max 0.04). */
  outline?: boolean | number;
  /** For extruded 2D shapes (gears, plates, slab): the extrusion axis; the outline is then offset only in the shape plane. */
  extrusionAxis?: Axis;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Rim light + light outline on dark materials (bible look.rim_light). Default true; the set (road slab) turns it off. */
  rimLight?: boolean;
  /** How much of the Highlight tints the mesh body (fresnel rim glow). 0 = outline/halo only (busy parts: cassette cogs). Default 1. */
  highlightTint?: number;
  /** Draw the Highlight outline + halo hull. Default true; false for parts that get their own clean glow (cogs). */
  highlightHull?: boolean;
  /** 0..1: polished metal look (banded sky reflection + one hard specular band on top of the toon bands). Default 0 (matte). */
  metal?: number;
  /** Multiplier of the fresnel rim light (tires use bible look.tire_rim_scale). */
  rimScale?: number;
  /** Fresnel value where the rim light starts (tires use bible look.tire_rim_start). */
  rimStart?: number;
  /** Thin part (spokes, cables): keeps a visible ghost hairline (bible ghost.thin_floor). */
  thin?: boolean;
  children?: React.ReactNode;
}

/**
 * Reusable wrapper: a toon-shaded mesh + its inverted-hull outline. Transform props (position, rotation,
 * scale) go on the wrapping group so the outline follows. Children are attached inside the group.
 * Reads the focus state (solid / ghost / highlight) of the FocusPart it sits in.
 */
export const ToonMesh: React.FC<ToonMeshProps> = ({
  geometry,
  color,
  outline = true,
  extrusionAxis,
  castShadow = true,
  receiveShadow = true,
  rimLight = true,
  highlightTint = 1,
  highlightHull = true,
  metal = 0,
  rimScale,
  rimStart,
  thin = false,
  children,
  ...groupProps
}) => {
  const { look, highlight } = useBible();
  const { body, hull: hullMat, vis, dark, idMode } = useToonMaterials(color, rimLight, highlightTint, metal, { rimScale, rimStart, thin });
  const wantOutline = outline !== false && look.outlines;
  const auto = useMemo(() => defaultOutlineThickness(geometry), [geometry]);
  // `base` = the part's size class (see hullWidth); the line itself is a screen-space width (bible look.outline_px), not a world thickness
  const base = typeof outline === "number" ? outline : auto;
  const w = hullWidth(look, base, { thin, dark });
  const hull = useHullGeometry(geometry, w.px, w.cap, extrusionAxis);

  // ink style, optional keyline: a thin light line just outside the ink on dark parts (look.ink_keyline = its opacity), for edge contrast on flat dark parts
  const keyOn = look.outline_style === "ink" && (look.ink_keyline ?? 0) > 0 && dark > 0.5 && wantOutline && !idMode;
  const keyGeo = useMemo(() => (keyOn ? makeHullGeometry(geometry, w.px * 1.4, w.cap * 1.4, extrusionAxis) : null), [keyOn, geometry, w.px, w.cap, extrusionAxis]);
  useEffect(() => () => keyGeo?.dispose(), [keyGeo]);
  const keyMat = useMemo(() => makeHullMaterial(look.rim_light), [look.rim_light]);
  useEffect(() => () => keyMat.dispose(), [keyMat]);
  keyMat.transparent = true;
  keyMat.depthWrite = false;
  keyMat.opacity = (look.ink_keyline ?? 0) * vis.solid;

  // Highlight hulls are only built once a part is actually highlighted: an orange ring (bible highlight.outline_px, a little thicker than the ink line) and a soft halo
  const hlActive = vis.highlight > 0.001 && !idMode && highlightHull;
  const hlPx = highlight.outline_px ?? look.outline_px * 1.7;
  const hlCap = Math.max(0.03, w.cap * 2);
  const hlGeo = useMemo(() => (hlActive ? makeHullGeometry(geometry, hlPx, hlCap, extrusionAxis) : null), [hlActive, geometry, hlPx, hlCap, extrusionAxis]);
  const haloGeo = useMemo(() => (hlActive ? makeHullGeometry(geometry, hlPx * 2, hlCap * 2, extrusionAxis) : null), [hlActive, geometry, hlPx, hlCap, extrusionAxis]);
  useEffect(() => () => hlGeo?.dispose(), [hlGeo]);
  useEffect(() => () => haloGeo?.dispose(), [haloGeo]);
  const hlMat = useMemo(() => {
    const m = makeHullMaterial(highlight.color);
    m.transparent = true;
    m.depthWrite = false;
    return m;
  }, [highlight.color]);
  const haloMat = useMemo(() => {
    const m = makeHullMaterial(highlight.color);
    m.transparent = true;
    m.depthWrite = false;
    return m;
  }, [highlight.color]);
  useEffect(() => () => hlMat.dispose(), [hlMat]);
  useEffect(() => () => haloMat.dispose(), [haloMat]);
  // gentle pulse: the ring stays readable all the time and only breathes a little
  hlMat.opacity = vis.highlight * (0.78 + 0.22 * vis.pulse);
  haloMat.opacity = vis.highlight * (0.13 + 0.1 * vis.pulse);
  if (vis.highlightColor) {
    hlMat.color.set(vis.highlightColor);
    haloMat.color.set(vis.highlightColor);
  } else {
    hlMat.color.set(highlight.color);
    haloMat.color.set(highlight.color);
  }

  return (
    <group {...groupProps}>
      <mesh geometry={geometry} material={body} castShadow={castShadow && vis.solid > 0.5} receiveShadow={receiveShadow} />
      {keyGeo ? <mesh geometry={keyGeo} material={keyMat} /> : null}
      {wantOutline && !idMode ? <mesh geometry={hull} material={hullMat} renderOrder={vis.solid < 0.999 ? -1 : 0} /> : null}
      {hlGeo && haloGeo ? (
        <>
          <mesh geometry={haloGeo} material={haloMat} renderOrder={2} />
          <mesh geometry={hlGeo} material={hlMat} renderOrder={3} />
        </>
      ) : null}
      {children}
    </group>
  );
};
