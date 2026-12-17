// Brand layer, the same in every episode of every series (config: brand.yaml at the repo root -> shared/brand.generated.json via `npm run bible`):
//   <Watermarks>   two quiet copies of the creator handle (top right, bottom left), present from frame 0, fading out when the closer arrives
//   <BrandCloser>  three centred text lines, no boxes, staggered 'stack push' over a soft scrim: tagline -> CTA (episode.yaml `closer_cta`, pushes the tagline up) -> handle; one soft tock per landing; the scene stays visible above
// Everything is a pure function of the frame.
import React from "react";
import { Audio, Easing, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import brandJson from "./brand.generated.json";
import { BrandSchema, type Brand } from "./brandSchema";
import { measureText } from "@remotion/layout-utils";
import { fontFamily, useFontsReady } from "./fonts";

export const brand: Brand = BrandSchema.parse(brandJson);

/** Seconds the episode is extended for the closer (brand.yaml `end_hold_s`). */
export const BRAND_END_HOLD_S = brand.end_hold_s;

/** The tagline text of a variant key ("a" / "b"...); unknown keys fall back to the default variant. */
export const brandTagline = (variant?: string): string => {
  const t = brand.closer.taglines[variant ?? brand.closer.tagline_default] ?? brand.closer.taglines[brand.closer.tagline_default];
  return brand.closer.tagline_case === "upper" ? t.toUpperCase() : t;
};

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

type StackKey = "tagline" | "cta" | "handle";

/** The elements of the closer in order of appearance; `push` elements enter the slot (the earlier one is pushed up), `land` elements land in their final spot. */
const stackOf = (hasCta: boolean): { key: StackKey; kind: "push" | "land" }[] => [
  { key: "tagline", kind: "push" },
  ...(hasCta ? [{ key: "cta" as const, kind: "push" as const }] : []),
  { key: "handle", kind: "land" },
];

/** Frames at which each element lands = where its soft "tock" sound plays. */
export const closerLandFrames = (startFrame: number, fps: number, hasCta = true): number[] =>
  stackOf(hasCta).map((_, i) => Math.round(startFrame + (i * brand.closer.enter.stagger_s + brand.closer.enter.dur_s) * fps));

/** One soft landing sound per element (never on the push-up move). Rendered by <BrandCloser>. */
const CloserSfx: React.FC<{ startFrame: number; hasCta: boolean }> = ({ startFrame, hasCta }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {closerLandFrames(startFrame, fps, hasCta).map((f, i) => (
        <Sequence key={i} from={f} durationInFrames={Math.round(0.6 * fps)} layout="none">
          <Audio src={staticFile(brand.closer.sfx.file)} volume={brand.closer.sfx.volume} />
        </Sequence>
      ))}
    </>
  );
};

export const BrandCloser: React.FC<{ startFrame: number; tagline: string; /** CTA text (episode.yaml `closer_cta`); absent = tagline + handle only. */ cta?: string }> = ({ startFrame, tagline, cta }) => (
  <>
    <CloserSfx startFrame={startFrame} hasCta={!!cta} />
    <CloserText startFrame={startFrame} tagline={tagline} cta={cta} />
  </>
);

const CloserText: React.FC<{ startFrame: number; tagline: string; cta?: string }> = ({ startFrame, tagline, cta }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const c = brand.closer;
  if (!fontsReady || frame < startFrame) return null;
  const stack = stackOf(!!cta);
  const e = c.enter;
  // entry progress of element i (0..1, ease-out, no bounce)
  const prog = (i: number) => interpolate(frame, [startFrame + i * e.stagger_s * fps, startFrame + (i * e.stagger_s + e.dur_s) * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const spec = { tagline: { ...c.tagline, text: tagline }, cta: { ...c.cta, text: cta ?? "" }, handle: { ...c.handle, text: brand.handle } };
  // block height = lines x size x line height; the number of lines is measured (balanced wrap inside max_width)
  const hOf = (k: StackKey) => {
    const sp = spec[k];
    const text = k === "cta" ? sp.text.toUpperCase() : sp.text;
    const w = measureText({ text, fontFamily: sp.family, fontWeight: String(sp.weight), fontSize: px(sp.size_px, width), letterSpacing: `${sp.tracking_em}em` }).width;
    const lines = Math.max(1, Math.ceil(w / (px(1080, width) * sp.max_width) - 0.02));
    return lines * px(sp.size_px * sp.line_height, width);
  };
  const gap = px(c.line_gap_px, width);
  const dist = (a: StackKey, b: StackKey) => (hOf(a) + hOf(b)) / 2 + gap; // centre to centre
  const pushes = stack.filter((s) => s.kind === "push");
  const slotY = c.slot_y * height;
  const rise = e.rise_frac * height;
  const last = pushes[pushes.length - 1].key;
  const scrimT = interpolate(frame, [startFrame, startFrame + 0.45 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: c.scrim.from_y * height,
          bottom: 0,
          opacity: scrimT,
          pointerEvents: "none",
          background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,${c.scrim.max_opacity}) ${((c.scrim.full_y - c.scrim.from_y) / (1 - c.scrim.from_y)) * 100}%, rgba(0,0,0,${c.scrim.max_opacity}) 100%)`,
        }}
      />
      {stack.map((s, i) => {
        const p = prog(i);
        // resting y: push elements sit in the slot and are pushed up by every later push element's entry (same ease, same time); land elements sit just below the last push element
        let y: number;
        if (s.kind === "push") {
          const pi = pushes.findIndex((x) => x.key === s.key);
          y = slotY;
          for (let j = pi + 1; j < pushes.length; j++) y -= dist(pushes[j - 1].key, pushes[j].key) * prog(stack.findIndex((x) => x.key === pushes[j].key));
        } else {
          y = slotY + dist(last, s.key);
        }
        const k = spec[s.key];
        return (
          <div key={s.key} style={{ position: "absolute", left: 0, right: 0, top: y + (1 - p) * rise, display: "flex", justifyContent: "center", pointerEvents: "none", opacity: p * k.opacity }}>
            <div
              style={{
                transform: `translateY(-50%) scale(${e.scale_from + (1 - e.scale_from) * p})`,
                maxWidth: `${k.max_width * 100}%`,
                fontFamily: fontFamily(k.family),
                fontWeight: k.weight,
                fontSize: px(k.size_px, width),
                lineHeight: k.line_height,
                color: k.color,
                textTransform: s.key === "cta" ? "uppercase" : undefined,
                letterSpacing: `${k.tracking_em}em`,
                textShadow: k.shadow,
                textAlign: "center",
                textWrap: "balance",
                whiteSpace: s.key === "handle" ? "nowrap" : undefined,
              }}
            >
              {k.text}
            </div>
          </div>
        );
      })}
    </>
  );
};
