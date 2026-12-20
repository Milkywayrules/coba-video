import React, { createContext, useContext } from "react";
import { FocusPart, registerPartIds } from "../../../../shared";
import { HW_PART_IDS, PART_IDS_ALL, PART_TAGS, type PartId } from "./parts";

// Debug id pass: give every part id a well-separated flat color (see shared/focus.tsx).
registerPartIds([...PART_IDS_ALL, ...HW_PART_IDS]);

/** Offset (world units, bike frame) and uniform scale of a part, driven per frame by the scene (drop-ins, inflating wheel...). */
export interface PartMotion {
  dx?: number;
  dy?: number;
  dz?: number;
  scale?: number;
}
/** Keys: a part id, a group ("frame", "wheel_front") or "*". Most specific first, like Focus states. */
export type BikeMotion = Record<string, PartMotion>;

const MotionContext = createContext<BikeMotion>({});
export const BikeMotionProvider = MotionContext.Provider;

export const resolveMotion = (motion: BikeMotion, id: string, tags: readonly string[] = []): PartMotion | undefined => {
  const direct = motion[id];
  if (direct) return direct;
  for (const t of tags) if (motion[t]) return motion[t];
  return motion["*"];
};

/**
 * FocusPart for a reference-bike part: tags (groups) come from the registry in parts.ts, motion from the Bike's `motion` prop.
 * `motion={false}` for parts that sit inside a group which applies the motion itself (the wheels).
 */
export const BikePart: React.FC<{ id: PartId; motion?: boolean; children?: React.ReactNode }> = ({ id, motion = true, children }) => {
  const m = useContext(MotionContext);
  const mo = motion ? resolveMotion(m, id, PART_TAGS[id]) : undefined;
  // ALWAYS pass explicit values. R3F does not reset `position`/`scale` when a prop goes from a value to `undefined`: the part
  // would keep the last animated offset (a stale drop-in bounce) and, with parallel render tabs that each saw different frames,
  // the same frame would render differently per tab. That was the "wobbling frame / cog / derailleur / pads" in the first draft.
  return (
    <FocusPart id={id} tags={PART_TAGS[id]} position={[mo?.dx ?? 0, mo?.dy ?? 0, mo?.dz ?? 0]} scale={mo?.scale ?? 1}>
      {children}
    </FocusPart>
  );
};

/** Motion of a wheel group ("wheel_front" / "wheel_rear"). */
export const useWheelMotion = (side: "front" | "rear"): PartMotion | undefined => {
  const m = useContext(MotionContext);
  return resolveMotion(m, `wheel_${side}`, ["wheels"]);
};
