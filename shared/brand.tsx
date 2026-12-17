// Brand layer, the same in every episode of every series (config: brand.yaml at the repo root -> shared/brand.generated.json via `npm run bible`):
//   <Watermarks>   two quiet copies of the creator handle (top right, bottom left), present from frame 0, fading out when the closer arrives
//   <BrandCloser>  a pill in the caption zone (handle + tagline) over a soft bottom scrim, sliding up and fading in; the scene stays visible behind it
// Everything is a pure function of the frame.
import React from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import brandJson from "./brand.generated.json";
import { BrandSchema, type Brand } from "./brandSchema";
import { fontFamily, useFontsReady } from "./fonts";

export const brand: Brand = BrandSchema.parse(brandJson);

/** Seconds the episode is extended for the closer (brand.yaml `end_hold_s`). */
export const BRAND_END_HOLD_S = brand.end_hold_s;

/** The tagline text of a variant key ("a" / "b"...); unknown keys fall back to the default variant. */
export const brandTagline = (variant?: string): string => brand.closer.taglines[variant ?? brand.closer.tagline_default] ?? brand.closer.taglines[brand.closer.tagline_default];

const hexAlpha = (hex: string, a: number): string => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

const px = (v: number, width: number): number => (v * width) / 1080;

export const Watermarks: React.FC<{ /** Frame the closer starts to fade in; the watermarks fade out over watermark.fade_out_s from there. Absent = never. */ closerStartFrame?: number }> = ({ closerStartFrame }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  if (!fontsReady) return null;
  const w = brand.watermark;
  const opacity = w.opacity * (closerStartFrame === undefined ? 1 : 1 - interpolate(frame, [closerStartFrame, closerStartFrame + w.fade_out_s * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  if (opacity <= 0) return null;
  const common: React.CSSProperties = {
    position: "absolute",
    fontFamily: fontFamily(brand.font.family),
    fontWeight: brand.font.weight_handle,
    fontSize: px(w.size_px, width),
    lineHeight: 1,
    color: w.color,
    opacity,
    textShadow: w.shadow,
    letterSpacing: "0.02em",
    whiteSpace: "nowrap",
    pointerEvents: "none",
    transform: "translateY(-50%)",
  };
  const place = (p: typeof w.top): React.CSSProperties => ({ top: p.y * height, ...(p.align === "right" ? { right: (1 - p.x) * width } : { left: p.x * width }) });
  return (
    <>
      <div style={{ ...common, ...place(w.top) }}>{brand.handle}</div>
      <div style={{ ...common, ...place(w.bottom) }}>{brand.handle}</div>
    </>
  );
};

export const BrandCloser: React.FC<{ startFrame: number; tagline: string }> = ({ startFrame, tagline }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const c = brand.closer;
  if (!fontsReady || frame < startFrame) return null;
  const t = interpolate(frame, [startFrame, startFrame + c.in_s * fps], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const family = fontFamily(brand.font.family);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: c.scrim.from_y * height,
          bottom: 0,
          opacity: t,
          pointerEvents: "none",
          background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,${c.scrim.max_opacity}) 100%)`,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: c.y * height, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
        <div
          style={{
            transform: `translateY(calc(-50% + ${(1 - t) * px(c.slide_px, width)}px))`,
            opacity: t,
            // the pill background carries its own opacity: the border and the text stay crisp
            background: hexAlpha(c.pill.background, c.pill.opacity),
            border: `${px(c.pill.border_px, width)}px solid ${c.pill.border}`,
            borderRadius: px(c.pill.radius_px, width),
            padding: `${px(c.pill.pad_y_px, width)}px ${px(c.pill.pad_x_px, width)}px`,
            boxShadow: "0 10px 28px rgba(0,0,0,0.35)",
            textAlign: "center",
            fontFamily: family,
          }}
        >
          <div style={{ fontWeight: brand.font.weight_handle, fontSize: px(c.handle_px, width), lineHeight: 1.1, color: c.handle_color, letterSpacing: "0.01em" }}>{brand.handle}</div>
          <div style={{ marginTop: px(8, width), fontWeight: brand.font.weight_tagline, fontSize: px(c.tagline_px, width), lineHeight: 1.2, color: c.tagline_color, textTransform: "uppercase", letterSpacing: `${c.tagline_tracking_em}em`, whiteSpace: "nowrap" }}>{tagline}</div>
        </div>
      </div>
    </>
  );
};
