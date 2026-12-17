// Callout: leader line + tag pointing at a screen position (use projectToScreen() to aim at a 3D part).
// Size comes from the bible (cards.callout.font_px / line_px); the tag is kept inside the bible safe_zones
// (side margins, stage zone) while the marker stays on the part.
import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { measureText } from "@remotion/layout-utils";
import { useBible } from "./bible";
import { fontFamily, useFontsReady } from "./fonts";

export interface CalloutProps {
  /** Pixel position of the thing being pointed at (top-left origin). */
  anchor: [number, number];
  /** Where the tag centre sits relative to the anchor, in px (clamped into the safe zone). */
  offset: [number, number];
  /** One or two words, uppercased by the style. Use glyphs the font has (no "≈": write "~"). */
  label: string;
  /** Radius in px of the ring drawn around the pointed-at part. Default 22. */
  markerRadius?: number;
  /** Draw the ring around the part. Default true; false when a 3D Highlight already rings the part (one ring at a time): a small dot marks the spot. */
  marker?: boolean;
  startFrame: number;
  endFrame?: number;
}

export const Callout: React.FC<CalloutProps> = ({ anchor, offset, label, markerRadius: markerRadiusProp = 22, marker = true, startFrame, endFrame }) => {
  const { palette, look, typography, cards, safe_zones: safe } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const fontPx = cards.callout.font_px;
  const linePx = cards.callout.line_px;
  const family = fontFamily(typography.callouts);

  const border = Math.max(5, Math.round(fontPx * 0.08));
  const padX = Math.round(fontPx * 0.4);
  const padTop = Math.round(fontPx * 0.16);
  const padBottom = Math.round(fontPx * 0.2);
  const tagSize = useMemo(() => {
    if (!fontsReady) return { w: 0, h: 0 };
    const m = measureText({ text: label.toUpperCase(), fontFamily: family, fontWeight: 700, fontSize: fontPx, letterSpacing: "0.04em" });
    return { w: m.width + 2 * padX + 2 * border, h: fontPx + padTop + padBottom + 2 * border };
  }, [fontsReady, label, family, fontPx, padX, padTop, padBottom, border]);

  const local = frame - startFrame;
  if (local < 0 || !fontsReady) return null;
  const exit = endFrame === undefined || frame < endFrame ? 0 : interpolate(frame - endFrame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  if (exit >= 1) return null;

  const ink = look.outline_color;
  const draw = interpolate(local, [0, 9], [0, 1], { extrapolateRight: "clamp" });
  const pop = spring({ frame: local - 7, fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
  const dot = spring({ frame: local, fps, config: { damping: 10, stiffness: 300, mass: 0.5 } });
  const [ax, ay] = anchor;
  const markerRadius = marker ? markerRadiusProp : 7;

  // Keep the tag inside the side margins and the stage zone (shadow 7px extra to the bottom right).
  const m = safe.side_margin * width;
  const tx = Math.min(width - m - tagSize.w / 2 - 8, Math.max(m + tagSize.w / 2, ax + offset[0]));
  const ty = Math.min(safe.stage_zone[1] * height - tagSize.h / 2 - 8, Math.max(safe.stage_zone[0] * height + tagSize.h / 2, ay + offset[1]));

  // Leader line starts on the marker ring (not at its centre) and heads for the tag.
  const dist = Math.hypot(tx - ax, ty - ay) || 1;
  const ux = (tx - ax) / dist;
  const uy = (ty - ay) / dist;
  const r = markerRadius * Math.max(dot, 0);
  const sx = ax + ux * r;
  const sy = ay + uy * r;
  const lx = sx + (tx - sx) * draw;
  const ly = sy + (ty - sy) * draw;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 1 - exit }}>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        <line x1={sx} y1={sy} x2={lx} y2={ly} stroke={ink} strokeWidth={linePx + 8} strokeLinecap="round" />
        <line x1={sx} y1={sy} x2={lx} y2={ly} stroke={palette.card_bg} strokeWidth={linePx} strokeLinecap="round" />
        {marker ? (
          <>
            <circle cx={ax} cy={ay} r={r} fill="none" stroke={ink} strokeWidth={linePx + 7} />
            <circle cx={ax} cy={ay} r={r} fill="none" stroke={palette.accent} strokeWidth={linePx} />
          </>
        ) : (
          <>
            <circle cx={ax} cy={ay} r={r + 3} fill={ink} />
            <circle cx={ax} cy={ay} r={r} fill={palette.accent} />
          </>
        )}
      </svg>
      <div
        style={{
          position: "absolute",
          left: tx,
          top: ty,
          transform: `translate(-50%, -50%) scale(${Math.max(0, pop)})`,
          background: palette.card_bg,
          color: palette.card_text,
          border: `${border}px solid ${ink}`,
          borderRadius: Math.round(fontPx * 0.22),
          boxShadow: `7px 7px 0 ${ink}`,
          padding: `${padTop}px ${padX}px ${padBottom}px`,
          fontFamily: family,
          fontWeight: 700,
          fontSize: fontPx,
          lineHeight: 1,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    </div>
  );
};
