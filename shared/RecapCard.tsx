// Recap card (bible `cards.recap`): a spec-tag checklist at the top of the frame, 3-5 items. The whole list is on screen from the moment the card slams in
// (the not-yet-landed items are dimmed and unchecked, so the full list stays readable until the beat ends); one item LANDS per phrase it names: its text
// goes full strength and a check mark in the palette `accent` pops into its box. Palette colours and the card font only.
// Pure function of the frame. The card is sized to fit inside the bible top zone (it never reaches the stage zone or the captions).
import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fitText } from "@remotion/layout-utils";
import { useBible } from "./bible";
import { fontFamily, useFontsReady } from "./fonts";

export interface RecapCardProps {
  /** The items, in order (3-5). Text as written on the card (uppercased by the style). */
  items: string[];
  /** Frame each item lands (the spoken word that names it); same length as `items`. */
  landFrames: number[];
  /** Frame the card slams in. */
  startFrame: number;
  /** Frame the card starts leaving (default: stays to the end). */
  endFrame?: number;
}

const FONT_MAX = 48;
const BOX_RATIO = 0.95; // check box side relative to the font size
const ROW_GAP = 7;

/** The check mark (drawn as a path, so it never depends on a font having a glyph for it). */
const Check: React.FC<{ size: number; color: string; ink: string; pop: number }> = ({ size, color, ink, pop }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", left: -9, top: -11, transform: `scale(${pop})`, transformOrigin: "50% 60%", overflow: "visible" }}>
    <path d="M4.5 12.8 L9.8 18 L19.5 5.8" fill="none" stroke={ink} strokeWidth={6.4} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4.5 12.8 L9.8 18 L19.5 5.8" fill="none" stroke={color} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const RecapCard: React.FC<RecapCardProps> = ({ items, landFrames, startFrame, endFrame }) => {
  const { palette, look, typography, safe_zones: safe } = useBible();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fontsReady = useFontsReady();
  const family = fontFamily(typography.cards);

  const sideMargin = Math.round(safe.side_margin * width);
  const barW = 28;
  const padL = 36;
  const padR = 40;
  const maxCardW = width - 2 * sideMargin;
  // one font size for every row: the widest item decides (box + gap + text fit between the side margins)
  const fontPx = useMemo(() => {
    if (!fontsReady) return 40;
    let px = FONT_MAX;
    const gap = Math.round(FONT_MAX * 0.5);
    for (const it of items) {
      const avail = maxCardW - 2 * 6 - barW - 6 - padL - padR - Math.round(px * BOX_RATIO) - gap;
      px = Math.min(px, fitText({ text: it, withinWidth: avail, fontFamily: family, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }).fontSize);
    }
    return Math.floor(px);
  }, [fontsReady, items, maxCardW, family]);

  const local = frame - startFrame;
  if (local < 0 || !fontsReady) return null;

  const rowH = Math.round(fontPx * 1.2);
  const box = Math.round(fontPx * BOX_RATIO);
  const gap = Math.round(fontPx * 0.5);
  const padV = 16;
  const cardH = items.length * rowH + (items.length - 1) * ROW_GAP + 2 * padV + 2 * 6;
  // centred in the top zone (the card never leaves it)
  const zoneTop = height * safe.top_zone[0];
  const zoneH = height * (safe.top_zone[1] - safe.top_zone[0]);
  const top = Math.round(zoneTop + Math.max(0, (zoneH - cardH) / 2));

  // slam in / quick exit: same motion as SpecTagCard
  const s = spring({ frame: local, fps, config: { damping: 11, stiffness: 240, mass: 0.7 } });
  const exitLocal = endFrame === undefined ? -1 : frame - endFrame;
  const exit = exitLocal < 0 ? 0 : interpolate(exitLocal, [0, 7], [0, 1], { extrapolateRight: "clamp" });
  if (exit >= 1) return null;
  const scale = interpolate(s, [0, 1], [1.75, 1]) * (1 - 0.12 * exit);
  const translateY = interpolate(s, [0, 1], [-110, 0]) - 60 * exit;
  const rotate = interpolate(s, [0, 1], [-7, 0]);
  const opacity = interpolate(local, [0, 3], [0, 1], { extrapolateRight: "clamp" }) * (1 - exit);
  const ink = look.outline_color;

  return (
    <div style={{ position: "absolute", top, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
      <div
        style={{
          transform: `translateY(${translateY}px) rotate(${rotate}deg) scale(${scale})`,
          transformOrigin: "50% 0%",
          opacity,
          display: "flex",
          alignItems: "stretch",
          background: palette.card_bg,
          color: palette.card_text,
          border: `6px solid ${ink}`,
          borderRadius: 22,
          boxShadow: `12px 12px 0 ${ink}`,
          overflow: "hidden",
          maxWidth: maxCardW,
        }}
      >
        <div style={{ width: barW, background: palette.pair_b, borderRight: `6px solid ${ink}`, flex: "none" }} />
        <div style={{ padding: `${padV}px ${padR}px ${padV}px ${padL}px`, fontFamily: family, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap", display: "flex", flexDirection: "column", gap: ROW_GAP }}>
          {items.map((it, i) => {
            const t = frame - (landFrames[i] ?? Infinity);
            const landed = t >= 0;
            // landing: the text goes full strength and the check mark springs in from nothing (small overshoot)
            const checkPop = landed ? spring({ frame: t, fps, config: { damping: 9, stiffness: 320, mass: 0.6 } }) : 0;
            const boxFill = landed ? "#FFFFFF" : "transparent";
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap, height: rowH }}>
                <div style={{ position: "relative", width: box, height: box, flex: "none", border: `4px solid ${ink}`, borderRadius: 8, background: boxFill, opacity: landed ? 1 : 0.45 }}>
                  {landed ? <Check size={box + 10} color={palette.accent} ink={ink} pop={checkPop} /> : null}
                </div>
                <div style={{ fontSize: fontPx, lineHeight: `${rowH}px`, opacity: landed ? 1 : 0.42 }}>{it}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
