// Typed bible loader + React context so shared components read palette/typography from the series bible.
import React, { createContext, useContext } from "react";
import { parseBible, type Bible, type Palette } from "./bibleSchema";

export { parseBible };
export type { Bible, Palette };

/** Parse the contents of a series' `bible.generated.json` (throws a readable error if it is invalid). */
export const loadBible = (generatedJson: unknown, source = "bible.generated.json"): Bible =>
  parseBible(generatedJson, source);

const BibleContext = createContext<Bible | null>(null);

/**
 * Provide the bible to everything below. NOTE: React contexts do not cross into the R3F canvas;
 * `Scene3D` re-provides it inside the canvas for you.
 */
export const BibleProvider: React.FC<{ bible: Bible; children?: React.ReactNode }> = ({ bible, children }) => (
  <BibleContext.Provider value={bible}>{children}</BibleContext.Provider>
);

export const useBible = (): Bible => {
  const bible = useContext(BibleContext);
  if (!bible) throw new Error("useBible(): wrap the composition in <BibleProvider bible={...}>");
  return bible;
};

export const usePalette = (): Palette => useBible().palette;
