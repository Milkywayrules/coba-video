// `npm run fonts`: download the (OFL) Google Fonts the bible uses into public/fonts, so renders need no network.
// Why: headless Chrome in locked-down/proxied environments cannot always fetch fonts.gstatic.com at render time.
// URLs come from @remotion/google-fonts metadata; files are fetched with curl (honours the system proxy/CA setup).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ChakraPetch from "@remotion/google-fonts/ChakraPetch";
import * as Montserrat from "@remotion/google-fonts/Montserrat";

type FontModule = { getInfo: () => { fontFamily: string; fonts: Record<string, Record<string, Record<string, string>>> } };

// Keep in sync with shared/fonts.ts.
const WANTED: { mod: FontModule; weights: string[]; subsets: string[] }[] = [
  { mod: ChakraPetch as FontModule, weights: ["600", "700"], subsets: ["latin"] },
  { mod: Montserrat as FontModule, weights: ["900"], subsets: ["latin"] },
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "fonts");
fs.mkdirSync(outDir, { recursive: true });

for (const { mod, weights, subsets } of WANTED) {
  const info = mod.getInfo();
  for (const weight of weights) {
    for (const subset of subsets) {
      const url = info.fonts.normal?.[weight]?.[subset];
      if (!url) throw new Error(`${info.fontFamily} ${weight} ${subset}: no URL in @remotion/google-fonts metadata`);
      const file = path.join(outDir, `${info.fontFamily.replace(/\s+/g, "")}-${weight}-${subset}.woff2`);
      if (fs.existsSync(file) && fs.statSync(file).size > 1000) {
        console.log(`fonts: have ${path.relative(root, file)}`);
        continue;
      }
      execFileSync("curl", ["-fsSL", "--retry", "3", "-o", file, url], { stdio: "inherit" });
      console.log(`fonts: downloaded ${path.relative(root, file)} (${fs.statSync(file).size} bytes)`);
    }
  }
}
