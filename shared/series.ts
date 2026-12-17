import type React from "react";
import type { CalculateMetadataFunction } from "remotion";

/** What `series/<slug>/remotion/index.tsx` exports (as `compositions`) so src/Root.tsx can register it. */
export interface SeriesComposition {
  /** Remotion composition id: letters, digits and hyphens only, e.g. "RoadBike-GhostDemo". */
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: React.ComponentType<any>;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  defaultProps?: Record<string, unknown>;
  /** Remotion calculateMetadata: lets a composition set its length (and resolve props) from data, e.g. the narration manifest. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  calculateMetadata?: CalculateMetadataFunction<any>;
}

export interface SeriesModule {
  compositions: SeriesComposition[];
}
