// <ProgressBar> how far the viewer is through the episode, drawn at the very top of the frame (above the spec tags).
// PREVIEW (2026-12-20): three looks for the human to pick from; nothing in the bible yet, episodes opt in with a prop.
//   line  - one thin continuous bar, time-based
//   steps - one segment per build step (beat), the current segment fills as it is spoken
//   pips  - "STEP n / N" + a row of dots, one per build step
// Pure function of the frame: segments are frame ranges from the episode timing.
import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBible } from "./bible";
import { fontFamily } from "./fonts";

export type ProgressVariant = "line" | "steps" | "pips";
export interface ProgressSegment {
  startFrame: number;
  endFrame: number;
}

export const ProgressBar: React.FC<{
  variant: ProgressVariant;
  segments: ProgressSegment[];
  /** Fades in here (e.g. the title card) and out at endFrame (the brand closer). */
  startFrame: number;
  endFrame: number;
  /** Vertical centre as a fraction of the frame height. */
  y?: number;
}> = ({ variant, segments, startFrame, endFrame, y = 0.045 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const bible = useBible();
  const k = width / 1080;
  const p = bible.palette;
  const alpha = interpolate(frame, [startFrame, startFrame + 12, endFrame - 12, endFrame], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (alpha <= 0 || segments.length === 0) return null;

  const first = segments[0].startFrame;
  const last = segments[segments.length - 1].endFrame;
  const fill = (a: number, b: number) => Math.min(1, Math.max(0, (frame - a) / Math.max(1, b - a)));
  const current = segments.findIndex((s) => frame >= s.startFrame && frame < s.endFrame);
  const done = frame >= last ? segments.length : current < 0 ? (frame < first ? 0 : segments.length) : current;
  const left = 0.06 * width;
  const barW = width - 2 * left;
  const top = y * height;
  const track = "rgba(244,241,232,0.22)";
  const shadow = "0 2px 6px rgba(0,0,0,0.45)";

  if (variant === "line") {
    const h = 10 * k;
    const t = fill(first, last);
    return (
      <div style={{ position: "absolute", left, top: top - h / 2, width: barW, height: h, borderRadius: h, background: track, opacity: alpha, boxShadow: shadow }}>
        <div style={{ width: `${t * 100}%`, height: "100%", borderRadius: h, background: p.card_bg }} />
        <div style={{ position: "absolute", left: t * barW - h, top: -h / 2, width: 2 * h, height: 2 * h, borderRadius: h, background: p.accent }} />
      </div>
    );
  }

  if (variant === "steps") {
    const h = 12 * k;
    const gap = 8 * k;
    const segW = (barW - gap * (segments.length - 1)) / segments.length;
    return (
      <div style={{ position: "absolute", left, top: top - h / 2, width: barW, height: h, display: "flex", gap, opacity: alpha }}>
        {segments.map((s, i) => (
          <div key={i} style={{ width: segW, height: h, borderRadius: h / 2, background: track, overflow: "hidden", boxShadow: shadow }}>
            <div style={{ width: `${(i < done ? 1 : i === current ? fill(s.startFrame, s.endFrame) : 0) * 100}%`, height: "100%", background: i === current ? p.accent : p.card_bg }} />
          </div>
        ))}
      </div>
    );
  }

  // pips
  const d = 20 * k;
  const gap = 14 * k;
  const pulse = 1 + 0.18 * Math.max(0, Math.sin(((frame - (segments[current]?.startFrame ?? 0)) / 30) * Math.PI * 2));
  const step = Math.min(segments.length, Math.max(1, current < 0 ? done : current + 1));
  return (
    <div style={{ position: "absolute", left, top: top - 24 * k, display: "flex", alignItems: "center", gap: 22 * k, opacity: alpha }}>
      <div style={{ fontFamily: fontFamily(bible.typography.cards), fontWeight: 700, fontSize: 36 * k, letterSpacing: "0.06em", color: p.card_bg, textShadow: shadow, whiteSpace: "nowrap" }}>
        STEP {step} / {segments.length}
      </div>
      <div style={{ display: "flex", gap, alignItems: "center" }}>
        {segments.map((_, i) => (
          <div
            key={i}
            style={{
              width: d,
              height: d,
              borderRadius: d,
              boxSizing: "border-box",
              background: i < done ? p.card_bg : i === current ? p.accent : "transparent",
              border: i < done || i === current ? "none" : `${3 * k}px solid ${track}`,
              transform: i === current ? `scale(${pulse})` : undefined,
              boxShadow: i <= done ? shadow : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
};
