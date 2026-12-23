// Asset review sheets: every part of the road bike isolated, one image per group.
//   npx tsx scripts/model-sheet.ts [--only=wheels,brakes] [--out=out/model-sheet] [--size=800] [--rerender]
// Renders RoadBike-ModelSheet stills (800x800, ONE bundle, ONE browser; tiles are cached in <out>/tiles and reused unless --rerender),
// then scripts/model-sheet-compose.py lays them out: rows = parts, columns = solid side / solid three-quarter / solid close-up /
// ghost three-quarter / highlight three-quarter -> <out>/sheet_<group>.jpg (at most ~2400 px wide).
// Individual spokes, chain links and bolts are not separate parts in the model: a row is one registered part id, or an assembly
// (ids joined with ",": the cassette = all 11 cogs).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bundleProject, openStillBrowser, stillRenderer } from "./still-session";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (n: string, d: string): string => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const outDir = path.join(root, opt("out", "out/model-sheet"));
const only = opt("only", "").split(",").filter(Boolean);
const rerender = args.includes("--rerender");

/** Road-bike's model-sheet composition (series/road-bike/remotion/ModelSheet.tsx). A second series would pass its own: see GROUPS, which is road-bike specific too. */
const MODEL_SHEET_ID = "RoadBike-ModelSheet";

const RD_ALL = "guide_pulley,tension_pulley,rd_cage,rd_parallelogram,rd_knuckles,rd_springs,limit_screws";
const CASSETTE_ALL = "cog_11,cog_12,cog_13,cog_14,cog_15,cog_17,cog_19,cog_21,cog_24,cog_27,cog_30";
/** Row label -> ids drawn in that row. */
export const GROUPS: Record<string, [string, string, Record<string, unknown>?][]> = {
  wheels: ["tire_front", "rim_front", "spokes_front", "hub_front", "tire_rear", "rim_rear", "spokes_rear", "hub_rear"].map((p) => [p, p]),
  frameset: ["top_tube", "down_tube", "seat_tube", "head_tube", "seat_stays", "chain_stays", "bb_shell", "fork"].map((p) => [p, p]),
  cockpit: ["headset", "stem", "handlebar", "brake_lever_left", "brake_lever_right"].map((p) => [p, p]),
  seating: ["saddle", "seatpost"].map((p) => [p, p]),
  crankset: ["chainring_big", "chainring_small", "crank_right", "crank_left", "pedal_right", "pedal_left"].map((p) => [p, p]),
  drivetrain: [
    ["chain", "chain"],
    // the cassette as one assembly (11 cogs), plus the smallest and the biggest cog on their own (cog_12..cog_27 are the same shape family)
    ["cassette (cog_11..cog_30)", "cog_11,cog_12,cog_13,cog_14,cog_15,cog_17,cog_19,cog_21,cog_24,cog_27,cog_30"],
    ["cog_11", "cog_11"],
    ["cog_30", "cog_30"],
    ["derailleur_rear", "derailleur_rear"],
    ["derailleur_front", "derailleur_front"],
  ],
  // the high-wheeler of the problem-push gag (bike/HighWheeler.tsx): the whole thing, then each part
  highwheeler: [
    ["highwheeler (all)", "hw_wheel_front,hw_wheel_rear,hw_backbone,hw_fork,hw_saddle,hw_handlebar,hw_cranks"],
    ...["hw_wheel_front", "hw_wheel_rear", "hw_backbone", "hw_fork", "hw_saddle", "hw_handlebar", "hw_cranks"].map((p): [string, string] => [p, p]),
  ],
  // Ep02 "The click": the freehub taken apart (bike/Freehub.tsx). Pawl pose 1 = up and engaged, 0 = pushed down flat (props.pawlPose).
  freehub: [
    ["hub_shell_rear", "hub_shell_rear"],
    ["ratchet_ring", "ratchet_ring"],
    ["freehub_body", "freehub_body"],
    ["pawls (pose 1)", "pawls"],
    ["pawls (pose 0)", "pawls", { pawlPose: 0 }],
    ["pawl_springs", "pawl_springs"],
    ["cog_fixed", "cog_fixed"],
    ["engagement (ring, pawls, springs)", "ratchet_ring,pawls,pawl_springs"],
    ["engagement, pawls down", "ratchet_ring,pawls,pawl_springs", { pawlPose: 0 }],
    ["internals (ring, body, pawls, springs)", "ratchet_ring,freehub_body,pawls,pawl_springs"],
  ],
  // Ep03 "The Shift": the detailed rear derailleur (bike/RearDerailleur.tsx) + the right brake/shift lever (bike/Cockpit.tsx). props.rdCog = the cog the chain is on (always the 50 ring, 108-link chain).
  derailleur: [
    ["guide_pulley", "guide_pulley"],
    ["tension_pulley", "tension_pulley"],
    ["rd_cage", "rd_cage"],
    ["rd_parallelogram", "rd_parallelogram"],
    ["rd_knuckles", "rd_knuckles"],
    ["rd_springs", "rd_springs"],
    ["limit_screws", "limit_screws"],
    // the whole right brake/shift lever: at rest, brake lever swung inward (bigger cog), short lever pushed (smaller cog)
    ["lever at rest", "brake_lever_right,shifter_right"],
    ["lever pushed (bigger cog)", "brake_lever_right,shifter_right", { shifterPull: 1 }],
    ["lever released (smaller cog)", "brake_lever_right,shifter_right", { shifterRelease: 1 }],
    ["rear derailleur (all, on cog 11)", "guide_pulley,tension_pulley,rd_cage,rd_parallelogram,rd_knuckles,rd_springs,limit_screws", { rdCog: 11 }],
    ["rear derailleur (all, on cog 30)", "guide_pulley,tension_pulley,rd_cage,rd_parallelogram,rd_knuckles,rd_springs,limit_screws", { rdCog: 30 }],
    ["parallelogram + knuckles", "rd_parallelogram,rd_knuckles"],
    ["cage + pulleys + spring", "rd_cage,guide_pulley,tension_pulley,rd_springs"],
    // in context: the derailleur on its hanger tab with the cassette, the chain, the hub and the stays (framed on the derailleur + the cassette, like the Ep01 close-up)
    ["derailleur on bike, cog 11 (50 ring)", `${RD_ALL},${CASSETTE_ALL},chain,hub_rear,chain_stays`, { rdCog: 11, frame: `${RD_ALL},cog_21` }],
    ["derailleur on bike, cog 30 (50 ring)", `${RD_ALL},${CASSETTE_ALL},chain,hub_rear,chain_stays`, { rdCog: 30, frame: `${RD_ALL},cog_21` }],
  ],
  brakes: ["brake_front", "brake_rear", "cable_brake", "cable_shift"].map((p) => [p, p]),
  // Ep04 "The gear math": the whole drivetrain (detailed derailleur, 108-link chain) in every gear the episode shows. No new part ids:
  // the new thing is the small ring with the detailed derailleur (cage swings back to about -63 deg on 34x13, driveline.ts).
  gearmath: ([[34, 17], [34, 30], [50, 11], [34, 13], [50, 19], [50, 30], [34, 21]] as const).map(([ring, cog]): [string, string, Record<string, unknown>] => [
    `${ring}x${cog}${ring === 50 && cog === 30 ? " (cross-chained)" : ""}`,
    `${RD_ALL},${CASSETTE_ALL},chain,chainring_big,chainring_small,crank_right,derailleur_front,hub_rear,chain_stays`,
    { rdRing: ring, rdCog: cog },
  ]),
};
/** Extra columns of one group (after the standard ones): the derailleur is read from behind and along its slanted pins. */
const EXTRA_COLS: Record<string, [string, string, string][]> = {
  derailleur: [
    ["solid_rear", "rear", "solid"],
    ["solid_pins", "pins", "solid"],
    ["solid_front", "front", "solid"],
  ],
};
/** Groups that replace the standard columns: Ep04's gears are read from the side (ring, cog, cage), from above (the chain line) and as Ghost / highlight. */
const OWN_COLS: Record<string, [string, string, string][]> = {
  gearmath: [
    ["solid_side", "side", "solid"],
    ["solid_3q", "three_quarter", "solid"],
    ["solid_top", "top", "solid"],
    ["ghost_3q", "three_quarter", "ghost"],
    ["highlight_3q", "three_quarter", "highlight"],
  ],
};
const colsOf = (group: string): [string, string, string][] => OWN_COLS[group] ?? [...COLS, ...(EXTRA_COLS[group] ?? [])];
const COLS: [string, string, string][] = [
  ["solid_side", "side", "solid"],
  ["solid_3q", "three_quarter", "solid"],
  ["solid_closeup", "closeup", "solid"],
  ["ghost_3q", "three_quarter", "ghost"],
  ["highlight_3q", "three_quarter", "highlight"],
];

spawnSync("npx", ["tsx", "scripts/bible.ts"], { cwd: root, stdio: "ignore" });
const tiles = path.join(outDir, "tiles");
fs.mkdirSync(tiles, { recursive: true });
const serveUrl = await bundleProject(root);
const browser = await openStillBrowser();
const render = stillRenderer(serveUrl, browser);
const t0 = Date.now();
let n = 0;
for (const [group, rows] of Object.entries(GROUPS)) {
  if (only.length && !only.includes(group)) continue;
  for (const [label, ids, extra] of rows) {
    for (const [col, view, mode] of colsOf(group)) {
      const file = path.join(tiles, `${group}__${label.replace(/[^a-z0-9_]+/gi, "_")}__${col}.png`);
      if (!rerender && fs.existsSync(file)) continue;
      const inputProps = { partId: ids, view, mode, ...extra };
      await render({ id: MODEL_SHEET_ID, frame: 0, output: file, inputProps });
      n++;
      console.log(`${path.relative(root, file)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
  }
}
await browser.close({ silent: true });
const spec = JSON.stringify({ outDir, groups: Object.fromEntries(Object.entries(GROUPS).filter(([g]) => !only.length || only.includes(g)).map(([g, rows]) => [g, rows.map(([l]) => l)])), cols: COLS.map(([c, v, m]) => [c, `${m} ${v.replace("_", "-")}`]), colsByGroup: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, colsOf(g).map(([c, v, m]) => [c, `${m} ${v.replace("_", "-")}`])])) });
const r = spawnSync("python3", ["scripts/model-sheet-compose.py", spec], { cwd: root, stdio: "inherit" });
console.log(`${n} tiles rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(r.status ?? 0);
