// Captions: word-timestamped chunks, current word highlighted. Layout from the bible `captions` (from Ep03: up to 2 balanced
// lines whose FIRST line always starts at the same height, human 2026-12-20); a published episode pins its own `layout`.
import React, { useMemo } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fitText } from "@remotion/layout-utils";
import { useBible } from "./bible";
import { fontFamily, useFontsReady } from "./fonts";

export interface CaptionWord {
  word: string;
  /** Seconds from the start of the composition. */
  start: number;
  end: number;
}

const BREAK_AFTER = /[.,!?;:…]$/;

/** Group words into chunks of [min, max] words. Breaks after punctuation, long gaps, or when a chunk gets too wide. */
export const chunkWords = (words: CaptionWord[], [, maxWords]: [number, number], maxChars = 20, maxGapS = 0.35): CaptionWord[][] => {
  const chunks: CaptionWord[][] = [];
  let cur: CaptionWord[] = [];
  for (const w of words) {
    const chars = cur.reduce((n, x) => n + x.word.length + 1, 0) + w.word.length;
    const prev = cur[cur.length - 1];
    if (prev && (cur.length >= maxWords || chars > maxChars || BREAK_AFTER.test(prev.word) || w.start - prev.end > maxGapS)) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(w);
  }
  if (cur.length) chunks.push(cur);
  return chunks;
};

/** Split a chunk into `lines` lines with the most even character counts (words keep their order). */
export const balanceLines = (chunk: CaptionWord[], lines: number): CaptionWord[][] => {
  if (lines < 2 || chunk.length < 2) return [chunk];
  const len = (ws: CaptionWord[]) => ws.reduce((n, w) => n + w.word.length + 1, -1);
  let best = 1;
  for (let i = 1; i < chunk.length; i++) if (Math.max(len(chunk.slice(0, i)), len(chunk.slice(i))) < Math.max(len(chunk.slice(0, best)), len(chunk.slice(best)))) best = i;
  // a short chunk that fits one line stays one line
  return len(chunk) <= 14 ? [chunk] : [chunk.slice(0, best), chunk.slice(best)];
};

export interface CaptionLayout {
  lines: 1 | 2;
  /** Max words in one chunk. */
  maxWords: number;
  /** Max characters in one chunk (all lines together). */
  maxChars: number;
  /** Vertical position of the caption block, fraction of the frame height: its centre, or its top line with `anchor: "top"`. */
  positionY: number;
  /** "top": the first line always starts at positionY, one line or two (human, 2026-12-20). Default "center". */
  anchor?: "center" | "top";
}

export interface CaptionsProps {
  /** A published episode's pinned layout (Ep01/Ep02: CAPTIONS in module.ts). Absent = the bible. */
  layout?: CaptionLayout;
  words: CaptionWord[];
  /** Uppercase the captions (default true: punchy short-form look). */
  uppercase?: boolean;
  /** How long the last chunk lingers after its final word, seconds. */
  holdS?: number;
  /**
   * Words that pop when they are spoken (bible `overlays.tick_pop`: Ep02's "TICK"): returns the second the pop starts (the word's spoken onset), or
   * undefined for a word that does not pop. The word then scales to `pulseScale` and back within `pulseS` seconds. Absent = no pop (Ep01).
   */
  pulseAt?: (w: CaptionWord) => number | undefined;
  pulseScale?: number;
  pulseS?: number;
}

export const Captions: React.FC<CaptionsProps> = ({ words, layout, uppercase = true, holdS = 0.35, pulseAt, pulseScale = 1.15, pulseS = 0.15 }) => {
  const { captions, typography, safe_zones: safe } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const lay: CaptionLayout = layout ?? {
    lines: captions.lines ?? 1,
    maxWords: captions.words_per_chunk[1],
    maxChars: captions.max_chars ?? 20,
    positionY: captions.position_y,
    anchor: captions.anchor ?? "center",
  };
  const { lines, maxWords, maxChars } = lay;
  const chunks = useMemo(() => chunkWords(words, [1, maxWords], maxChars), [words, maxWords, maxChars]);
  if (!fontsReady) return null;

  const t = frame / fps;
  let idx = -1;
  for (let i = 0; i < chunks.length; i++) if (chunks[i][0].start <= t) idx = i;
  if (idx < 0) return null;
  const chunk = chunks[idx];
  const last = chunk[chunk.length - 1];
  if (idx === chunks.length - 1 && t > last.end + holdS) return null;

  let current = 0;
  chunk.forEach((w, i) => {
    if (w.start <= t) current = i;
  });

  const pop = spring({ frame: frame - Math.round(chunk[0].start * fps), fps, config: { damping: 13, stiffness: 420, mass: 0.5 } });
  const stroke = captions.stroke_px;
  // Always one line inside the side margins: shrink the chunk's font if the bible size would not fit.
  const sideMargin = Math.round(safe.side_margin * width);
  const family = fontFamily(typography.captions);
  const rows = balanceLines(chunk, lines);
  const text = rows
    .map((r) => r.map((w) => (uppercase ? w.word.toUpperCase() : w.word)).join(" "))
    .reduce((a, b) => (b.length > a.length ? b : a));
  const fit = fitText({ text, withinWidth: width - 2 * sideMargin - stroke * 2 - 24, fontFamily: family, fontWeight: 900 }).fontSize;
  const size = Math.min(captions.size_px, Math.floor(fit));

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: height * lay.positionY,
        transform: `${lay.anchor === "top" ? "" : "translateY(-50%) "}scale(${0.82 + 0.18 * Math.min(pop, 1.15)})`,
        transformOrigin: lay.anchor === "top" ? "50% 0" : undefined,
        display: "flex",
        justifyContent: "center",
        flexWrap: rows.length > 1 ? "wrap" : "nowrap",
        gap: `0 ${Math.round(size * 0.26)}px`,
        padding: `0 ${sideMargin}px`,
        maxWidth: width,
        boxSizing: "border-box",
        pointerEvents: "none",
      }}
    >
      {chunk.map((w, i) => {
        const breakBefore = rows.length > 1 && i === rows[0].length;
        // pop: a quick scale pulse (sine up and down) on the word as it is spoken
        const p0 = pulseAt?.(w);
        const u = p0 === undefined ? 1 : (t - p0) / pulseS;
        const pop = u >= 0 && u < 1 ? 1 + (pulseScale - 1) * Math.sin(Math.PI * u) : 1;
        return (
        <React.Fragment key={`${idx}-${i}`}>
        {breakBefore ? <div style={{ flexBasis: "100%", height: 0 }} /> : null}
        <span
          style={{
            display: "inline-block",
            fontFamily: family,
            fontWeight: 900,
            fontSize: size,
            lineHeight: 1.15,
            textTransform: uppercase ? "uppercase" : "none",
            color: i === current ? captions.highlight_current_word : captions.fill,
            WebkitTextStroke: `${stroke}px ${captions.stroke}`,
            paintOrder: "stroke fill",
            textShadow: `0 7px 0 ${captions.stroke}`,
            transform: i === current ? `scale(${1.07 * pop})` : pop !== 1 ? `scale(${pop})` : undefined,
            whiteSpace: "nowrap",
          }}
        >
          {w.word}
        </span>
        </React.Fragment>
        );
      })}
    </div>
  );
};
