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

/**
 * Pulse ring of the hook's real clicks (bible `overlays.tick_ring`): a thin accent ring on the hub, one per click, that grows from ~1.4x to ~3.2x the hub radius in 0.3 s (ease out)
 * and fades. `center` / `radius` = the hub on screen (px) at the current frame (the rings follow the camera), `clicks` = the click frames with their visual weight.
 */
export const TICK_RING_S = 0.3;
export const TickRings: React.FC<{ clicks: { frame: number; ring: number }[]; frame: number; center: [number, number]; radius: number }> = ({ clicks, frame, center, radius }) => {
  const { palette } = useBible();
  const { fps } = useVideoConfig();
  const life = TICK_RING_S * fps;
  const live = clicks.filter((c) => frame >= c.frame && frame < c.frame + life);
  if (live.length === 0) return null;
  return (
    <>
      {live.map((c) => {
        const p = (frame - c.frame) / life;
        const grow = 1 - (1 - p) * (1 - p);
        const r = radius * (1.4 + 1.8 * grow);
        return (
          <div
            key={c.frame}
            style={{
              position: "absolute",
              left: center[0] - r,
              top: center[1] - r,
              width: 2 * r,
              height: 2 * r,
              borderRadius: "50%",
              border: `5px solid ${palette.accent}`,
              boxSizing: "border-box",
              opacity: Math.pow(1 - p, 1.5) * c.ring,
              pointerEvents: "none",
            }}
          />
        );
      })}
    </>
  );
};
