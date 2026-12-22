// Cockpit and seating: headset, stem (black), drop handlebar with black tape, brake/shift levers (black hoods),
// saddle (black), seatpost (silver). Parts: headset, stem, handlebar, brake_lever_left/right, saddle, seatpost.
import React from "react";
import * as THREE from "three";
import { ToonMesh, useBible } from "../../../../shared";
import { BikePart } from "./BikePart";
import { BAR_CLAMP, BAR_WIDTH, HEAD_T_BOTTOM, HEAD_T_TOP, MM, SADDLE_T, STEM_T, seatPoint, steerPoint, type P2 } from "./dims";
import { box, cylZ, extrude, merge, roundBox, slot, smooth, smoothShape, sweep, tube, world, type V3 } from "./geom";
import { useGeometry } from "./hooks";

const v3 = (p: P2, z = 0): V3 => [p[0], p[1], z];

// --- headset ----------------------------------------------------------------------------------------------------
const headsetGeometry = () =>
  merge([
    tube(v3(steerPoint(HEAD_T_BOTTOM - 8)), v3(steerPoint(HEAD_T_BOTTOM + 1)), 27.5, 27.5, 28), // lower cup
    tube(v3(steerPoint(HEAD_T_TOP - 1)), v3(steerPoint(HEAD_T_TOP + 10)), 27.5, 27.5, 28), // upper cup
    tube(v3(steerPoint(HEAD_T_TOP + 10)), v3(steerPoint(STEM_T - 21)), 19, 19, 24), // spacers
    tube(v3(steerPoint(STEM_T + 21)), v3(steerPoint(STEM_T + 27)), 21, 21, 24), // top cap
    tube(v3(steerPoint(STEM_T + 27)), v3(steerPoint(STEM_T + 30)), 7, 7, 12), // cap bolt
  ]);

// --- stem -------------------------------------------------------------------------------------------------------
const stemGeometry = () => {
  const s = steerPoint(STEM_T);
  return merge([
    tube(v3(steerPoint(STEM_T - 21)), v3(steerPoint(STEM_T + 21)), 24, 24, 28),
    tube(v3(s), v3(BAR_CLAMP), 17.5, 15, 20),
    cylZ(BAR_CLAMP[0], BAR_CLAMP[1], -22, 22, 24, 28),
    roundBox([BAR_CLAMP[0] + 18, BAR_CLAMP[1], 0], [9, 40, 44], 3, 0, 2),
  ]);
};

// --- handlebar (drop bar, 420 mm wide, ~125 mm drop, ~80 mm reach) ---------------------------------------------------
const BAR_R = 13.2;
const CORNER = 22;
const DROP_R = 58;
const HALF = BAR_WIDTH / 2;

/** Bar centre-line points for one side (side = +1 / -1), in the bike frame. */
const barPath = (side: 1 | -1): V3[] => {
  const [cx, cy] = BAR_CLAMP;
  const pts: V3[] = [];
  const zt = HALF - CORNER;
  pts.push([cx, cy, 0], [cx, cy, zt * 0.35 * side], [cx, cy, zt * 0.7 * side], [cx, cy, zt * side]);
  // corner: from heading +z to heading +x, radius CORNER, in plan view
  for (let i = 1; i <= 5; i++) {
    const phi = Math.PI - (i / 5) * (Math.PI / 2);
    pts.push([cx + CORNER + CORNER * Math.cos(phi), cy, side * (zt + CORNER * Math.sin(phi))]);
  }
  // drop: semicircle in the XY plane (front view of the bar: looks like a hook)
  const ccx = cx + CORNER;
  const ccy = cy - DROP_R;
  for (let i = 1; i <= 14; i++) {
    const psi = Math.PI / 2 - (i / 14) * Math.PI;
    pts.push([ccx + DROP_R * Math.cos(psi), ccy + DROP_R * Math.sin(psi), side * HALF]);
  }
  // drop end: back toward the rider, tilted slightly down
  const bottom: V3 = [ccx, ccy - DROP_R, side * HALF];
  const ang = (7 * Math.PI) / 180;
  pts.push([bottom[0] - 28, bottom[1] - 28 * Math.tan(ang), bottom[2]], [bottom[0] - 58, bottom[1] - 58 * Math.tan(ang), bottom[2]]);
  return pts;
};

const handlebarGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1] as const) {
    parts.push(sweep(barPath(side), BAR_R, { radial: 14, samples: 150 }));
  }
  parts.push(cylZ(BAR_CLAMP[0], BAR_CLAMP[1], -34, 34, 15.9, 24));
  return merge(parts);
};

// --- brake/shift levers -----------------------------------------------------------------------------------------
const HOOD_Z = HALF - 2;
const hoodGeometry = (side: 1 | -1) => {
  const [cx, cy] = BAR_CLAMP;
  const o: P2 = [cx + CORNER, cy];
  const outline: P2[] = (
    [
      [-24, -16],
      [-26, 6],
      [-14, 26],
      [14, 36],
      [48, 38],
      [76, 22],
      [90, -2],
      [88, -24],
      [68, -34],
      [36, -30],
      [8, -22],
      [-10, -18],
    ] as P2[]
  ).map(([x, y]) => [o[0] + x, o[1] + y]);
  const z0 = side * HOOD_Z;
  const g = extrude(smoothShape(outline, 80), z0 - 19, z0 + 19, 5);
  return smooth(g);
};

const bladeGeometry = (side: 1 | -1) => {
  const [cx, cy] = BAR_CLAMP;
  const o: P2 = [cx + CORNER, cy];
  const path: P2[] = [
    [84, -28],
    [101, -56],
    [102, -90],
    [90, -118],
  ].map(([x, y]) => [o[0] + x, o[1] + y] as P2);
  const z0 = side * HOOD_Z;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < path.length - 1; i++) parts.push(slot(path[i], path[i + 1], 4.5, z0 - 9, z0 + 9));
  return merge(parts);
};

/**
 * Generic two-lever road brake/shift lever (Ep03, right side only; no brand shape cues).
 *  - The long silver brake lever blade also swings INWARD, toward the bike's centreline: cable pulled, bigger cog (`shifterPull`).
 *  - A short black lever right behind it (`shifter_right`) pushes inward on its own pin: cable let go, smaller cog (`shifterRelease`).
 * The short lever hangs from a silver fore-aft pin near the top of the blade, so the blade's shift swing carries it; braking does not move it.
 */
const shifterGeometry = (side: 1 | -1) => {
  const [cx, cy] = BAR_CLAMP;
  const o: P2 = [cx + CORNER, cy];
  const path: P2[] = [
    [70, -34],
    [80, -55],
    [83, -71],
    [82, -85],
  ].map(([x, y]) => [o[0] + x, o[1] + y] as P2);
  const z0 = side * HOOD_Z;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < path.length - 1; i++) parts.push(slot(path[i], path[i + 1], 3.8, z0 - 5, z0 + 5));
  return merge(parts);
};
/** Height of the short lever's pin (bike frame, mm). */
const PADDLE_PIN_Y = BAR_CLAMP[1] - 37;
const shifterPin = (side: 1 | -1) => {
  const x = BAR_CLAMP[0] + CORNER;
  return tube([x + 68, PADDLE_PIN_Y, side * HOOD_Z], [x + 87, PADDLE_PIN_Y, side * HOOD_Z], 2.6, 2.6, 14);
};

/** Inward swings (rad) at full travel: the brake lever blade (bigger cog) and the short lever behind it (smaller cog). */
const BLADE_SHIFT = 0.38;
const PADDLE_PUSH = 0.35;

/** Swing about a fore-aft (x-parallel) axis at height `y` (mm) on the right hood. Positive angle: the lower end moves inward (towards z = 0). */
const InwardSwing: React.FC<{ y: number; angle: number; children: React.ReactNode }> = ({ y, angle, children }) => (
  <group position={[0, y * MM, HOOD_Z * MM]} rotation={[angle, 0, 0]}>
    <group position={[0, -y * MM, -HOOD_Z * MM]}>{children}</group>
  </group>
);

/** Where each brake cable leaves its lever (bike frame, mm): nose of the hood on the outer side. */
export const hoodCableExit = (side: 1 | -1): V3 => [BAR_CLAMP[0] + CORNER + 28, BAR_CLAMP[1] + 38, side * (HOOD_Z - 10)];

// --- saddle + seatpost ------------------------------------------------------------------------------------------
export const SADDLE_CLAMP = seatPoint(SADDLE_T);
const SADDLE_X = SADDLE_CLAMP[0] + 5;
const SADDLE_Y = SADDLE_CLAMP[1] + 4;
const SADDLE_THICK = 34;

const saddleGeometry = () => {
  const outline: P2[] = [
    [-140, 0],
    [-132, -46],
    [-100, -68],
    [-40, -60],
    [30, -37],
    [100, -25],
    [140, -15],
    [147, 0],
    [140, 15],
    [100, 25],
    [30, 37],
    [-40, 60],
    [-100, 68],
    [-132, 46],
  ];
  const shape = smoothShape(outline, 96);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: SADDLE_THICK - 18,
    bevelEnabled: true,
    bevelThickness: 9,
    bevelSize: 9,
    bevelSegments: 4,
    curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2); // shape (x, y) -> world (x, -, -y), extrusion up
  g.translate(0, 9, 0);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nose = Math.max(0, x - 15) / 130;
    const tail = Math.max(0, -x - 70) / 70;
    pos.setY(i, y - 24 * nose * nose + 8 * tail * tail);
  }
  g.translate(SADDLE_X, SADDLE_Y, 0);
  return smooth(world(g));
};

const railsGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    parts.push(
      sweep(
        [
          [SADDLE_X - 85, SADDLE_Y + 2, 26 * s],
          [SADDLE_X - 60, SADDLE_Y - 8, 22 * s],
          [SADDLE_X + 40, SADDLE_Y - 8, 18 * s],
          [SADDLE_X + 100, SADDLE_Y - 1, 9 * s],
        ],
        3.3,
        { radial: 8, samples: 24 },
      ),
    );
  }
  return merge(parts);
};

const seatpostGeometry = () =>
  merge([
    tube(v3(seatPoint(530)), v3(seatPoint(SADDLE_T - 8)), 13.6, 13.6, 24),
    tube(v3(seatPoint(535)), v3(seatPoint(548)), 19.5, 19.5, 28), // seat binder collar
    cylZ(SADDLE_CLAMP[0], SADDLE_CLAMP[1], -16, 16, 8, 18), // saddle clamp
    box([SADDLE_CLAMP[0], SADDLE_CLAMP[1] - 5, 0], [26, 7, 30]),
  ]);

/** Pivot of the brake lever blades (bike frame, mm): where the blade meets the hood. */
const BLADE_PIVOT: P2 = [BAR_CLAMP[0] + CORNER + 84, BAR_CLAMP[1] - 28];
/** Blade swing (rad) of a fully pulled lever. */
const BLADE_PULL = 0.42;

export interface CockpitProps {
  /** 0..1: how far the brake levers are pulled. */
  lever?: number;
  /** Ep03: make the right lever a brake/shift lever and draw the short lever behind the blade (`shifter_right`). Default false: nothing extra is drawn (Ep01/Ep02 unchanged). */
  shifter?: boolean;
  /** Ep03: 0..1 how far the right brake lever is swung inward = cable pulled, bigger cog (needs `shifter`). Default 0 = at rest. */
  shifterPull?: number;
  /** Ep03: 0..1 how far the short lever behind it is pushed inward = cable let go, smaller cog (needs `shifter`). Default 0 = at rest. */
  shifterRelease?: number;
}

export const Cockpit: React.FC<CockpitProps> = ({ lever = 0, shifter = false, shifterPull = 0, shifterRelease = 0 }) => {
  const { materials } = useBible();
  const headset = useGeometry(headsetGeometry);
  const stem = useGeometry(stemGeometry);
  const bar = useGeometry(handlebarGeometry);
  const hoodR = useGeometry(() => hoodGeometry(1));
  const hoodL = useGeometry(() => hoodGeometry(-1));
  const bladeR = useGeometry(() => bladeGeometry(1));
  const bladeL = useGeometry(() => bladeGeometry(-1));
  const paddle = useGeometry(() => shifterGeometry(1));
  const paddlePin = useGeometry(() => shifterPin(1));
  // the right blade with its brake swing; with `shifter` it sits inside the inward shift swing
  const brakeBladeR = (
    <group position={[BLADE_PIVOT[0] * MM, BLADE_PIVOT[1] * MM, 0]} rotation={[0, 0, -lever * BLADE_PULL]}>
      <group position={[-BLADE_PIVOT[0] * MM, -BLADE_PIVOT[1] * MM, 0]}>
        <ToonMesh geometry={bladeR} color={materials.polished_silver} metal={1} outline={0.016} />
      </group>
    </group>
  );
  return (
    <>
      <BikePart id="headset">
        <ToonMesh geometry={headset} color={materials.alloy_silver} metal={1} />
      </BikePart>
      <BikePart id="stem">
        <ToonMesh geometry={stem} color={materials.anodized_black} />
      </BikePart>
      <BikePart id="handlebar">
        <ToonMesh geometry={bar} color={materials.bar_tape} />
      </BikePart>
      <BikePart id="brake_lever_right">
        <ToonMesh geometry={hoodR} color={materials.rubber_black} />
        {shifter ? (
          <InwardSwing y={BLADE_PIVOT[1]} angle={shifterPull * BLADE_SHIFT}>
            {brakeBladeR}
          </InwardSwing>
        ) : (
          brakeBladeR
        )}
      </BikePart>
      {shifter ? (
        <BikePart id="shifter_right">
          <InwardSwing y={BLADE_PIVOT[1]} angle={shifterPull * BLADE_SHIFT}>
            <InwardSwing y={PADDLE_PIN_Y} angle={shifterRelease * PADDLE_PUSH}>
              <ToonMesh geometry={paddle} color={materials.anodized_black} outline={0.014} />
              <ToonMesh geometry={paddlePin} color={materials.polished_silver} metal={1} outline={0.01} highlightHull={false} />
            </InwardSwing>
          </InwardSwing>
        </BikePart>
      ) : null}
      <BikePart id="brake_lever_left">
        <ToonMesh geometry={hoodL} color={materials.rubber_black} />
        <group position={[BLADE_PIVOT[0] * MM, BLADE_PIVOT[1] * MM, 0]} rotation={[0, 0, -lever * BLADE_PULL]}>
          <group position={[-BLADE_PIVOT[0] * MM, -BLADE_PIVOT[1] * MM, 0]}>
            <ToonMesh geometry={bladeL} color={materials.polished_silver} metal={1} outline={0.016} />
          </group>
        </group>
      </BikePart>
    </>
  );
};

export const Seating: React.FC = () => {
  const { materials } = useBible();
  const saddle = useGeometry(saddleGeometry);
  const rails = useGeometry(railsGeometry);
  const post = useGeometry(seatpostGeometry);
  return (
    <>
      <BikePart id="saddle">
        <ToonMesh geometry={saddle} color={materials.saddle_black} />
        <ToonMesh geometry={rails} color={materials.steel_dark} metal={0.8} outline={0.012} />
      </BikePart>
      <BikePart id="seatpost">
        <ToonMesh geometry={post} color={materials.alloy_silver} metal={1} />
      </BikePart>
    </>
  );
};

