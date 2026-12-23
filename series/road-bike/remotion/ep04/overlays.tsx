// Ep04 2D overlays (DOM/SVG, over the 3D scene). Styles follow the bible `overlays` / `palette`; nothing here invents a colour or a font.
import React from "react";
import { useVideoConfig } from "remotion";
import { fontFamily, useBible, useFontsReady } from "../../../../shared";
import { CASSETTE, RING_BIG, RING_SMALL } from "../bike/dims";

/** Wheel circumference the episode says out loud ("about two point one metres"; canon). */
export const WHEEL_M = 2.1;
/** Metres one pedal turn moves the bike in ring x cog (the episode's "development"). */
export const metresPerTurn = (ring: number, cog: number): number => (ring / cog) * WHEEL_M;

export type Gear = readonly [ring: number, cog: number];
/** All 22 gears of the reference bike, small ring first, easiest first. */
export const ALL_GEARS: Gear[] = [RING_SMALL, RING_BIG].flatMap((ring) => [...CASSETTE].reverse().map((cog): Gear => [ring, cog]));

/** Scale of the ladder (m per pedal turn). */
const AXIS = { min: 2, max: 10 };

export interface GearLadderProps {
  /** Whole plate fade, 0..1. */
  alpha: number;
  /** Dots sliding onto the scale, 0..1 (staggered from the easiest gear to the hardest; 1 = all in place). */
  reveal: number;
  /** Gears drawn big with a label and joined by a bracket (the near twins). `litK` 0..1 = how lit. */
  lit?: Gear[];
  litK?: number;
  /** Per lit gear (same order as `lit`): overrides `litK`, so the twins can light one after the other. */
  litKs?: number[];
  /** Dim the other chainring's row by `k` while the narration talks about this one. */
  focusRow?: { ring: number; k: number };
  /** One gear shown as "you are here" (the payoff ride), drawn big without a label. */
  current?: Gear;
  /** Plate box on screen (px). The plate scales its type and dots from `width` (950 = full width, ~460 = corner). */
  left: number;
  top: number;
  width: number;
}

/**
 * The gear ladder (bible `overlays.gear_ladder`): a spec-tag plate with one scale in metres per pedal turn and one row of dots per chainring,
 * big ring (pair_a) above, small ring (pair_b) below, so the overlap of the two rows reads at a glance. Lit gears grow, get their "34×13" label
 * and a bracket joins them across the rows.
 */
export const GearLadder: React.FC<GearLadderProps> = ({ alpha, reveal, lit = [], litK: litAll = 0, litKs, focusRow, current, left, top, width }) => {
  const { palette, look, typography } = useBible();
  const fontsReady = useFontsReady();
  if (alpha < 0.02 || !fontsReady) return null;
  const k = width / 950;
  const ink = look.outline_color;
  const family = fontFamily(typography.cards);
  const pad = 46 * k;
  const axisW = width - 2 * pad - 70 * k; // room for the row labels on the left
  const x0 = pad + 70 * k;
  const xOf = (m: number) => x0 + ((m - AXIS.min) / (AXIS.max - AXIS.min)) * axisW;
  const H = 390 * k;
  const yRow = { [RING_BIG]: 150 * k, [RING_SMALL]: 232 * k } as Record<number, number>;
  const yAxis = 318 * k;
  const r = 13 * k;
  const same = (a: Gear, b: Gear) => a[0] === b[0] && a[1] === b[1];
  const litOf = (g: Gear): number => {
    const i = lit.findIndex((l) => same(l, g));
    return i < 0 ? 0 : (litKs?.[i] ?? litAll);
  };
  const isLit = (g: Gear) => litOf(g) > 0.02;
  /** The strongest lit gear (dims the rest) and the weakest (the bracket waits for both twins). */
  const litK = lit.length ? Math.max(...lit.map(litOf)) : 0;
  const bracketK = lit.length ? Math.min(...lit.map(litOf)) : 0;
  const rowDim = (ring: number): number => (focusRow && focusRow.ring !== ring ? 1 - 0.6 * focusRow.k : 1);
  const order = ALL_GEARS.map((g) => g).sort((a, b) => metresPerTurn(...a) - metresPerTurn(...b));
  const n = order.length;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const ease = (v: number) => 1 - (1 - v) ** 3;
  // each dot drops onto its spot over 40 % of the reveal, staggered by its place on the scale (easiest first)
  const slide = (g: Gear) => ease(clamp((reveal - (order.findIndex((o) => same(o, g)) / n) * 0.6) / 0.4));
  // the range each ring covers: a soft track behind its row, drawn as the row fills (so the overlap reads as two bars that share a stretch)
  const span = (ring: number) => [metresPerTurn(ring, CASSETTE[CASSETTE.length - 1]), metresPerTurn(ring, CASSETTE[0])] as const;
  const trackK = ease(clamp(reveal / 0.8));
  const litPts = lit.map((g) => [xOf(metresPerTurn(...g)), yRow[g[0]]] as const);
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        height: H,
        opacity: alpha,
        background: palette.card_bg,
        border: `${Math.max(3, 6 * k)}px solid ${ink}`,
        borderRadius: 22 * k,
        boxShadow: `${10 * k}px ${10 * k}px 0 ${ink}`,
        boxSizing: "border-box",
        fontFamily: family,
        fontWeight: 700,
        color: palette.card_text,
        pointerEvents: "none",
      }}
    >
      <div style={{ position: "absolute", left: pad, top: 26 * k, fontSize: 40 * k, letterSpacing: "0.04em", lineHeight: 1 }}>METRES PER PEDAL TURN</div>
      <svg width={width} height={H} style={{ position: "absolute", left: -Math.max(3, 6 * k), top: -Math.max(3, 6 * k), overflow: "visible" }}>
        {/* row labels: the chainring of each row */}
        {[RING_BIG, RING_SMALL].map((ring) => (
          <g key={ring} opacity={rowDim(ring)}>
            <circle cx={pad + 12 * k} cy={yRow[ring]} r={r * 0.9} fill={ring === RING_BIG ? palette.pair_a : palette.pair_b} stroke={ink} strokeWidth={4 * k} />
            <text x={pad + 34 * k} y={yRow[ring] + 13 * k} fontSize={Math.max(30, 36 * k)} fill={palette.card_text}>{ring}</text>
          </g>
        ))}
        {/* the range of each ring: a track in the row's colour, light, behind the dots */}
        {[RING_BIG, RING_SMALL].map((ring) => {
          const [a, b] = span(ring);
          const xa = xOf(a) - r * 1.6;
          const xb = xa + (xOf(b) + r * 1.6 - xa) * trackK;
          return <rect key={`t${ring}`} x={xa} y={yRow[ring] - r * 1.6} width={Math.max(0, xb - xa)} height={r * 3.2} rx={r * 1.6} fill={ring === RING_BIG ? palette.pair_a : palette.pair_b} opacity={0.22 * alpha * rowDim(ring)} />;
        })}
        {/* axis with a tick each metre, digits every 2 m */}
        <line x1={x0} y1={yAxis} x2={x0 + axisW} y2={yAxis} stroke={palette.card_text} strokeWidth={4 * k} strokeLinecap="round" />
        {Array.from({ length: AXIS.max - AXIS.min + 1 }, (_, i) => AXIS.min + i).map((m) => (
          <g key={m}>
            <line x1={xOf(m)} y1={yAxis - (m % 2 ? 8 : 14) * k} x2={xOf(m)} y2={yAxis} stroke={palette.card_text} strokeWidth={3 * k} />
            {m % 2 === 0 ? (
              <text x={xOf(m)} y={yAxis + 42 * k} fontSize={32 * k} textAnchor="middle" fill={palette.card_text}>{m === AXIS.max ? `${m} M` : m}</text>
            ) : null}
          </g>
        ))}
        {/* the bracket that joins the lit twins across the rows */}
        {litPts.length === 2 && bracketK > 0.02 ? (
          <line x1={litPts[0][0]} y1={litPts[0][1]} x2={litPts[1][0]} y2={litPts[1][1]} stroke={ink} strokeWidth={6 * k} strokeDasharray={`${10 * k} ${8 * k}`} opacity={bracketK} />
        ) : null}
        {ALL_GEARS.map((g) => {
          const s = slide(g);
          if (s <= 0) return null;
          const m = metresPerTurn(...g);
          const x = xOf(m);
          const dy = -(1 - s) * 40 * k;
          const big = litOf(g) + (current && same(current, g) ? 1 : 0);
          const rr = r * (1 + 0.55 * Math.min(1, big));
          const fill = g[0] === RING_BIG ? palette.pair_a : palette.pair_b;
          const dim = (lit.length && litK > 0.02 && !isLit(g) ? 1 - 0.55 * litK : 1) * rowDim(g[0]);
          return <circle key={`${g[0]}x${g[1]}`} cx={x} cy={yRow[g[0]] + dy} r={rr} fill={fill} stroke={ink} strokeWidth={4 * k} opacity={s * dim} />;
        })}
        {/* labels of the lit gears: big ring above its dot, small ring below its dot (the bracket runs between them) */}
        {lit.map((g) => {
          const x = xOf(metresPerTurn(...g));
          const above = g[0] === RING_BIG;
          return (
            <text key={`l${g[0]}x${g[1]}`} x={x} y={yRow[g[0]] + (above ? -34 * k : 52 * k)} fontSize={Math.max(30, 34 * k)} textAnchor="middle" fill={palette.card_text} opacity={litOf(g)}>
              {`${g[0]}×${g[1]}`}
            </text>
          );
        })}
      </svg>
    </div>
  );
};

/**
 * The link counter of `ratio` (bible `overlays.counter`): "N / 34" big in the top zone, white with the ink stroke, gold at the last one, a pop on every
 * increment; "LINKS" small under it.
 */
export const LinkCounter: React.FC<{ alpha: number; n: number; of: number; pop: number }> = ({ alpha, n, of, pop }) => {
  const { palette, look, typography, safe_zones: safe } = useBible();
  const fontsReady = useFontsReady();
  const { height } = useVideoConfig();
  if (alpha < 0.02 || !fontsReady) return null;
  const family = fontFamily(typography.cards);
  const done = n >= of;
  const style: React.CSSProperties = { fontFamily: family, fontWeight: 700, color: done ? palette.gold : "#FFFFFF", WebkitTextStroke: `12px ${look.outline_color}`, paintOrder: "stroke fill", lineHeight: 1, letterSpacing: "0.04em", whiteSpace: "nowrap" };
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: Math.round(height * safe.top_zone[0]), textAlign: "center", opacity: alpha, pointerEvents: "none" }}>
      <div style={{ ...style, fontSize: 190, transform: `scale(${1 + 0.08 * pop})`, fontVariantNumeric: "tabular-nums" }}>
        {n}
        <span style={{ fontSize: 90 }}>{` / ${of}`}</span>
      </div>
      <div style={{ ...style, fontSize: 56 }}>LINKS</div>
    </div>
  );
};

/** A number written next to a ruler mark (the counter style, small): card font, white with the ink stroke. */
export const RulerLabel: React.FC<{ at: [number, number]; text: string; alpha: number; size?: number }> = ({ at, text, alpha, size = 52 }) => {
  const { look, typography, safe_zones: safe } = useBible();
  const fontsReady = useFontsReady();
  const { width } = useVideoConfig();
  if (alpha < 0.02 || !fontsReady) return null;
  // kept inside the side margins
  const half = text.length * size * 0.34;
  const x = Math.min(width * (1 - safe.side_margin) - half, Math.max(width * safe.side_margin + half, at[0]));
  return (
    <div style={{ position: "absolute", left: x, top: at[1], transform: "translate(-50%, -50%)", opacity: alpha, fontFamily: fontFamily(typography.cards), fontWeight: 700, fontSize: size, color: "#FFFFFF", WebkitTextStroke: `10px ${look.outline_color}`, paintOrder: "stroke fill", lineHeight: 1, letterSpacing: "0.04em", whiteSpace: "nowrap", pointerEvents: "none" }}>
      {text}
    </div>
  );
};

/** A dimension bar of the `range` comparison: a flat bar in the gear's row colour (pair_b = small ring, pair_a = big ring) with the ink outline and end ticks. */
export const DimensionBar: React.FC<{ x0: number; x1: number; y: number; color: "pair_a" | "pair_b"; alpha: number }> = ({ x0, x1, y, color, alpha }) => {
  const { palette, look } = useBible();
  const { width, height } = useVideoConfig();
  if (alpha < 0.02 || x1 - x0 < 4) return null;
  const ink = look.outline_color;
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: alpha, pointerEvents: "none" }}>
      {[x0, x1].map((x, i) => (
        <line key={i} x1={x} y1={y - 26} x2={x} y2={y + 26} stroke={ink} strokeWidth={14} strokeLinecap="round" />
      ))}
      <rect x={x0} y={y - 13} width={x1 - x0} height={26} fill={palette[color]} stroke={ink} strokeWidth={6} rx={6} />
      {[x0, x1].map((x, i) => (
        <line key={i} x1={x} y1={y - 26} x2={x} y2={y + 26} stroke={palette.card_bg} strokeWidth={5} strokeLinecap="round" />
      ))}
    </svg>
  );
};

export interface ChainAngleProps {
  /** Screen points (px): the chain line at the cog end and at the ring end. */
  cog: [number, number];
  ring: [number, number];
  /** The frame centre line, screen points at both ends. */
  centre: [[number, number], [number, number]];
  /** The point at the ring end of the parallel to the centre line through the cog end. */
  parallel: [number, number];
  /** 0 = the steep (cross-chained) line in accent .. 1 = the straighter one in pair_b. */
  straight: number;
  alpha: number;
}

/**
 * The 2D angle mark of `overlap` (top view): the frame's centre line (thin, dashed), the chain's upper run (solid) and the angle between the two as a filled
 * wedge (its other edge is the centre line's direction carried to the cog end of the chain). Accent while the chain is steep, teal once it runs straighter. Projected from the
 * real 3D chain line, so the angle is the true one (3-6 degrees on this bike); no number is written.
 */
export const ChainAngle: React.FC<ChainAngleProps> = ({ cog, ring, centre, parallel, straight, alpha }) => {
  const { palette, look } = useBible();
  const { width, height } = useVideoConfig();
  if (alpha < 0.02) return null;
  const ink = look.outline_color;
  const color = straight > 0.5 ? palette.pair_b : palette.accent;
  const ext = 0.08;
  const past = (a: [number, number], b: [number, number]): [number, number] => [b[0] + (b[0] - a[0]) * ext, b[1] + (b[1] - a[1]) * ext];
  const ringX = past(cog, ring);
  const parX = past(cog, parallel);
  const line = (a: [number, number], b: [number, number], c: string, w: number, dash?: string) => (
    <>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={ink} strokeWidth={w + 7} strokeLinecap="round" strokeDasharray={dash} />
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" strokeDasharray={dash} />
    </>
  );
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: alpha, pointerEvents: "none" }}>
      <polygon points={`${cog[0]},${cog[1]} ${ringX[0]},${ringX[1]} ${parX[0]},${parX[1]}`} fill={color} opacity={0.55} stroke={color} strokeWidth={3} strokeLinejoin="round" />
      {line(centre[0], centre[1], palette.card_bg, 5, "26 18")}
      {line(cog, ringX, color, 8)}
    </svg>
  );
};
