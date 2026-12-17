// Pure (no React) schema of a series bible (series/<slug>/bible/series.yaml).
// Shared by the `npm run bible` generator (validation) and the runtime loader.
// Only fields the renderer needs are validated strictly; everything else passes through.
import { z } from "zod";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "expected a #RRGGBB color");
const localized = z.object({ en: z.string(), id: z.string() }).loose();
const range = z.tuple([z.number(), z.number()]);

/** UI / set colors only. Parts of the subject are never painted with these: they use `materials`. */
export const PaletteSchema = z
  .object({
    background: hex,
    /** Backdrop gradient: lighter navy behind the stage zone / deeper navy in the corners (see `look.backdrop`). */
    background_glow: hex.optional(),
    background_edge: hex.optional(),
    grid: hex,
    stage: hex,
    stage_line: hex,
    accent: hex,
    pair_a: hex,
    pair_b: hex,
    gold: hex,
    card_bg: hex,
    card_text: hex,
    card_alert_bg: hex,
    card_alert_text: hex,
  })
  .loose();

/** Real-world colors of the subject's parts (toon-shaded, but true to life). Keys are the names the bible uses. */
export const MaterialsSchema = z
  .object({
    frame_paint: hex,
    frame_decal: hex,
    /** Named paint jobs for the frame + fork (and the pinstripe that reads on each); `frame_paint` is the default. */
    frame_paint_options: z.record(z.string(), z.object({ paint: hex, decal: hex })).optional(),
    polished_silver: hex,
    alloy_silver: hex,
    steel_mid: hex,
    steel_dark: hex,
    spacer_dark: hex,
    anodized_black: hex,
    jockey_black: hex,
    rubber_black: hex,
    saddle_black: hex,
    bar_tape: hex,
    rim: hex,
    brake_track: hex,
  })
  .loose();

/** The backdrop behind the subject: a radial glow behind the stage zone plus a soft vignette, or the plain background color. */
export const BackdropSchema = z
  .object({
    style: z.enum(["flat", "gradient"]).default("gradient"),
    /** Centre of the glow, fractions of the frame (x, y). */
    glow_center: range.default([0.5, 0.45]),
    /** Fractions of the frame width / height at which the glow has faded to `palette.background`. */
    glow_radius: range.default([0.95, 0.5]),
    /** Opacity of `palette.background_edge` in the corners. */
    vignette: z.number().min(0).max(1).default(0.6),
  })
  .loose();

/** The series' signature "Ghost": the full subject drawn as an x-ray while only the Focus parts are solid. */
export const GhostSchema = z
  .object({
    subject: z.string().optional(),
    style: z.string(),
    color: hex,
    /** Body opacity of a ghosted part. */
    opacity: z.number().min(0).max(1),
    /** Opacity reached at the silhouette edges (fresnel). */
    edge_opacity: z.number().min(0).max(1).default(0.55),
    /** Duration of a state change solid <-> ghost <-> hidden (Ghost fade), seconds. */
    fade_s: z.number().positive(),
    focus_rule: z.string().optional(),
    supports: z.string().optional(),
  })
  .loose();

export const HighlightSchema = z.object({ color: hex, style: z.string().optional() }).loose();

/** Fractions of frame height (and of width for the side margin). See docs/GLOSSARY.md. */
export const SafeZonesSchema = z
  .object({
    top_zone: range,
    stage_zone: range,
    caption_zone: range,
    platform_ui: range,
    side_margin: z.number().min(0).max(0.3),
  })
  .loose();

export const BibleSchema = z
  .object({
    slug: z.string(),
    title: localized,
    tagline: localized.optional(),
    languages: z.array(z.string()),
    format: z
      .object({
        aspect: z.string(),
        resolution: z.tuple([z.number(), z.number()]),
        fps: z.number(),
        target_length_s: z.tuple([z.number(), z.number()]).optional(),
        structure: z.string().optional(),
      })
      .loose(),
    voice: z.record(z.string(), z.unknown()).optional(),
    palette: PaletteSchema,
    materials: MaterialsSchema,
    look: z
      .object({
        shading: z.string(),
        /** Fresnel edge light on dark materials so every part edge stays readable against the background. */
        rim_light: hex,
        /** Minimum contrast ratio (WCAG non-text) between a dark part's edge and the background. */
        min_edge_contrast: z.number().min(1),
        outlines: z.boolean(),
        outline_color: hex,
        /** What is behind the subject. Absent = flat `palette.background`. */
        backdrop: BackdropSchema.optional(),
      })
      .loose(),
    ghost: GhostSchema,
    highlight: HighlightSchema,
    typography: z.object({ cards: z.string(), captions: z.string(), callouts: z.string() }).loose(),
    cards: z
      .object({
        callout: z
          .object({
            style: z.string(),
            max_words: z.number(),
            /** Callout label size in px at 1080 wide. */
            font_px: z.number(),
            /** Leader line width in px. */
            line_px: z.number(),
          })
          .loose(),
      })
      .loose(),
    captions: z
      .object({
        words_per_chunk: z.tuple([z.number(), z.number()]),
        position_y: z.number(),
        size_px: z.number(),
        fill: hex,
        stroke: hex,
        stroke_px: z.number(),
        highlight_current_word: hex,
      })
      .loose(),
    safe_zones: SafeZonesSchema,
    signature: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

export type Palette = z.infer<typeof PaletteSchema>;
export type Materials = z.infer<typeof MaterialsSchema>;
export type Backdrop = z.infer<typeof BackdropSchema>;
export type GhostStyle = z.infer<typeof GhostSchema>;
export type HighlightStyle = z.infer<typeof HighlightSchema>;
export type SafeZones = z.infer<typeof SafeZonesSchema>;
export type Bible = z.infer<typeof BibleSchema>;

/** Validate a raw (YAML->JSON) bible, throwing a readable error listing every bad field. */
export function parseBible(raw: unknown, source = "bible"): Bible {
  const result = BibleSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid ${source}:\n${lines.join("\n")}`);
  }
  return result.data;
}
