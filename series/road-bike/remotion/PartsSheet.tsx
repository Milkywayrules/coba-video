// RoadBike-PartsSheet: one part of the reference bike, isolated and framed (see shared/PartsSheet.tsx). For asset reviews:
//   npx tsx scripts/parts-sheet.ts     renders the grid sheets to out/review_r5/sheet_<group>.jpg
//   npx remotion still src/index.ts RoadBike-PartsSheet out/p.png --props='{"partId":"derailleur_rear","view":"closeup","mode":"solid"}'
// `partId` may be several ids joined with "," (an assembly).
import React from "react";
import { BibleProvider, PartsSheet as GenericPartsSheet, loadBible, type SheetMode, type SheetView } from "../../../shared";
import bibleJson from "./bible.generated.json";
import { Bike } from "./bike";
import { FREEHUB_PART_IDS } from "./bike/Freehub";
import { HW_R_GIANT, HighWheeler } from "./bike/HighWheeler";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

/** True when the sheet row shows one of the Ep02 freehub parts (they are only drawn when Bike gets the `freehub` prop). */
const isFreehubPart = (partId: string): boolean => partId.split(",").some((p) => (FREEHUB_PART_IDS as readonly string[]).includes(p.trim()));

export const PARTS_SHEET_ID = "RoadBike-PartsSheet";
export const PARTS_SHEET_SIZE = 800;

export interface RoadBikePartsSheetProps {
  partId: string;
  view: SheetView;
  mode: SheetMode;
  /** Ep02 freehub parts only: pawl pose 0..1 (default 1 = up and engaged). */
  pawlPose?: number;
}

export const RoadBikePartsSheet: React.FC<RoadBikePartsSheetProps> = ({ partId = "derailleur_rear", view = "three_quarter", mode = "solid", pawlPose = 1 }) => (
  <BibleProvider bible={bible}>
    <GenericPartsSheet
      partId={partId}
      view={view}
      mode={mode}
      bible={bible}
      renderSubject={(focus) => (partId.startsWith("hw_") ? <HighWheeler frontRadius={HW_R_GIANT * 0.8} roll={-0.4} rearRoll={-1.2} {...focus} /> : <Bike pedalTurns={0.08} freehub={isFreehubPart(partId) ? { pawlPose } : undefined} {...focus} />)}
    />
  </BibleProvider>
);
