// Ep04 2D overlays (DOM/SVG, over the 3D scene). Styles follow the bible `overlays` / `palette`; nothing here invents a colour or a font.
import React from "react";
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
export const GearLadder: React.FC<GearLadderProps> = ({ alpha, reveal, lit = [], litK = 0, current, left, top, width }) => {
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
  const isLit = (g: Gear) => lit.some((l) => same(l, g));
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
          <g key={ring}>
            <circle cx={pad + 12 * k} cy={yRow[ring]} r={r * 0.9} fill={ring === RING_BIG ? palette.pair_a : palette.pair_b} stroke={ink} strokeWidth={4 * k} />
            <text x={pad + 34 * k} y={yRow[ring] + 13 * k} fontSize={36 * k} fill={palette.card_text}>{ring}</text>
          </g>
        ))}
        {/* the range of each ring: a track in the row's colour, light, behind the dots */}
        {[RING_BIG, RING_SMALL].map((ring) => {
          const [a, b] = span(ring);
          const xa = xOf(a) - r * 1.6;
          const xb = xa + (xOf(b) + r * 1.6 - xa) * trackK;
          return <rect key={`t${ring}`} x={xa} y={yRow[ring] - r * 1.6} width={Math.max(0, xb - xa)} height={r * 3.2} rx={r * 1.6} fill={ring === RING_BIG ? palette.pair_a : palette.pair_b} opacity={0.22 * alpha} />;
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
        {litPts.length === 2 && litK > 0.02 ? (
          <line x1={litPts[0][0]} y1={litPts[0][1]} x2={litPts[1][0]} y2={litPts[1][1]} stroke={ink} strokeWidth={6 * k} strokeDasharray={`${10 * k} ${8 * k}`} opacity={litK} />
        ) : null}
        {ALL_GEARS.map((g) => {
          const s = slide(g);
          if (s <= 0) return null;
          const m = metresPerTurn(...g);
          const x = xOf(m);
          const dy = -(1 - s) * 40 * k;
          const big = (isLit(g) ? litK : 0) + (current && same(current, g) ? 1 : 0);
          const rr = r * (1 + 0.55 * Math.min(1, big));
          const fill = g[0] === RING_BIG ? palette.pair_a : palette.pair_b;
          const dim = lit.length && litK > 0.02 && !isLit(g) ? 1 - 0.55 * litK : 1;
          return <circle key={`${g[0]}x${g[1]}`} cx={x} cy={yRow[g[0]] + dy} r={rr} fill={fill} stroke={ink} strokeWidth={4 * k} opacity={s * dim} />;
        })}
        {/* labels of the lit gears: big ring above its dot, small ring below its dot (the bracket runs between them) */}
        {lit.map((g) => {
          const x = xOf(metresPerTurn(...g));
          const above = g[0] === RING_BIG;
          return (
            <text key={`l${g[0]}x${g[1]}`} x={x} y={yRow[g[0]] + (above ? -34 * k : 52 * k)} fontSize={34 * k} textAnchor="middle" fill={palette.card_text} opacity={litK}>
              {`${g[0]}×${g[1]}`}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
