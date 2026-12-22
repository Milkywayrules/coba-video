// Ep03 2D overlays (DOM, over the 3D scene). Styles follow the bible `overlays` / `palette`; nothing here invents a colour or a font.
import React from "react";
import { useVideoConfig } from "remotion";
import { fontFamily, useBible, useFontsReady } from "../../../../shared";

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

/**
 * The gear counter of the split screen (bible `overlays.gear_counter`): a spec-tag plate in the lever panel, right of the lever. "COG" + the cog the chain
 * is on (1 = smallest, 11 = biggest), and the rider's side of it: ▲ EASIER (accent) after a shift to a bigger cog, ▼ HARDER (pair_b) after a shift to a
 * smaller one, with what the cable did in small type. `up` / `down` 0..1 = how lit each side is (1 right after the shift, fading).
 */
export const GearCounter: React.FC<{ alpha: number; cog: number; up: number; down: number; top: number }> = ({ alpha, cog, up, down, top }) => {
  const { palette, look, typography, safe_zones: safe } = useBible();
  const { width } = useVideoConfig();
  const fontsReady = useFontsReady();
  if (alpha < 0.02 || !fontsReady) return null;
  const family = fontFamily(typography.cards);
  const ink = look.outline_color;
  const W = 300;
  const right = Math.round(safe.side_margin * width);
  const lit = up >= down ? { k: up, word: "EASIER", sub: "CABLE PULLED", color: palette.accent } : { k: down, word: "HARDER", sub: "CABLE LET GO", color: palette.pair_b };
  const tri = (dirUp: boolean, color: string, k: number) => (
    <svg width={64} height={44} style={{ display: "block", opacity: 0.35 + 0.65 * k }}>
      <polygon points={dirUp ? "32,4 60,40 4,40" : "4,4 60,4 32,40"} fill={color} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
    </svg>
  );
  return (
    <div
      style={{
        position: "absolute",
        top,
        right,
        width: W,
        opacity: alpha,
        background: palette.card_bg,
        color: palette.card_text,
        border: `6px solid ${ink}`,
        borderRadius: 22,
        boxShadow: `10px 10px 0 ${ink}`,
        padding: "18px 24px 20px 28px",
        fontFamily: family,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.04em",
        pointerEvents: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 40, lineHeight: 1 }}>COG</div>
          <div style={{ fontSize: 130, lineHeight: 0.95, color: palette.accent }}>{cog}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {tri(true, palette.accent, up)}
          {tri(false, palette.pair_b, down)}
        </div>
      </div>
      <div style={{ height: 96, marginTop: 8, opacity: Math.min(1, lit.k * 3) }}>
        <div style={{ fontSize: 56, lineHeight: 1.05, color: lit.color }}>{lit.word}</div>
        <div style={{ fontSize: 26, lineHeight: 1.2, opacity: 0.85 }}>{lit.sub}</div>
      </div>
    </div>
  );
};
