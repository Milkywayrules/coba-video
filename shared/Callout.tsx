// Callout: leader line + small tag pointing at a screen position (use projectToScreen() to aim at a 3D point).
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBible } from "./bible";
import { fontFamily, useFontsReady } from "./fonts";

export interface CalloutProps {
  /** Pixel position of the thing being pointed at (top-left origin). */
  anchor: [number, number];
  /** Where the tag centre sits relative to the anchor, in px. */
  offset: [number, number];
  /** One or two words, uppercased by the style. */
  label: string;
  /** Radius in px of the ring drawn around the pointed-at part. Default 22. */
  markerRadius?: number;
  startFrame: number;
  endFrame?: number;
}

export const Callout: React.FC<CalloutProps> = ({ anchor, offset, label, markerRadius = 22, startFrame, endFrame }) => {
  const { palette, look, typography } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const local = frame - startFrame;
  if (local < 0 || !fontsReady) return null;
  const exit = endFrame === undefined || frame < endFrame ? 0 : interpolate(frame - endFrame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  if (exit >= 1) return null;

  const ink = look.outline_color;
  const draw = interpolate(local, [0, 9], [0, 1], { extrapolateRight: "clamp" });
  const pop = spring({ frame: local - 7, fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
  const dot = spring({ frame: local, fps, config: { damping: 10, stiffness: 300, mass: 0.5 } });
  const [ax, ay] = anchor;
  const tx = ax + offset[0];
  const ty = ay + offset[1];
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
        <line x1={sx} y1={sy} x2={lx} y2={ly} stroke={ink} strokeWidth={14} strokeLinecap="round" />
        <line x1={sx} y1={sy} x2={lx} y2={ly} stroke={palette.card_bg} strokeWidth={6} strokeLinecap="round" />
        <circle cx={ax} cy={ay} r={r} fill="none" stroke={ink} strokeWidth={13} />
        <circle cx={ax} cy={ay} r={r} fill="none" stroke={palette.accent} strokeWidth={6} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: tx,
          top: ty,
          transform: `translate(-50%, -50%) scale(${Math.max(0, pop)})`,
          background: palette.card_bg,
          color: palette.card_text,
          border: `5px solid ${ink}`,
          borderRadius: 14,
          boxShadow: `7px 7px 0 ${ink}`,
          padding: "10px 26px 12px",
          fontFamily: fontFamily(typography.callouts),
          fontWeight: 600,
          fontSize: 46,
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
