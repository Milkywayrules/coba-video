// Typed bible loader + React context so shared components read palette/typography from the series bible.
import React, { createContext, useContext } from "react";
import { parseBible, type Bible, type Palette } from "./bibleSchema";

export { parseBible };
export type { Bible, Palette };

/** Parse the contents of a series' `bible.generated.json` (throws a readable error if it is invalid). */
export const loadBible = (generatedJson: unknown, source = "bible.generated.json"): Bible =>
  parseBible(generatedJson, source);

/** A copy of the bible with the frame + fork painted in one of `materials.frame_paint_options` (review stills; the default stays the bible's). */
export const withFramePaint = (bible: Bible, key: string): Bible => {
  const opt = bible.materials.frame_paint_options?.[key];
  if (!opt) throw new Error(`Unknown frame paint "${key}" (bible materials.frame_paint_options: ${Object.keys(bible.materials.frame_paint_options ?? {}).join(", ")})`);
  return { ...bible, materials: { ...bible.materials, frame_paint: opt.paint, frame_decal: opt.decal } };
};

/** A copy of the bible with the flat or the gradient backdrop (review stills: compare the two). */
export const withBackdrop = (bible: Bible, style: "flat" | "gradient"): Bible => ({
  ...bible,
  look: { ...bible.look, backdrop: { glow_center: [0.5, 0.45], glow_radius: [0.95, 0.5], vignette: 0.6, grain: 0, contact_shadow: false, ...bible.look.backdrop, style } },
});

/** Review-only overrides of look / ghost / backdrop keys (Remotion input props), e.g. `{ look: { outline_style: "ink", outline_scale: 1.8 } }`. Never used by the real render. */
export interface BibleOverride {
  look?: Record<string, unknown> & { backdrop?: Record<string, unknown> };
  ghost?: Record<string, unknown>;
  materials?: Record<string, unknown>;
  palette?: Record<string, unknown>;
}

/** A copy of the bible with some look / ghost / materials keys replaced (for comparison panels). */
export const withOverride = (bible: Bible, o?: BibleOverride): Bible => {
  if (!o) return bible;
  const { backdrop, ...look } = o.look ?? {};
  return {
    ...bible,
    look: { ...bible.look, ...look, backdrop: backdrop ? ({ ...bible.look.backdrop, ...backdrop } as Bible["look"]["backdrop"]) : bible.look.backdrop } as Bible["look"],
    ghost: { ...bible.ghost, ...(o.ghost ?? {}) } as Bible["ghost"],
    materials: { ...bible.materials, ...(o.materials ?? {}) } as Bible["materials"],
    palette: { ...bible.palette, ...(o.palette ?? {}) } as Bible["palette"],
  };
};

/** True when the backdrop is a CSS gradient behind a transparent canvas (the canvas then must not paint its own background). */
export const hasGradientBackdrop = (bible: Bible): boolean => (bible.look.backdrop?.style ?? "flat") === "gradient";

const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/** CSS `background` of the composition root: the plain navy, or the glow behind the stage zone + vignette (layers are under the 3D canvas, so parts are never darkened). */
export const backdropCss = (bible: Bible): string => {
  const { palette } = bible;
  const b = bible.look.backdrop;
  if (!b || b.style === "flat") return palette.background;
  const glow = palette.background_glow ?? palette.background;
  const edge = palette.background_edge ?? palette.background;
  const [cx, cy] = b.glow_center;
  const [rx, ry] = b.glow_radius;
  return [
    `radial-gradient(ellipse 78% 62% at 50% 48%, ${rgba(edge, 0)} 38%, ${rgba(edge, b.vignette * 0.55)} 72%, ${rgba(edge, b.vignette)} 100%)`,
    `radial-gradient(ellipse ${rx * 100}% ${ry * 100}% at ${cx * 100}% ${cy * 100}%, ${glow} 0%, ${palette.background} 100%)`,
  ].join(", ");
};

const BibleContext = createContext<Bible | null>(null);

/**
 * Provide the bible to everything below. NOTE: React contexts do not cross into the R3F canvas;
 * `Scene3D` re-provides it inside the canvas for you.
 */
export const BibleProvider: React.FC<{ bible: Bible; children?: React.ReactNode }> = ({ bible, children }) => (
  <BibleContext.Provider value={bible}>{children}</BibleContext.Provider>
);

export const useBible = (): Bible => {
  const bible = useContext(BibleContext);
  if (!bible) throw new Error("useBible(): wrap the composition in <BibleProvider bible={...}>");
  return bible;
};

export const usePalette = (): Palette => useBible().palette;
