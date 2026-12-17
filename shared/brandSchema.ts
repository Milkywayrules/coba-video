// Schema of the repo-level brand.yaml (watermarks + brand closer). Plain zod (no React), so scripts/bible.ts can validate it.
import { z } from "zod";

const hex = z.string();
const place = z.object({ align: z.enum(["left", "right"]), x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

export const BrandSchema = z
  .object({
    handle: z.string(),
    font: z.object({ family: z.string(), weight_handle: z.number(), weight_tagline: z.number() }),
    watermark: z.object({
      size_px: z.number().positive(),
      color: hex,
      opacity: z.number().min(0).max(1),
      shadow: z.string(),
      top: place,
      bottom: place,
      fade_out_s: z.number().positive(),
    }),
    end_hold_s: z.number().min(0),
    closer: z.object({
      tagline_default: z.string(),
      tagline_case: z.enum(["sentence", "upper"]).default("sentence"),
      taglines: z.record(z.string(), z.string()),
      slot_y: z.number().min(0).max(1),
      line_gap_px: z.number(),
      enter: z.object({ rise_frac: z.number(), scale_from: z.number().positive(), dur_s: z.number().positive(), stagger_s: z.number().min(0) }),
      tagline: z.object({ family: z.string(), size_px: z.number().positive(), weight: z.number(), color: hex, tracking_em: z.number(), shadow: z.string(), opacity: z.number().min(0).max(1), line_height: z.number().positive(), max_width: z.number().min(0).max(1) }),
      cta: z.object({ family: z.string(), size_px: z.number().positive(), weight: z.number(), color: hex, tracking_em: z.number(), shadow: z.string(), opacity: z.number().min(0).max(1), line_height: z.number().positive(), max_width: z.number().min(0).max(1) }),
      handle: z.object({ family: z.string(), size_px: z.number().positive(), weight: z.number(), color: hex, tracking_em: z.number(), shadow: z.string(), opacity: z.number().min(0).max(1), line_height: z.number().positive(), max_width: z.number().min(0).max(1) }),
      sfx: z.object({ file: z.string(), volume: z.number().min(0).max(1) }),
      scrim: z.object({ from_y: z.number().min(0).max(1), full_y: z.number().min(0).max(1), max_opacity: z.number().min(0).max(1) }),
    }),
  })
  .loose();

export type Brand = z.infer<typeof BrandSchema>;
