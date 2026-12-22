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
    /** Amplitude (0..1) of a fine static grain over the gradient: dithers away banding after platform compression. 0 = off. */
    grain: z.number().min(0).max(0.2).default(0),
    /** Soft contact shadow under the tires where the bike stands on the road. */
    contact_shadow: z.boolean().default(false),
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
    /** Distance-based body opacity: `opacity_far` at camera distance >= distance_far, `opacity_near` at <= distance_near, smooth in between. Absent = flat `opacity`. */
    opacity_far: z.number().min(0).max(1).optional(),
    opacity_near: z.number().min(0).max(1).optional(),
    distance_near: z.number().positive().default(14),
    distance_far: z.number().positive().default(70),
    /** Near-camera fade [start, end] in world units (1 = 100 mm): ghost body and edges are invisible at a view-space distance <= start and fully visible at >= end (per pixel). Keeps ghost parts close to the lens from filling the frame with white. Absent = no fade. */
    near_fade: z.tuple([z.number().min(0), z.number().positive()]).optional(),
    /** Thin parts (spokes, cables): their ghost body opacity never drops below this, so they stay a visible hairline. */
    thin_floor: z.number().min(0).max(1).optional(),
    /** Opacity reached at the silhouette edges (fresnel). */
    edge_opacity: z.number().min(0).max(1).default(0.55),
    /** Opacity of the pale outline of a Ghost part (the inverted hull), default 0.4. Lower = fill-and-edge-led Ghost: many stacked Ghost parts (a cog cluster) then do not add up to a white blob. */
    hull_opacity: z.number().min(0).max(1).optional(),
    /** Duration of a state change solid <-> ghost <-> hidden (Ghost fade), seconds. */
    fade_s: z.number().positive(),
    focus_rule: z.string().optional(),
    supports: z.string().optional(),
  })
  .loose();

export const HighlightSchema = z.object({ color: hex, style: z.string().optional(), /** Width of the orange Highlight outline in px at 1080 px frame width (a little thicker than look.outline_px). */ outline_px: z.number().positive().optional() }).loose();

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

/** Camera comfort limits: peak speeds (the eased move's fastest instant), minimum move length, hold after a move. */
const CameraLimitsSchema = z
  .object({
    style: z.string().optional(),
    ease: z.string().optional(),
    max_deg_per_s: z.number().positive(),
    max_zoom_per_s: z.number().positive(),
    max_pan_per_s: z.number().positive(),
    min_move_s: z.number().positive(),
    hold_s: z.number().min(0),
    drift_ramp_s: z.number().positive().default(0.8),
    /** Peak orbit speed of a shot flagged `swing` (a deliberate swing of a split-screen panel). Absent = max_deg_per_s. */
    swing_max_deg_per_s: z.number().positive().optional(),
  })
  .loose();
export type CameraLimits = z.infer<typeof CameraLimitsSchema>;

/** How long a card / callout must stay on screen: max(min_s, per_word_s * words + plus_s). */
const MinReadSchema = z.object({ min_s: z.number().positive(), per_word_s: z.number().min(0), plus_s: z.number().min(0) }).loose();
export type MinRead = z.infer<typeof MinReadSchema>;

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
        /** soft limit in seconds; past it, split the extra into another episode */
        target_length_s: z.number().positive().optional(),
        /** hard cap in seconds (scripts/qa-video.sh) */
        max_length_s: z.number().positive().optional(),
        structure: z.string().optional(),
      })
      .loose(),
    voice: z.record(z.string(), z.unknown()).optional(),
    /** Breathing room added after TTS by pipeline/pace.py (silence between sentences and beats). Read by the pacing step, not by Remotion. */
    pacing: z.record(z.string(), z.unknown()).optional(),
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
        /** light = dark parts get a light rim-colored line (original look); ink = every solid part gets the `outline_color` line, dark parts keep the fresnel rim light. */
        outline_style: z.enum(["light", "ink"]).default("light"),
        /** Silhouette line width of every solid part, in px at 1080 px frame width. Constant in screen space (the hull is extruded in the vertex shader by normal * width * view depth), so a tube, a handlebar and a bolt get the same line at any camera distance. */
        outline_px: z.number().positive().default(3.8),
        /** Small parts (bolts, chain links, cables) get this factor of `outline_px` (0.77..1: big parts end up at most ~1.3x the small ones; the factor fades to 1 as the part's size class grows from 0.014 to 0.034). */
        inner_line_scale: z.number().min(0.77).max(1).default(0.8),
        /** Fresnel rim light strength on tires relative to other dark parts (1 = same). */
        tire_rim_scale: z.number().min(0).max(1).default(1),
        /** Fresnel value where the tire rim light starts (0.42 = like other parts; higher = a thinner line at the very edge). */
        tire_rim_start: z.number().min(0).max(0.95).default(0.42),
        /** Ink style only: opacity (0..1) of a thin light keyline just outside the ink on dark parts. 0 = none (pure black lines). Buys edge contrast on flat dark parts (chainrings, cranks) at the cost of the "light border" look. */
        ink_keyline: z.number().min(0).max(1).default(0),
        /** What is behind the subject. Absent = flat `palette.background`. */
        backdrop: BackdropSchema.optional(),
        /** Camera comfort limits (the episode choreography stretches any move that would exceed them). Absent = no limits. */
        camera: CameraLimitsSchema.optional(),
      })
      .loose(),
    ghost: GhostSchema,
    highlight: HighlightSchema,
    typography: z.object({ cards: z.string(), captions: z.string(), callouts: z.string() }).loose(),
    cards: z
      .object({
        /** Read-time rule for spec tags and callouts. */
        min_read: MinReadSchema.optional(),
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
        /** Lines per chunk (1 or 2) and where position_y points: the block's centre or its first line's top. Absent = 1 / center (Ep01-Ep02 look). */
        lines: z.union([z.literal(1), z.literal(2)]).optional(),
        anchor: z.enum(["center", "top"]).optional(),
        /** Max characters in one chunk (all lines together). Absent = 20. */
        max_chars: z.number().optional(),
      })
      .loose(),
    overlays: z
      .object({
        progress_bar: z.object({ y: z.number() }).loose().optional(),
        /** A split screen (two cameras, one above the other): `y` = the divider, fraction of the height. */
        split_screen: z.object({ y: z.number(), divider_px: z.number().optional() }).loose().optional(),
      })
      .loose()
      .optional(),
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
