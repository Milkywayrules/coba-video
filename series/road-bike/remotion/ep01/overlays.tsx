// 2D overlays that only this episode uses. Colors from the bible palette; type is the bible card font.
import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily, useBible, useFontsReady } from "../../../../shared";

export interface DotsGridProps {
  /** Frame the first dot pops in, and the frame the last one has. */
  from: number;
  to: number;
  /** Top of the grid as a fraction of the frame height. */
  top: number;
  endFrame?: number;
}

/**
 * "22 gears": a grid of 2 rows x 11 dots that fills in one by one (row 1 = the big ring's 11 gears in pair_a orange, row 2 = the
 * small ring's 11 in pair_b teal: diagram colors). Sits in the top of the stage zone, under the Spec tag.
 */
export const DotsGrid: React.FC<DotsGridProps> = ({ from, to, top, endFrame }) => {
  const { palette, look, typography } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ready = useFontsReady();
  if (!ready || frame < from) return null;
  const exit = endFrame === undefined || frame < endFrame ? 0 : interpolate(frame - endFrame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  if (exit >= 1) return null;
  const cols = 11;
  const margin = Math.round(width * 0.06) + 20;
  const pitch = (width - 2 * margin) / cols;
  const r = pitch * 0.36;
  const y0 = height * top + r;
  const n = 22;
  const counted = Math.min(n, Math.floor(interpolate(frame, [from, to], [0, n + 0.999], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })));
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 1 - exit }}>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: n }, (_, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          const order = col * 2 + row; // fills column by column: each cog gets its two gears
          const pop = spring({ frame: frame - (from + (order / n) * (to - from)), fps, config: { damping: 11, stiffness: 300, mass: 0.5 } });
          const on = order < counted;
          const s = on ? Math.max(0, pop) : 0;
          const cx = margin + pitch * (col + 0.5);
          const cy = y0 + row * pitch * 0.82;
          const color = row === 0 ? palette.pair_a : palette.pair_b;
          return (
            <g key={i}>
              <circle cx={cx} cy={cy} r={r} fill="none" stroke={look.outline_color} strokeOpacity={0.55} strokeWidth={4} />
              {on ? <circle cx={cx} cy={cy} r={r * s} fill={color} stroke={look.outline_color} strokeWidth={5} /> : null}
            </g>
          );
        })}
      </svg>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: y0 + pitch * 0.82 + r + 14,
          textAlign: "center",
          fontFamily: fontFamily(typography.cards),
          fontWeight: 700,
          fontSize: 44,
          letterSpacing: "0.04em",
          color: palette.card_bg,
          WebkitTextStroke: `8px ${look.outline_color}`,
          paintOrder: "stroke fill",
          opacity: counted >= n ? 1 : 0,
        }}
      >
        22 GEARS
      </div>
    </div>
  );
};
