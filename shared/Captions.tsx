// Captions: word-timestamped, 1-3 word chunks, current word highlighted (bible `captions`).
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

export interface CaptionsProps {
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

export const Captions: React.FC<CaptionsProps> = ({ words, uppercase = true, holdS = 0.35, pulseAt, pulseScale = 1.15, pulseS = 0.15 }) => {
  const { captions, typography, safe_zones: safe } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const chunks = useMemo(() => chunkWords(words, captions.words_per_chunk), [words, captions.words_per_chunk]);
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
  const text = chunk.map((w) => (uppercase ? w.word.toUpperCase() : w.word)).join(" ");
  const fit = fitText({ text, withinWidth: width - 2 * sideMargin - stroke * 2 - 24, fontFamily: family, fontWeight: 900 }).fontSize;
  const size = Math.min(captions.size_px, Math.floor(fit));

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: height * captions.position_y,
        transform: `translateY(-50%) scale(${0.82 + 0.18 * Math.min(pop, 1.15)})`,
        display: "flex",
        justifyContent: "center",
        flexWrap: "nowrap",
        gap: `0 ${Math.round(size * 0.26)}px`,
        padding: `0 ${sideMargin}px`,
        maxWidth: width,
        boxSizing: "border-box",
        pointerEvents: "none",
      }}
    >
      {chunk.map((w, i) => {
        // pop: a quick scale pulse (sine up and down) on the word as it is spoken
        const p0 = pulseAt?.(w);
        const u = p0 === undefined ? 1 : (t - p0) / pulseS;
        const pop = u >= 0 && u < 1 ? 1 + (pulseScale - 1) * Math.sin(Math.PI * u) : 1;
        return (
        <span
          key={`${idx}-${i}`}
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
        );
      })}
    </div>
  );
};
