// <ProgressBar> how far the viewer is through the episode, drawn at the very top of the frame (above the spec tags).
// PREVIEW (2026-12-20): three looks for the human to pick from; nothing in the bible yet, episodes opt in with a prop.
//   line  - one thin continuous bar, time-based
//   steps - one segment per build step (beat), the current segment fills as it is spoken
//   pips  - "STEP n / N" + a row of dots, one per build step
//   round 2 (human liked B's per-step fill and C's step number):
//   steps_label - "STEP n / N" on the left, B's segments on the right
//   steps_chip  - B's segments full width, a small "n / N" chip riding under the current segment
//   steps_count - B's segments with a big "n" + small "/ N" on the right end   <- human pick (F), round 3 varies it:
//   count_left  - F mirrored: the big number on the left, segments to the right
//   count_pop   - F with a bigger number that pops (overshoot) when the step changes
//   count_bold  - F with thick segments and an ink-outlined number (reads on any background)
// Pure function of the frame: segments are frame ranges from the episode timing.
import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useBible } from "./bible";
import { fontFamily } from "./fonts";

export type ProgressVariant = "line" | "steps" | "pips" | "steps_label" | "steps_chip" | "steps_count" | "count_left" | "count_pop" | "count_bold";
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

  const step = Math.min(segments.length, Math.max(1, current < 0 ? done : current + 1));
  const label = (size: number, children: React.ReactNode, extra: React.CSSProperties = {}) => (
    <div style={{ fontFamily: fontFamily(bible.typography.cards), fontWeight: 700, fontSize: size * k, letterSpacing: "0.06em", color: p.card_bg, textShadow: shadow, whiteSpace: "nowrap", lineHeight: 1, ...extra }}>
      {children}
    </div>
  );
  const segRow = (x: number, w: number, h = 12 * k, gap = 8 * k) => {
    const segW = (w - gap * (segments.length - 1)) / segments.length;
    return (
      <div style={{ position: "absolute", left: x, top: top - h / 2, width: w, height: h, display: "flex", gap }}>
        {segments.map((s, i) => (
          <div key={i} style={{ width: segW, height: h, borderRadius: h / 2, background: track, overflow: "hidden", boxShadow: shadow }}>
            <div style={{ width: `${(i < done ? 1 : i === current ? fill(s.startFrame, s.endFrame) : 0) * 100}%`, height: "100%", background: i === current ? p.accent : p.card_bg }} />
          </div>
        ))}
      </div>
    );
  };

  if (variant === "steps") return <div style={{ position: "absolute", inset: 0, opacity: alpha }}>{segRow(left, barW)}</div>;

  if (variant === "steps_label") {
    const labelW = 230 * k;
    return (
      <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
        <div style={{ position: "absolute", left, top: top - 18 * k }}>{label(36, `STEP ${step} / ${segments.length}`)}</div>
        {segRow(left + labelW, barW - labelW)}
      </div>
    );
  }

  if (variant === "steps_chip") {
    const gap = 8 * k;
    const segW = (barW - gap * (segments.length - 1)) / segments.length;
    const i = Math.max(0, step - 1);
    const cx = left + i * (segW + gap) + segW / 2;
    return (
      <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
        {segRow(left, barW)}
        <div style={{ position: "absolute", left: cx, top: top + 16 * k, transform: "translateX(-50%)", background: p.accent, borderRadius: 8 * k, padding: `${6 * k}px ${12 * k}px`, boxShadow: shadow }}>
          {label(30, `${step} / ${segments.length}`, { textShadow: "none" })}
        </div>
      </div>
    );
  }

  if (variant === "steps_count") {
    const countW = 150 * k;
    return (
      <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
        {segRow(left, barW - countW)}
        <div style={{ position: "absolute", right: left, top: top - 30 * k, display: "flex", alignItems: "baseline", gap: 6 * k }}>
          {label(60, step, { color: p.accent })}
          {label(30, `/ ${segments.length}`)}
        </div>
      </div>
    );
  }

  if (variant === "count_left") {
    const countW = 160 * k;
    return (
      <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
        <div style={{ position: "absolute", left, top: top - 30 * k, display: "flex", alignItems: "baseline", gap: 6 * k }}>
          {label(60, step, { color: p.accent })}
          {label(30, `/ ${segments.length}`)}
        </div>
        {segRow(left + countW, barW - countW)}
      </div>
    );
  }

  if (variant === "count_pop" || variant === "count_bold") {
    const bold = variant === "count_bold";
    const size = bold ? 72 : 84;
    const countW = (bold ? 175 : 190) * k;
    // pop: overshoot to 1.35 at the step change, settle in ~8 frames
    const since = frame - (segments[Math.max(0, step - 1)]?.startFrame ?? 0);
    const pop = !bold && since >= 0 && since < 10 ? 1 + 0.35 * Math.exp(-since / 3) * Math.cos(since / 3) : 1;
    const ink = bold ? { WebkitTextStroke: `${8 * k}px ${p.background}`, paintOrder: "stroke fill" as const, textShadow: `0 ${5 * k}px 0 ${p.background}` } : {};
    return (
      <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
        {segRow(left, barW - countW, (bold ? 20 : 12) * k, (bold ? 10 : 8) * k)}
        <div style={{ position: "absolute", right: left, top: top - size * 0.55 * k, display: "flex", alignItems: "baseline", gap: 6 * k }}>
          {label(size, step, { color: p.accent, transform: `scale(${pop})`, transformOrigin: "50% 60%", ...ink })}
          {label(bold ? 34 : 32, `/ ${segments.length}`, ink)}
        </div>
      </div>
    );
  }

  // pips
  const d = 20 * k;
  const gap = 14 * k;
  const pulse = 1 + 0.18 * Math.max(0, Math.sin(((frame - (segments[current]?.startFrame ?? 0)) / 30) * Math.PI * 2));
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
