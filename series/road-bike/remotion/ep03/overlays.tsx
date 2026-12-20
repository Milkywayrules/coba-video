// Ep03 2D overlays (DOM, over the 3D scene). Styles follow the bible `overlays` / `palette`; nothing here invents a colour or a font.
import React from "react";
import { useBible } from "../../../../shared";

/**
 * The red stop of `limits` (bible palette accent, the Alert colour): a ring with a bar across it over the screw the guide has just run into, drawn only while
 * `alpha` > 0 (a pulse around the instant the stop is hit). `center` / `radius` = the limit screws on screen (px) at this frame.
 */
export const StopMark: React.FC<{ alpha: number; center: [number, number]; radius: number }> = ({ alpha, center, radius }) => {
  const { palette, look } = useBible();
  if (alpha < 0.02) return null;
  const r = Math.max(30, radius * 1.3);
  const ink = look.outline_color;
  const grow = 0.85 + 0.15 * Math.min(1, alpha * 1.6);
  const k = r * grow;
  return (
    <svg width={2 * k + 24} height={2 * k + 24} style={{ position: "absolute", left: center[0] - k - 12, top: center[1] - k - 12, opacity: Math.min(1, alpha * 1.5), pointerEvents: "none" }}>
      <circle cx={k + 12} cy={k + 12} r={k} fill="none" stroke={ink} strokeWidth={15} />
      <circle cx={k + 12} cy={k + 12} r={k} fill="none" stroke={palette.accent} strokeWidth={8} />
      <line x1={k + 12 - k * 0.7} y1={k + 12 - k * 0.7} x2={k + 12 + k * 0.7} y2={k + 12 + k * 0.7} stroke={ink} strokeWidth={15} strokeLinecap="round" />
      <line x1={k + 12 - k * 0.7} y1={k + 12 - k * 0.7} x2={k + 12 + k * 0.7} y2={k + 12 + k * 0.7} stroke={palette.accent} strokeWidth={8} strokeLinecap="round" />
    </svg>
  );
};
