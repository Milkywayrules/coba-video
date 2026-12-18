// Fonts are OFL Google fonts. The bible names the families ("Chakra Petch", "Montserrat").
// Files are vendored in public/fonts (run `npm run fonts` to (re)download them with @remotion/google-fonts metadata),
// so a render never depends on fetching fonts.gstatic.com. To use a new family: add it here and in scripts/fonts.ts.
import { useLayoutEffect, useState } from "react";
import { staticFile, useDelayRender } from "remotion";
import { loadFont } from "@remotion/fonts";

interface FontFile {
  family: string;
  weight: string;
  file: string;
}

const FILES: FontFile[] = [
  { family: "Chakra Petch", weight: "600", file: "ChakraPetch-600-latin.woff2" },
  { family: "Chakra Petch", weight: "700", file: "ChakraPetch-700-latin.woff2" },
  { family: "Montserrat", weight: "900", file: "Montserrat-900-latin.woff2" },
];

// Only in a browser (render, studio): Node scripts that import shared/ (choreo-report, beat-timing) have no font URL base,
// and the failed fetch would crash them with an unhandled rejection.
const loading: Promise<void>[] = typeof document === "undefined" ? [] : FILES.map((f) =>
  loadFont({ family: f.family, weight: f.weight, style: "normal", url: staticFile(`fonts/${f.file}`), format: "woff2" }),
);

const families = new Set(FILES.map((f) => f.family));

/** CSS font-family value for a bible typography entry. Throws if the family is not registered above. */
export const fontFamily = (name: string): string => {
  if (!families.has(name)) throw new Error(`Font "${name}" is not registered in shared/fonts.ts`);
  return `"${name}", sans-serif`;
};

export const waitForFonts = (): Promise<void[]> => Promise.all(loading);

/** Delay the render until every registered font file is loaded; returns false until then. */
export const useFontsReady = (): boolean => {
  const [ready, setReady] = useState(false);
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  useLayoutEffect(() => {
    const handle = delayRender("Waiting for fonts");
    waitForFonts()
      .then(() => {
        setReady(true);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
  }, [delayRender, continueRender, cancelRender]);
  return ready;
};
