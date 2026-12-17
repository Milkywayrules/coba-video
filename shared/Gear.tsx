import React, { useEffect, useMemo } from "react";
import { createGearGeometry, type GearOptions } from "./gear";
import { ToonMesh, type ToonMeshProps } from "./toon";

export interface GearProps extends GearOptions, Omit<ToonMeshProps, "geometry"> {
  /** Rotation about +Z in radians (valleys sit at rotation + k * 2pi/teeth). */
  angle?: number;
}

/** Toon-shaded, outlined sprocket. Geometry is rebuilt only when the gear options change. */
export const Gear: React.FC<GearProps> = ({ teeth, thicknessMm, pockets, holes, angle = 0, rotation, ...meshProps }) => {
  const geometry = useMemo(
    () => createGearGeometry({ teeth, thicknessMm, pockets, holes }),
    [teeth, thicknessMm, pockets, holes],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <ToonMesh geometry={geometry} rotation={rotation ?? [0, 0, angle]} extrusionAxis="z" {...meshProps} />;
};
