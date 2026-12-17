// Pure layout rules of a Callout (no React, so scripts can use them): where the tag sits, and whether the part it points at is on screen.
// Shared by <Callout> (shared/Callout.tsx), the episode (a callout is only drawn while its anchor is inside the stage zone) and the review report
// (scripts/choreo-report.ts: callouts whose anchor is off-screen, tags that overlap).

export interface CalloutSafe {
  stage_zone: [number, number];
  side_margin: number;
}

export interface TagSize {
  w: number;
  h: number;
}

/** Distance (px) inside the stage zone over which a callout fades out when its anchor leaves it. */
export const ANCHOR_FADE_PX = 48;

/** Tag box (px) around `label` when the text is `textW` px wide: padding and border follow the font size (see <Callout>). */
export const calloutTagBox = (textW: number, fontPx: number): TagSize => {
  const border = Math.max(5, Math.round(fontPx * 0.08));
  const padX = Math.round(fontPx * 0.4);
  const padTop = Math.round(fontPx * 0.16);
  const padBottom = Math.round(fontPx * 0.2);
  return { w: textW + 2 * padX + 2 * border, h: fontPx + padTop + padBottom + 2 * border };
};

/** Rough text width (px) of an uppercase Chakra Petch Bold label, for scripts that cannot measure the font (the component measures for real). */
export const estimateLabelWidth = (label: string, fontPx: number): number => label.toUpperCase().length * fontPx * 0.66;

/** Centre of the tag: `anchor + offset`, kept inside the side margins and the stage zone (shadow 7 px extra to the bottom right). */
export const calloutTagCentre = (anchor: [number, number], offset: [number, number], tag: TagSize, width: number, height: number, safe: CalloutSafe): [number, number] => {
  const m = safe.side_margin * width;
  const tx = Math.min(width - m - tag.w / 2 - 8, Math.max(m + tag.w / 2, anchor[0] + offset[0]));
  const ty = Math.min(safe.stage_zone[1] * height - tag.h / 2 - 8, Math.max(safe.stage_zone[0] * height + tag.h / 2, anchor[1] + offset[1]));
  return [tx, ty];
};

/** 1 while the anchor is well inside the stage zone (side margins x stage zone), fading to 0 at its edge and beyond: a callout never points at a part that is out of frame. */
export const anchorStageFade = (anchor: [number, number], width: number, height: number, safe: CalloutSafe): number => {
  const x0 = safe.side_margin * width;
  const x1 = width - x0;
  const y0 = safe.stage_zone[0] * height;
  const y1 = safe.stage_zone[1] * height;
  const d = Math.min(anchor[0] - x0, x1 - anchor[0], anchor[1] - y0, y1 - anchor[1]);
  return Math.min(1, Math.max(0, d / ANCHOR_FADE_PX));
};

export interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** Do two tag boxes overlap (a few px of air counts as overlap)? */
export const boxesOverlap = (a: Box, b: Box, air = 6): boolean => Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + air && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + air;
