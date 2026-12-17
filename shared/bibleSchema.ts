// Pure (no React) schema of a series bible (series/<slug>/bible/series.yaml).
// Shared by the `npm run bible` generator (validation) and the runtime loader.
// Only fields the renderer needs are validated strictly; everything else passes through.
import { z } from "zod";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "expected a #RRGGBB color");
const localized = z.object({ en: z.string(), id: z.string() }).loose();

export const PaletteSchema = z
  .object({
    background: hex,
    grid: hex,
    stage: hex,
    stage_line: hex,
    steel: hex,
    steel_dark: hex,
    rubber: hex,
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
    look: z
      .object({
        shading: z.string(),
        outlines: z.boolean(),
        outline_color: hex,
      })
      .loose(),
    typography: z.object({ cards: z.string(), captions: z.string(), callouts: z.string() }).loose(),
    cards: z.record(z.string(), z.record(z.string(), z.unknown())),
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
    signature: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

export type Palette = z.infer<typeof PaletteSchema>;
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
