import React from "react";
import { Composition } from "remotion";
import type { SeriesModule } from "../shared/series";

// Every series registers itself: series/<slug>/remotion/index.tsx exports `compositions`.
// require.context is resolved by Remotion's webpack at bundle time, so a new series folder
// is picked up automatically (restart the studio if it is already running).
const seriesContext = require.context("../series", true, /^\.\/[^/]+\/remotion\/index\.tsx$/);

const compositions = seriesContext
  .keys()
  .flatMap((key) => (seriesContext(key) as SeriesModule).compositions);

export const Root: React.FC = () => (
  <>
    {compositions.map((c) => (
      <Composition
        key={c.id}
        id={c.id}
        component={c.component}
        width={c.width}
        height={c.height}
        fps={c.fps}
        durationInFrames={c.durationInFrames}
        defaultProps={c.defaultProps}
        calculateMetadata={c.calculateMetadata}
      />
    ))}
  </>
);
