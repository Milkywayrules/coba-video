// Prints the flat sRGB color the debug "id pass" uses for every part of the road-bike reference bike.
//   npx tsx scripts/part-ids.ts          -> table
//   npx tsx scripts/part-ids.ts --json   -> {"tire_front":[r,g,b], ...}   (used by scripts/edge-contrast.py)
// The id pass itself is rendered with  --props='{"idPass":true}'  (see shared/focus.tsx: FocusProvider idPass).
import { PART_IDS_ALL as PART_IDS } from "../series/road-bike/remotion/bike/parts";
import { idColorFor, registerPartIds } from "../shared/focus";

registerPartIds(PART_IDS);

const rows = PART_IDS.map((id) => {
  const c = idColorFor(id).clone().convertLinearToSRGB();
  return { id, rgb: [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)] };
});

// Sanity: ids must be separable in the pass (the analysis matches with +-3 per channel).
for (let i = 0; i < rows.length; i++)
  for (let j = i + 1; j < rows.length; j++) {
    const d = Math.max(...rows[i].rgb.map((v, k) => Math.abs(v - rows[j].rgb[k])));
    if (d < 12) throw new Error(`id colors too close: ${rows[i].id} / ${rows[j].id}`);
  }

if (process.argv.includes("--json")) console.log(JSON.stringify(Object.fromEntries(rows.map((r) => [r.id, r.rgb]))));
else for (const r of rows) console.log(r.id.padEnd(18), r.rgb.join(","));
