// Tiny deterministic animation helpers: keyframe tracks, easings, drop-in curves. Everything is a pure function of the frame.
import { Easing } from "remotion";

export type EaseName = "linear" | "in" | "out" | "inout" | "outback" | "outbounce";

const EASE: Record<EaseName, (t: number) => number> = {
  linear: (t) => t,
  in: Easing.in(Easing.cubic),
  out: Easing.out(Easing.cubic),
  inout: Easing.inOut(Easing.cubic),
  outback: Easing.out(Easing.back(2.2)),
  outbounce: (t) => {
    // damped hop: lands at t = 0.55, small rebound, settles at 1
    if (t < 0.55) return (t / 0.55) ** 2;
    const u = (t - 0.55) / 0.45;
    return 1 - 0.14 * 4 * u * (1 - u) * (1 - 0.5 * u);
  },
};

export const ease = (name: EaseName, t: number): number => EASE[name](Math.min(1, Math.max(0, t)));
export const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/** 0..1 progress of `frame` between `from` and `to` (clamped). */
export const prog = (frame: number, from: number, to: number): number => (to <= from ? (frame >= to ? 1 : 0) : clamp01((frame - from) / (to - from)));

/** [frame, value, ease of the segment that ENDS at this key]. Before the first key: its value; after the last: its value. */
export type Key = [frame: number, value: number, ease?: EaseName];

export const track = (keys: Key[], frame: number): number => {
  if (keys.length === 0) return 0;
  if (frame <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1, e = "linear"] = keys[i];
    const [f0, v0] = keys[i - 1];
    if (frame < f1) return lerp(v0, v1, ease(e, (frame - f0) / Math.max(1, f1 - f0)));
  }
  return keys[keys.length - 1][1];
};

/**
 * Drop-in offset multiplier: 1 at `start` (part is at its "from" offset), 0 once landed at `start + dur`; the fall is
 * quadratic and ends with a small bounce (the bible's `part_entrance: drop-in with small bounce`).
 */
export const dropK = (frame: number, start: number, dur: number): number => {
  if (frame < start || frame >= start + dur) return 0;
  const t = (frame - start) / dur;
  return 1 - EASE.outbounce(t);
};
