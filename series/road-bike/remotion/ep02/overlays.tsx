// Ep02 2D overlays (DOM, over the 3D scene). Styles follow the bible `overlays` section; nothing here invents a colour or a font.
import React from "react";
import { interpolate, useVideoConfig } from "remotion";
import { fontFamily, useBible } from "../../../../shared";

/**
 * Tooth counter of `buzz`: "N / 24" in the card font, white with the ink outline (like the captions), gold at 24. `age` = frames since the last
 * increment (a small pop). It sits in the top zone, above the hub.
 */
export const ToothCounter: React.FC<{ n: number; total: number; age: number; alpha: number }> = ({ n, total, age, alpha }) => {
  const { palette, look, typography, safe_zones: safe } = useBible();
  const { height } = useVideoConfig();
  if (alpha < 0.01 || n < 1) return null;
  const ink = look.outline_color;
  const done = n >= total;
  const pop = interpolate(age, [0, 5], [1.18, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const stroke = `-4px -4px 0 ${ink}, 4px -4px 0 ${ink}, -4px 4px 0 ${ink}, 4px 4px 0 ${ink}, 0 6px 0 ${ink}, 0 -6px 0 ${ink}, 6px 0 0 ${ink}, -6px 0 0 ${ink}`;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: Math.round(height * (safe.top_zone[0] + 0.035)),
        display: "flex",
        justifyContent: "center",
        alignItems: "baseline",
        gap: 18,
        opacity: alpha,
        fontFamily: fontFamily(typography.cards),
        fontWeight: 700,
        letterSpacing: "0.04em",
        pointerEvents: "none",
      }}
    >
      <span style={{ fontSize: 190, lineHeight: 1, color: done ? palette.gold : "#FFFFFF", textShadow: stroke, transform: `scale(${pop})`, display: "inline-block", fontVariantNumeric: "tabular-nums", minWidth: 220, textAlign: "right" }}>{n}</span>
      <span style={{ fontSize: 76, lineHeight: 1, color: "#FFFFFF", textShadow: stroke }}>/ {total}</span>
    </div>
  );
};
