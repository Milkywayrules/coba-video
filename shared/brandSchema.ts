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
      taglines: z.record(z.string(), z.string()),
      y: z.number().min(0).max(1),
      pill: z.object({ background: hex, opacity: z.number().min(0).max(1), border: z.string(), border_px: z.number(), radius_px: z.number(), pad_x_px: z.number(), pad_y_px: z.number() }),
      handle_px: z.number().positive(),
      handle_color: hex,
      tagline_px: z.number().positive(),
      tagline_color: hex,
      tagline_tracking_em: z.number(),
      scrim: z.object({ from_y: z.number().min(0).max(1), max_opacity: z.number().min(0).max(1) }),
      in_s: z.number().positive(),
      slide_px: z.number(),
    }),
  })
  .loose();

export type Brand = z.infer<typeof BrandSchema>;
