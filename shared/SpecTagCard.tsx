// Spec-tag card: the on-screen title / stat / alert card. "BIG LINE | small subline", slam-in spring.
import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fitText } from "@remotion/layout-utils";
import { useBible } from "./bible";
import { fontFamily, useFontsReady } from "./fonts";

export type CardVariant = "title" | "stat" | "alert";

export interface SpecTagCardProps {
  variant: CardVariant;
  /** "BIG LINE | small subline". Text before the first "|" is the big line, the rest the subline. Digits as written. */
  text: string;
  /** Frame the card slams in. */
  startFrame: number;
  /** Frame the card starts leaving (default: stays to the end). */
  endFrame?: number;
  /** Top edge in px (default: inside the bible top_zone, clear of the app UI of Shorts/TikTok/Reels). */
  top?: number;
}

const splitText = (text: string): { big: string; sub?: string } => {
  const i = text.indexOf("|");
  if (i < 0) return { big: text.trim() };
  return { big: text.slice(0, i).trim(), sub: text.slice(i + 1).trim() || undefined };
};

export const SpecTagCard: React.FC<SpecTagCardProps> = ({ variant, text, startFrame, endFrame, top }) => {
  const { palette, look, typography, safe_zones: safe } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const family = fontFamily(typography.cards);
  const { big, sub } = useMemo(() => splitText(text), [text]);

  const sideMargin = Math.round(safe.side_margin * width);
  const maxTextWidth = width - 2 * sideMargin - 2 * 44 - 28 - 12; // side margin, card padding, accent bar, borders
  const bigSize = useMemo(() => {
    if (!fontsReady) return 80;
    const max = variant === "title" ? 96 : 88;
    return Math.min(
      max,
      fitText({ text: big, withinWidth: maxTextWidth, fontFamily: family, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }).fontSize,
    );
  }, [fontsReady, big, maxTextWidth, family, variant]);
  const subSize = useMemo(() => {
    if (!fontsReady || !sub) return 0;
    return Math.min(
      Math.round(bigSize * 0.58),
      fitText({ text: sub, withinWidth: maxTextWidth, fontFamily: family, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }).fontSize,
    );
  }, [fontsReady, sub, maxTextWidth, family, bigSize]);

  const local = frame - startFrame;
  if (local < 0 || !fontsReady) return null;

  // Slam in: drops from above, overshoots, settles. Quick exit.
  const s = spring({ frame: local, fps, config: { damping: 11, stiffness: 240, mass: 0.7 } });
  const exitLocal = endFrame === undefined ? -1 : frame - endFrame;
  const exit = exitLocal < 0 ? 0 : interpolate(exitLocal, [0, 7], [0, 1], { extrapolateRight: "clamp" });
  if (exit >= 1) return null;
  const scale = interpolate(s, [0, 1], [1.75, 1]) * (1 - 0.12 * exit);
  const translateY = interpolate(s, [0, 1], [-110, 0]) - 60 * exit;
  const rotate = interpolate(s, [0, 1], [-7, 0]);
  const opacity = interpolate(local, [0, 3], [0, 1], { extrapolateRight: "clamp" }) * (1 - exit);

  const isAlert = variant === "alert";
  const bg = isAlert ? palette.card_alert_bg : palette.card_bg;
  const fg = isAlert ? palette.card_alert_text : palette.card_text;
  const bar = variant === "title" ? palette.gold : variant === "stat" ? palette.pair_b : palette.card_alert_text;
  const ink = look.outline_color;

  return (
    <div
      style={{
        position: "absolute",
        top: top ?? Math.round(height * (safe.top_zone[0] + 0.025)),
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          transform: `translateY(${translateY}px) rotate(${rotate}deg) scale(${scale})`,
          transformOrigin: "50% 0%",
          opacity,
          display: "flex",
          alignItems: "stretch",
          background: bg,
          color: fg,
          border: `6px solid ${ink}`,
          borderRadius: 22,
          boxShadow: `12px 12px 0 ${ink}`,
          overflow: "hidden",
          maxWidth: width - 2 * sideMargin,
        }}
      >
        <div style={{ width: 28, background: bar, borderRight: `6px solid ${ink}`, flex: "none" }} />
        <div style={{ padding: "26px 44px 28px 40px", fontFamily: family, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
          <div style={{ fontSize: bigSize, lineHeight: 1.05 }}>{big}</div>
          {sub ? <div style={{ fontSize: subSize, lineHeight: 1.15, marginTop: 10, opacity: 0.9 }}>{sub}</div> : null}
        </div>
      </div>
    </div>
  );
};
