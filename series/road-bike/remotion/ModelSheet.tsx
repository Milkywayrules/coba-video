// RoadBike-ModelSheet: one part of the reference bike, isolated and framed (see shared/ModelSheet.tsx). For asset reviews:
//   npx tsx scripts/model-sheet.ts     renders the grid sheets to out/review_r5/sheet_<group>.jpg
//   npx remotion still src/index.ts RoadBike-ModelSheet out/p.png --props='{"partId":"derailleur_rear","view":"closeup","mode":"solid"}'
// `partId` may be several ids joined with "," (an assembly).
import React from "react";
import { BibleProvider, ModelSheet as GenericModelSheet, loadBible, type SheetMode, type SheetView } from "../../../shared";
import bibleJson from "./bible.generated.json";
import { Bike } from "./bike";
import { FREEHUB_PART_IDS } from "./bike/Freehub";
import { RD_DETAIL_PART_IDS } from "./bike/RearDerailleur";
import { RD_SMALL_RING_FROM } from "./bike/driveline";
import type { DriveSpec } from "./bike/driveline";
import { HW_R_GIANT, HighWheeler } from "./bike/HighWheeler";

const bible = loadBible(bibleJson, "series/road-bike/remotion/bible.generated.json");

/** True when the sheet row shows one of the Ep02 freehub parts (they are only drawn when Bike gets the `freehub` prop). */
const isFreehubPart = (partId: string): boolean => partId.split(",").some((p) => (FREEHUB_PART_IDS as readonly string[]).includes(p.trim()));

/** True when the sheet row shows one of the Ep03 detailed-derailleur parts (they are only drawn when Bike gets `rdDetail`). */
const isRdDetailPart = (partId: string): boolean => partId.split(",").some((p) => (RD_DETAIL_PART_IDS as readonly string[]).includes(p.trim()));

export const MODEL_SHEET_ID = "RoadBike-ModelSheet";
export const MODEL_SHEET_SIZE = 800;

export interface RoadBikeModelSheetProps {
  partId: string;
  view: SheetView;
  mode: SheetMode;
  /** Ep02 freehub parts only: pawl pose 0..1 (default 1 = up and engaged). */
  pawlPose?: number;
  /** Ep03 derailleur parts only: the cog (teeth) the chain, and so the derailleur, is on. Default 11 (50x11). From cog 17 up the small chainring (34) is used: the 102-link chain cannot close on 50x24..30, and 50x17..21 pulls the cage far forward (the guide gap shrinks). */
  rdCog?: number;
  /** Ids the camera frames (default: all shown ids): for a close framing of one part of a bigger assembly. */
  frame?: string;
}

const rdDrive = (partId: string, cog: number): DriveSpec | undefined =>
  isRdDetailPart(partId) ? ({ ring: cog >= RD_SMALL_RING_FROM ? 34 : 50, cog, rd: true } as DriveSpec) : undefined;

export const RoadBikeModelSheet: React.FC<RoadBikeModelSheetProps> = ({ partId = "derailleur_rear", view = "three_quarter", mode = "solid", pawlPose = 1, rdCog = 11, frame }) => (
  <BibleProvider bible={bible}>
    <GenericModelSheet
      partId={partId}
      view={view}
      mode={mode}
      bible={bible}
      frame={frame}
      renderSubject={(focus) => (partId.startsWith("hw_") ? <HighWheeler frontRadius={HW_R_GIANT * 0.8} roll={-0.4} rearRoll={-1.2} {...focus} /> : <Bike pedalTurns={0.08} freehub={isFreehubPart(partId) ? { pawlPose } : undefined} rdDetail={isRdDetailPart(partId) || undefined} drive={rdDrive(partId, rdCog)} {...focus} />)}
    />
  </BibleProvider>
);
