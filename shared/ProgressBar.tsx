// <ProgressBar> the build-progress bar at the very top of the frame (bible `overlays.progress_bar`, human pick "F", 2026-12-20).
// One segment per build step; finished steps are card_bg, the current one fills in accent as it is spoken.
// At the right end: the current step number, big and in accent, then a small "/ N". No word "STEP".
// Pure function of the frame: segments are frame ranges from the episode timing (the beats between the title card and the payoff).
import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBible } from "./bible";
import { fontFamily } from "./fonts";

export interface ProgressSegment {
  startFrame: number;
  endFrame: number;
}

export const ProgressBar: React.FC<{
  segments: ProgressSegment[];
  /** Fades in here (the title card) and out at endFrame (the brand closer). */
  startFrame: number;
  endFrame: number;
}> = ({ segments, startFrame, endFrame }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const bible = useBible();
  const spec = bible.overlays?.progress_bar;
  const k = width / 1080;
  const p = bible.palette;
  const alpha = interpolate(frame, [startFrame, startFrame + 12, endFrame - 12, endFrame], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (!spec || alpha <= 0 || segments.length === 0) return null;

  const last = segments[segments.length - 1].endFrame;
  const current = segments.findIndex((s) => frame >= s.startFrame && frame < s.endFrame);
  const done = current >= 0 ? current : frame >= last ? segments.length : 0;
  const step = Math.min(segments.length, Math.max(1, current >= 0 ? current + 1 : done));
  const fill = (s: ProgressSegment) => Math.min(1, Math.max(0, (frame - s.startFrame) / Math.max(1, s.endFrame - s.startFrame)));

  const margin = bible.safe_zones.side_margin * width;
  const top = spec.y * height;
  const countW = 150 * k;
  const barW = width - 2 * margin - countW;
  const h = 12 * k;
  const gap = 8 * k;
  const segW = (barW - gap * (segments.length - 1)) / segments.length;
  const track = "rgba(244,241,232,0.22)";
  const shadow = "0 2px 6px rgba(0,0,0,0.45)";
  const text = (size: number, color: string, children: React.ReactNode) => (
    <div style={{ fontFamily: fontFamily(bible.typography.cards), fontWeight: 700, fontSize: size * k, letterSpacing: "0.06em", color, textShadow: shadow, whiteSpace: "nowrap", lineHeight: 1 }}>
      {children}
    </div>
  );

  return (
    <div style={{ position: "absolute", inset: 0, opacity: alpha, pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: margin, top: top - h / 2, width: barW, height: h, display: "flex", gap }}>
        {segments.map((s, i) => (
          <div key={i} style={{ width: segW, height: h, borderRadius: h / 2, background: track, overflow: "hidden", boxShadow: shadow }}>
            <div style={{ width: `${(i < done ? 1 : i === current ? fill(s) : 0) * 100}%`, height: "100%", background: i === current ? p.accent : p.card_bg }} />
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", right: margin, top: top - 30 * k, display: "flex", alignItems: "baseline", gap: 6 * k }}>
        {text(60, p.accent, step)}
        {text(30, p.card_bg, `/ ${segments.length}`)}
      </div>
    </div>
  );
};
