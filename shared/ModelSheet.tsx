// <ModelSheet>: one part (or a few) of a subject, isolated, centred and framed to fill a square-ish frame on the series backdrop.
// Used for asset reviews (scripts/model-sheet.ts renders a grid of these). Generic: the series passes `renderSubject`, which draws
// its subject with the Focus props given here (every other part hidden, the chosen ones solid / ghost / highlighted).
//
// Framing: the part is drawn once at a default camera, a <Measure> child reads the world bounding box of the groups named after
// the part ids (FocusPart sets `name={id}`), then fitOrbit frames the 8 box corners. The Remotion render waits (delayRender).
import React, { useCallback, useLayoutEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BibleProvider, backdropCss, type Bible } from "./bible";
import { BackdropGrain } from "./Stage";
import { fitOrbit, orbitPose, type PixelRect, type Vec3 } from "./camera";
import type { FocusProviderProps, FocusStates } from "./focus";
import { Scene3D } from "./Scene3D";

export type SheetView = "side" | "three_quarter" | "closeup" | "rear" | "pins" | "front" | "top";
export type SheetMode = "solid" | "ghost" | "highlight";

/** Camera per view: side = straight onto the drive side; three_quarter = the Hero angle; closeup = steeper angle, tighter fill. */
const VIEWS: Record<SheetView, { azimuth: number; elevation: number; fill: number }> = {
  side: { azimuth: 0, elevation: 0, fill: 0.84 },
  three_quarter: { azimuth: -38, elevation: 14, fill: 0.84 },
  closeup: { azimuth: -62, elevation: 28, fill: 0.97 },
  /** From straight behind the bike (derailleur parallelograms are drawn from here in every manual). */
  rear: { azimuth: -95, elevation: 10, fill: 0.9 },
  /** Along the slanted pivot pins of the rear derailleur (from behind, below, drive side): the parallelogram face-on. */
  pins: { azimuth: -58, elevation: -38, fill: 0.9 },
  /** From the front, a little to the drive side: sideways (inward/outward) motion reads as sideways on screen. */
  front: { azimuth: 75, elevation: 15, fill: 0.9 },
  /** From above, drive side at the bottom: the chain line (how straight the chain runs between ring and cog) reads as an angle. */
  top: { azimuth: 0, elevation: 88, fill: 0.97 },
};

export type SheetFocus = Pick<FocusProviderProps, "states" | "highlight">;

export interface ModelSheetProps {
  /** One part id, or several joined with "," (an assembly, e.g. "tire_front,rim_front,spokes_front,hub_front"). */
  partId: string;
  view: SheetView;
  mode: SheetMode;
  /** Optional: ids (joined with ",") the camera frames, when the shown parts reach further than the subject (e.g. the whole chain around a derailleur). Default: all shown ids. */
  frame?: string;
  /** Draw the subject with these Focus props (all other parts hidden). */
  renderSubject: (focus: SheetFocus) => React.ReactNode;
  bible: Bible;
}

/** Smallest framed box (world units; 1 unit = 100 mm): see `onBox`. */
const MIN_SPAN = 0.22;

const Measure: React.FC<{ names: string[]; onBox: (b: THREE.Box3) => void }> = ({ names, onBox }) => {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    scene.traverse((o) => {
      // only the outermost group of each name (inner groups of the same part would add nothing)
      if (names.includes(o.name)) box.union(new THREE.Box3().setFromObject(o));
    });
    if (!box.isEmpty()) onBox(box);
    else cancelRender(new Error(`ModelSheet: nothing measured for ${names.join(",")}`));
  }, [scene, names, onBox]);
  return null;
};

export const ModelSheet: React.FC<ModelSheetProps> = ({ partId, view, mode, renderSubject, bible: base, frame }) => {
  const { width, height } = useVideoConfig();
  const [handle] = useState(() => delayRender("ModelSheet measure"));
  const [box, setBox] = useState<THREE.Box3 | null>(null);
  const names = React.useMemo(() => partId.split(",").map((s) => s.trim()), [partId]);
  const frameNames = React.useMemo(() => (frame ? frame.split(",").map((s) => s.trim()) : names), [frame, names]);
  // Full-frame stage (no caption zones) so the ghost window covers the whole square.
  // The sheet camera sits close to the part (often < ghost.near_fade[1] world units): with the video's near-camera fade the Ghost column would be empty.
  const bible = React.useMemo<Bible>(
    () => ({ ...base, safe_zones: { ...base.safe_zones, side_margin: 0.03, stage_zone: [0.03, 0.97] }, ghost: { ...base.ghost, near_fade: undefined } }),
    [base],
  );
  const onBox = useCallback(
    (b: THREE.Box3) => {
      setBox((prev) => {
        if (prev) return prev;
        // The camera's near plane is 0.5 world units: a tiny part (a few mm) would be framed from inside it and drawn half-clipped. Pad such a box.
        const span = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
        if (span < MIN_SPAN) b = b.clone().expandByScalar((MIN_SPAN - span) / 2);
        // wait one more frame so the re-fitted camera is what gets captured
        setTimeout(() => continueRender(handle), 50);
        return b;
      });
    },
    [handle],
  );

  const states: FocusStates = { "*": "hidden" };
  for (const n of names) states[n] = mode === "ghost" ? "ghost" : "solid";
  const focus: SheetFocus = { states, highlight: mode === "highlight" ? names : undefined };

  const v = VIEWS[view];
  const rect: PixelRect = { x0: 0, y0: 0, x1: width, y1: height };
  let pose = orbitPose({ target: [0, 0, 0], azimuth: v.azimuth, elevation: v.elevation, distance: 30, fov: 24 });
  if (box) {
    const pts: Vec3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push([x, y, z]);
    pose = orbitPose(fitOrbit({ points: pts, azimuth: v.azimuth, elevation: v.elevation, fov: 24, rect, width, height, fill: v.fill }));
  }
  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        <Scene3D width={width} height={height} pose={pose} shadowExtent={10} lightTarget={box ? [box.getCenter(new THREE.Vector3()).x, 0, 0] : [0, 0, 0]}>
          {renderSubject(focus)}
          <Measure names={frameNames} onBox={onBox} />
        </Scene3D>
      </AbsoluteFill>
    </BibleProvider>
  );
};
