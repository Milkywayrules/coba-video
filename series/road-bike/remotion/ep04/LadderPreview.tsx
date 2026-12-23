// Look review of the Ep04 gear ladder (level 2a): the overlay on the backdrop in the three ways the episode uses it.
// Frame 0 = full width with the near twins lit (ladder beat); frame 1 = corner size with the cross-chaining pair (overlap beat);
// frame 2 = the dots half-way onto the scale. Render: npx remotion still <entry> RoadBike-Ep04-LadderPreview --frame=N
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BackdropGrain,
  BibleProvider,
  backdropCss,
  loadBible,
} from "../../../../shared";
import bibleJson from "../bible.generated.json";
import { GearLadder } from "./overlays";

const bible = loadBible(
  bibleJson,
  "series/road-bike/remotion/bible.generated.json",
);

export const EP04_LADDER_PREVIEW_ID = "RoadBike-Ep04-LadderPreview";

export const Ep04LadderPreview: React.FC = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { safe_zones: safe } = bible;
  const side = Math.round(safe.side_margin * width);
  const full = width - 2 * side;
  return (
    <BibleProvider bible={bible}>
      <AbsoluteFill style={{ background: backdropCss(bible) }}>
        <BackdropGrain />
        {f === 0 ? (
          <GearLadder
            alpha={1}
            reveal={1}
            lit={[
              [34, 13],
              [50, 19],
            ]}
            litK={1}
            left={side}
            top={Math.round(height * 0.3)}
            width={full}
          />
        ) : null}
        {f === 1 ? (
          <GearLadder
            alpha={1}
            reveal={1}
            lit={[
              [50, 30],
              [34, 21],
            ]}
            litK={1}
            left={width - side - 470}
            top={Math.round(height * 0.25)}
            width={470}
          />
        ) : null}
        {f === 2 ? (
          <GearLadder
            alpha={1}
            reveal={0.5}
            left={side}
            top={Math.round(height * 0.3)}
            width={full}
          />
        ) : null}
      </AbsoluteFill>
    </BibleProvider>
  );
};
