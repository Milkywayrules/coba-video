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
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (n: string, d: string): string => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const outDir = path.join(root, opt("out", "out/model-sheet"));
const only = opt("only", "").split(",").filter(Boolean);
const rerender = args.includes("--rerender");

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
  brakes: ["brake_front", "brake_rear", "cable_brake", "cable_shift"].map((p) => [p, p]),
};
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
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" }, browserExecutable: fs.existsSync("/opt/pw-browsers/chromium_headless_shell") ? "/opt/pw-browsers/chromium_headless_shell" : null });
const t0 = Date.now();
let n = 0;
for (const [group, rows] of Object.entries(GROUPS)) {
  if (only.length && !only.includes(group)) continue;
  for (const [label, ids, extra] of rows) {
    for (const [col, view, mode] of COLS) {
      const file = path.join(tiles, `${group}__${label.replace(/[^a-z0-9_]+/gi, "_")}__${col}.png`);
      if (!rerender && fs.existsSync(file)) continue;
      const inputProps = { partId: ids, view, mode, ...extra };
      const composition = await selectComposition({ serveUrl, id: "RoadBike-ModelSheet", inputProps, puppeteerInstance: browser });
      await renderStill({ composition, serveUrl, output: file, frame: 0, inputProps, puppeteerInstance: browser, imageFormat: "png", chromiumOptions: { gl: "angle" } });
      n++;
      console.log(`${path.relative(root, file)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    }
  }
}
await browser.close({ silent: true });
const spec = JSON.stringify({ outDir, groups: Object.fromEntries(Object.entries(GROUPS).filter(([g]) => !only.length || only.includes(g)).map(([g, rows]) => [g, rows.map(([l]) => l)])), cols: COLS.map(([c, v, m]) => [c, `${m} ${v.replace("_", "-")}`]) });
const r = spawnSync("python3", ["scripts/model-sheet-compose.py", spec], { cwd: root, stdio: "inherit" });
console.log(`${n} tiles rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(r.status ?? 0);
