// Focus system: every part of the subject (the road bike) is in one of three states, animated over time:
//   solid  = real materials (a "Focus part")
//   ghost  = x-ray: fresnel-edge translucent body in ghost.color (see shared/GLOSSARY.md: Ghost)
//   hidden = not drawn
// plus an optional Highlight (pulsing orange glow + thicker outline) on the part being talked about right now.
//
// Everything is a pure function of the frame (Remotion renders frames independently), so states are described as a
// timeline of keyframes, never as mutable state:
//
//   <FocusProvider
//     timeline={[
//       { frame: 0,  states: { "*": "solid" } },
//       { frame: 30, states: { drivetrain: "solid", "*": "ghost" } },   // fades over ghost.fade_s
//       { frame: 120, states: { drivetrain: "solid", "*": "hidden" } },
//     ]}
//     highlight={[{ ids: "chainring_big", from: 75, to: 165 }]}>
//     ...parts wrapped in <FocusPart id="chainring_big" tags={["crankset", "drivetrain"]}>...
//
// State keys resolve most-specific-first: the part id, then each of its tags (nearest group first), then "*".
import React, { createContext, useContext, useMemo } from "react";
import * as THREE from "three";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBible } from "./bible";

export type FocusState = "solid" | "ghost" | "hidden";
/** Keys: a part id ("chainring_big"), a group/tag ("drivetrain") or "*" (everything not named). */
export type FocusStates = Record<string, FocusState>;

export interface FocusKeyframe {
  /** Frame at which the transition to `states` starts. */
  frame: number;
  states: FocusStates;
  /** Transition length in seconds. Default: bible `ghost.fade_s`. */
  fadeS?: number;
}

export interface HighlightSpan {
  /** Part ids and/or tags to highlight. */
  ids: string | string[];
  from: number;
  /** Frame the highlight starts to fade out (default: stays). */
  to?: number;
}

/** What a mesh needs to know to draw itself. All amounts are 0..1. */
export interface PartVisual {
  solid: number;
  ghost: number;
  highlight: number;
  /** 0..1 pulse phase of the highlight. */
  pulse: number;
  /** Body opacity of the ghost look (bible ghost.opacity unless overridden). */
  ghostOpacity: number;
  /** Set only in the part-id debug pass: the flat color this part is drawn in. */
  idColor?: THREE.Color;
}

export const SOLID_VISUAL: PartVisual = { solid: 1, ghost: 0, highlight: 0, pulse: 0, ghostOpacity: 0.18 };

const STATE_AMOUNTS: Record<FocusState, [number, number]> = { solid: [1, 0], ghost: [0, 1], hidden: [0, 0] };

/** Most-specific-first lookup: id, then tags in order, then "*". */
export const resolveFocusState = (
  states: FocusStates,
  id: string,
  tags: readonly string[] = [],
  fallback: FocusState = "solid",
): FocusState => {
  const direct = states[id];
  if (direct) return direct;
  for (const t of tags) {
    const s = states[t];
    if (s) return s;
  }
  return states["*"] ?? fallback;
};

const ease = Easing.inOut(Easing.cubic);

/**
 * [solid, ghost] amounts of one part at `frame`. Each keyframe starts a transition from wherever the part is at that
 * moment (an interrupted fade continues smoothly) to the state the keyframe assigns it.
 */
export const focusAmountsAt = (
  timeline: FocusKeyframe[],
  frame: number,
  fps: number,
  defaultFadeS: number,
  id: string,
  tags: readonly string[] = [],
): [number, number] => {
  const kfs = [...timeline].sort((a, b) => a.frame - b.frame);
  if (kfs.length === 0) return [1, 0];
  let v = STATE_AMOUNTS[resolveFocusState(kfs[0].states, id, tags)];
  for (let i = 1; i < kfs.length; i++) {
    const k = kfs[i];
    if (k.frame > frame) break;
    const end = i + 1 < kfs.length ? Math.min(frame, kfs[i + 1].frame) : frame;
    const dur = Math.max(1, (k.fadeS ?? defaultFadeS) * fps);
    const p = ease(Math.min(1, Math.max(0, (end - k.frame) / dur)));
    const to = STATE_AMOUNTS[resolveFocusState(k.states, id, tags)];
    v = [v[0] + (to[0] - v[0]) * p, v[1] + (to[1] - v[1]) * p];
  }
  return v;
};

const matches = (ids: string | string[], id: string, tags: readonly string[]): boolean => {
  const list = Array.isArray(ids) ? ids : [ids];
  return list.some((x) => x === id || tags.includes(x));
};

/** Highlight amount of one part at `frame` (0..1, ramps in/out over `rampFrames`). */
export const highlightAmountAt = (
  spans: HighlightSpan[],
  frame: number,
  id: string,
  tags: readonly string[] = [],
  rampFrames = 6,
): number => {
  let best = 0;
  for (const s of spans) {
    if (!matches(s.ids, id, tags)) continue;
    const a = interpolate(frame, [s.from, s.from + rampFrames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const b = s.to === undefined ? 1 : interpolate(frame, [s.to, s.to + rampFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    best = Math.max(best, Math.min(a, b));
  }
  return best;
};

/** Deterministic flat color per part id (24-bit FNV-1a hash used as sRGB bytes), for the debug id pass (see scripts/part-ids.ts). */
export const idColorFor = (id: string): THREE.Color => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return new THREE.Color().setRGB(((h >>> 16) & 255) / 255, ((h >>> 8) & 255) / 255, (h & 255) / 255, THREE.SRGBColorSpace);
};

interface FocusController {
  visualFor: (id: string, tags: readonly string[]) => PartVisual;
}

const FocusContext = createContext<FocusController | null>(null);
const VisualContext = createContext<PartVisual | null>(null);

/** The visual state of the nearest FocusPart / Ghost / Highlight above (solid, no highlight if there is none). */
export const usePartVisual = (): PartVisual => useContext(VisualContext) ?? SOLID_VISUAL;

export interface FocusProviderProps {
  /** Static states (no animation). Ignored when `timeline` is given. */
  states?: FocusStates;
  /** Animated states: keyframes by frame. */
  timeline?: FocusKeyframe[];
  /** Static list of ids/tags that are highlighted for the whole clip, or spans over time. */
  highlight?: string[] | HighlightSpan[];
  /** Override of the ghost body opacity (default: bible ghost.opacity). */
  ghostOpacity?: number;
  /** Debug: draw every part in a flat unique color (for measuring silhouettes). */
  idPass?: boolean;
  children?: React.ReactNode;
}

/** Drives every FocusPart below it from the current frame. Place it inside the 3D canvas (e.g. inside <Scene3D>). */
export const FocusProvider: React.FC<FocusProviderProps> = ({ states, timeline, highlight, ghostOpacity, idPass, children }) => {
  const { ghost } = useBible();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const keyframes = useMemo<FocusKeyframe[]>(() => timeline ?? [{ frame: 0, states: states ?? { "*": "solid" } }], [timeline, states]);
  const spans = useMemo<HighlightSpan[]>(() => {
    if (!highlight || highlight.length === 0) return [];
    if (typeof highlight[0] === "string") return [{ ids: highlight as string[], from: -1000 }];
    return highlight as HighlightSpan[];
  }, [highlight]);

  const controller = useMemo<FocusController>(
    () => ({
      visualFor: (id, tags) => {
        const [solid, gh] = focusAmountsAt(keyframes, frame, fps, ghost.fade_s, id, tags);
        const hl = highlightAmountAt(spans, frame, id, tags);
        const pulse = 0.5 + 0.5 * Math.sin((frame / fps) * Math.PI * 2 * 1.5);
        return {
          solid,
          ghost: gh,
          highlight: hl,
          pulse,
          ghostOpacity: ghostOpacity ?? ghost.opacity,
          idColor: idPass ? idColorFor(id) : undefined,
        };
      },
    }),
    [keyframes, spans, frame, fps, ghost.fade_s, ghost.opacity, ghostOpacity, idPass],
  );
  return <FocusContext.Provider value={controller}>{children}</FocusContext.Provider>;
};

export interface FocusPartProps {
  /** Stable part id, e.g. "chainring_big". */
  id: string;
  /** Groups this part belongs to, nearest first, e.g. ["crankset", "drivetrain"]. */
  tags?: readonly string[];
  /** Position etc. of the wrapping group. */
  position?: [number, number, number];
  rotation?: [number, number, number];
  children?: React.ReactNode;
}

/** One part (any number of meshes). Its state, fades and highlight come from the nearest FocusProvider. */
export const FocusPart: React.FC<FocusPartProps> = ({ id, tags = [], position, rotation, children }) => {
  const controller = useContext(FocusContext);
  const parent = useContext(VisualContext);
  const vis = controller ? controller.visualFor(id, tags) : (parent ?? SOLID_VISUAL);
  return (
    <VisualContext.Provider value={vis}>
      <group name={id} position={position} rotation={rotation} visible={vis.solid > 0.002 || vis.ghost > 0.002}>
        {children}
      </group>
    </VisualContext.Provider>
  );
};

export interface GhostProps {
  /** 0 = solid, 1 = full ghost (default 1). */
  amount?: number;
  /** Body opacity override (default bible ghost.opacity). */
  opacity?: number;
  children?: React.ReactNode;
}

/** Draws everything inside in the Ghost x-ray style (fresnel-edge translucent, no shadows). */
export const Ghost: React.FC<GhostProps> = ({ amount = 1, opacity, children }) => {
  const { ghost } = useBible();
  const parent = usePartVisual();
  const value = useMemo<PartVisual>(
    () => ({ ...parent, solid: 1 - amount, ghost: amount, ghostOpacity: opacity ?? ghost.opacity }),
    [parent, amount, opacity, ghost.opacity],
  );
  return <VisualContext.Provider value={value}>{children}</VisualContext.Provider>;
};

export interface HighlightProps {
  /** 0..1 (default 1). The pulse animates by itself. */
  amount?: number;
  children?: React.ReactNode;
}

/** Pulsing orange rim glow + thicker outline on everything inside (bible `highlight`). */
export const Highlight: React.FC<HighlightProps> = ({ amount = 1, children }) => {
  const parent = usePartVisual();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const value = useMemo<PartVisual>(
    () => ({ ...parent, highlight: amount, pulse: 0.5 + 0.5 * Math.sin((frame / fps) * Math.PI * 2 * 1.5) }),
    [parent, amount, frame, fps],
  );
  return <VisualContext.Provider value={value}>{children}</VisualContext.Provider>;
};
