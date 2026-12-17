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
    alloy_silver: hex,
    steel_dark: hex,
    anodized_black: hex,
    rubber_black: hex,
    saddle_black: hex,
    bar_tape: hex,
    rim: hex,
    brake_track: hex,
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

/** Fractions of frame height (and of width for the side margin). See shared/GLOSSARY.md. */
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
