// Tier 1 regression gate (pixels): ~40 key stills per episode at 540x960, current tree vs a baseline rendered from an older commit.
//   npm run regress                         = tsx scripts/regress-stills.ts --all   (episodes with series/*/episodes/<slug>/fixtures/paced_manifest.json)
//   npx tsx scripts/regress-stills.ts --ep=road-bike/ep02 [--ep=...] [--base=<git commit>]
// Baselines are NOT committed: out/regress/<ep>/baseline/*.png + baseline.json {commit, chromium, frames, ...}. They are rendered from a temporary
// `git worktree` at the base commit (default: tests/regress-base.txt; --base=<commit> rebuilds them from that commit; they are also rebuilt when the
// commit, the Chromium or the narration timing differs from the stored one). The current tree is then rendered to out/regress/<ep>/current and compared with
// scripts/image-diff.py (pass: <= 0.02 % of the pixels differ by more than 8/255 and MAE <= 0.05); a failure writes amplified diffs to out/regress/<ep>/diff/.
// To accept an intended visual change: bump tests/regress-base.txt to a commit that has it (or pass --base=<commit>), only with the human's OK.
// Needs the narration under out/<series>/<slug>/en (the same link step as render-episode.ts: public/narration/... -> out/...). Never touches git history.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { episodesWithFixture, fixturePaced, loadEpisodeContext, pinnedEndHoldS, repoRoot, type EpisodeContext } from "./episode-context";
import { bundleProject, chromiumVersion, openStillBrowser, renderStills, type StillBrowser } from "./still-session";

const args = process.argv.slice(2);
const SCALE = 0.5; // 540 x 960
const MAX_FRAMES = 45;
const MIN_GAP = 12; // frames: two picks closer than 0.4 s show the same picture
const regressRoot = path.join(repoRoot, "out", "regress");
const worktreeDir = path.join(regressRoot, "_worktree");

const sh = (cmd: string, a: string[], cwd = repoRoot): string => {
  const r = spawnSync(cmd, a, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${cmd} ${a.join(" ")} failed: ${r.stderr || r.stdout}`);
  return r.stdout.trim();
};
const sha256 = (file: string): string => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const secs = (t0: number): string => ((Date.now() - t0) / 1000).toFixed(1);

// ---- which frames --------------------------------------------------------------------------------------------------------------
/** ~40 frames, most informative first (a frame within MIN_GAP of a better one is dropped): first / last / closer, every card and callout shortly after it starts,
 *  the middle of each beat, camera arrivals, the episode's key actions (`marks`), beat starts and the end of speech. */
const pickFrames = ({ mod, timing, ch }: EpisodeContext, endHoldS: number): number[] => {
  const total = timing.totalFrames;
  const last = total - 1;
  const clamp = (f: number, lo = 0, hi = last): number => Math.max(lo, Math.min(hi, Math.round(f)));
  const closerStart = total - Math.round(endHoldS * mod.fps);
  const marks = (ch as unknown as { marks?: Record<string, number> }).marks ?? {};
  const recap = (ch as unknown as { recapLift?: (f: number, w: number, h: number) => unknown }).recapLift;
  const lift = recap ? Array.from({ length: total }, (_, f) => f).filter((f) => recap(f, 1080, 1920)) : [];
  const groups: number[][] = [
    [0, last, clamp(closerStart + 20)],
    ch.cards.map((c) => clamp(c.start + 12, c.start, c.end - 1)),
    ch.callouts.map((c) => clamp(c.start + 12, c.start, c.end - 1)),
    timing.beats.map((b) => clamp((b.startFrame + b.endFrame) / 2)),
    ch.cameraPlan(1080, 1920).map((m) => clamp(m.arriveFrame)),
    [marks.buzzF1, marks.engT0, marks.engT1, marks.screwT1, lift[0] !== undefined ? lift[Math.floor(lift.length / 2)] : undefined].filter((f): f is number => typeof f === "number").map((f) => clamp(f)),
    timing.beats.map((b) => clamp(b.startFrame + 8, b.startFrame, b.endFrame - 1)),
    timing.beats.map((b) => clamp(b.speechEndFrame - 2, b.startFrame, b.endFrame - 1)),
  ];
  const picked: number[] = [];
  for (const f of groups.flat()) {
    if (picked.length >= MAX_FRAMES) break;
    if (!picked.some((p) => Math.abs(p - f) < MIN_GAP)) picked.push(f);
  }
  return picked.sort((a, b) => a - b);
};

// ---- baselines -----------------------------------------------------------------------------------------------------------------
interface BaselineInfo {
  commit: string;
  chromium: string;
  scale: number;
  width: number;
  height: number;
  narrationSha256: string;
  frames: number[];
  created: string;
}
const dirs = (ep: string): { base: string; cur: string; diff: string; info: string } => {
  const d = path.join(regressRoot, ep);
  return { base: path.join(d, "baseline"), cur: path.join(d, "current"), diff: path.join(d, "diff"), info: path.join(d, "baseline", "baseline.json") };
};
const readInfo = (ep: string): BaselineInfo | undefined => {
  const f = dirs(ep).info;
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as BaselineInfo) : undefined;
};
const fileName = (f: number): string => `f${String(f).padStart(5, "0")}.png`;

/** Why a baseline cannot be used (undefined = fine). */
const staleReason = (ep: string, want: { commit: string; chromium: string; narrationSha256: string }, forced: boolean): string | undefined => {
  if (forced) return "--base given";
  const i = readInfo(ep);
  if (!i) return "no baseline yet";
  if (i.commit !== want.commit) return `baseline is from ${i.commit.slice(0, 8)}, base is ${want.commit.slice(0, 8)}`;
  if (i.chromium !== want.chromium) return `baseline Chromium "${i.chromium}" differs from "${want.chromium}"`;
  if (i.narrationSha256 !== want.narrationSha256) return "narration timing changed since the baseline";
  const missing = i.frames.filter((f) => !fs.existsSync(path.join(dirs(ep).base, fileName(f))));
  return missing.length ? `${missing.length} baseline image(s) missing` : undefined;
};

/** Temporary checkout of `commit`; node_modules and the narration are linked in from this checkout. Always removed again. */
const withWorktree = async <T>(commit: string, narration: { series: string; slug: string }[], fn: (root: string) => Promise<T>): Promise<T> => {
  const cleanup = (): void => {
    for (const l of [path.join(worktreeDir, "node_modules")]) if (fs.existsSync(l) && fs.lstatSync(l).isSymbolicLink()) fs.unlinkSync(l);
    for (const n of narration) {
      const l = path.join(worktreeDir, "public", "narration", n.series, n.slug, "en");
      if (fs.existsSync(l) && fs.lstatSync(l).isSymbolicLink()) fs.unlinkSync(l); // only the links: never follow them into out/
    }
    spawnSync("git", ["worktree", "remove", "--force", worktreeDir], { cwd: repoRoot });
    spawnSync("git", ["worktree", "prune"], { cwd: repoRoot });
  };
  cleanup(); // a crashed earlier run
  sh("git", ["worktree", "add", "--detach", worktreeDir, commit]);
  try {
    fs.symlinkSync(path.join(repoRoot, "node_modules"), path.join(worktreeDir, "node_modules"), "dir");
    for (const n of narration) {
      const link = path.join(worktreeDir, "public", "narration", n.series, n.slug, "en");
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(path.join(repoRoot, "out", n.series, n.slug, "en"), link, "dir");
    }
    return await fn(worktreeDir);
  } finally {
    cleanup();
    if (fs.existsSync(worktreeDir)) console.warn(`[regress] could not remove ${worktreeDir}; remove it with: git worktree remove --force ${worktreeDir}`);
  }
};

// ---- main ----------------------------------------------------------------------------------------------------------------------
const eps = args.includes("--all") ? await episodesWithFixture() : args.filter((a) => a.startsWith("--ep=")).map((a) => a.slice(5));
if (!eps.length) {
  console.error("usage: tsx scripts/regress-stills.ts --ep=road-bike/ep01 [--ep=...] | --all  [--base=<git commit>]");
  process.exit(2);
}
const forcedBase = args.find((a) => a.startsWith("--base="))?.slice(7);
const baseRef = forcedBase ?? fs.readFileSync(path.join(repoRoot, "tests", "regress-base.txt"), "utf8").trim();
const baseCommit = sh("git", ["rev-parse", "--verify", `${baseRef}^{commit}`]);
const chromium = chromiumVersion();
const t00 = Date.now();

// Timing inputs: the frame list comes from the committed fixture, the render reads out/.../paced_manifest.json through public/narration: they must be the same.
const eis: { ep: string; ctx: EpisodeContext; endHoldS: number; narrationSha256: string }[] = [];
for (const ep of eps) {
  const endHoldS = await pinnedEndHoldS(ep);
  const ctx = await loadEpisodeContext(ep, (m) => path.join(path.dirname(fixturePaced(m)), "manifest.json"), endHoldS);
  const live = path.join(repoRoot, "out", ctx.mod.series, ctx.mod.slug, "en", "paced_manifest.json");
  if (!fs.existsSync(live)) throw new Error(`${ep}: ${path.relative(repoRoot, live)} missing: the narration is needed to render (it is not in git); restore out/ or re-run /narrate`);
  const narrationSha256 = sha256(fixturePaced(ctx.mod));
  if (sha256(live) !== narrationSha256) throw new Error(`${ep}: ${path.relative(repoRoot, live)} differs from the committed fixture ${path.relative(repoRoot, fixturePaced(ctx.mod))}; the narration was re-paced: refresh the fixture and the golden (choreo-golden.ts --update) with the human's OK`);
  eis.push({ ep, ctx, endHoldS, narrationSha256 });
}
// the existing link step of render-episode.ts (no pacing: it would rewrite out/**/paced*)
for (const { ctx } of eis) sh("npx", ["tsx", "scripts/render-episode.ts", `--series=${ctx.mod.series}`, `--episode=${ctx.mod.slug}`, "--link-only", "--no-pace"]);

const browser: StillBrowser = await openStillBrowser();
let failed = 0;
try {
  const stale = eis.map((e) => ({ ...e, why: staleReason(e.ep, { commit: baseCommit, chromium, narrationSha256: e.narrationSha256 }, !!forcedBase) })).filter((e) => e.why);
  if (stale.length) {
    const t0 = Date.now();
    console.log(`[regress] building baselines from ${baseCommit.slice(0, 8)} (${stale.map((e) => `${e.ep}: ${e.why}`).join("; ")})`);
    await withWorktree(baseCommit, stale.map((e) => e.ctx.mod), async (wt) => {
      const serveUrl = await bundleProject(wt);
      for (const e of stale) {
        const d = dirs(e.ep);
        fs.rmSync(path.dirname(d.base), { recursive: true, force: true });
        const frames = pickFrames(e.ctx, e.endHoldS);
        const t1 = Date.now();
        await renderStills({ serveUrl, browser, id: e.ctx.mod.compositionId, frames, outDir: d.base, scale: SCALE, onFrame: () => undefined });
        const info: BaselineInfo = { commit: baseCommit, chromium, scale: SCALE, width: 1080 * SCALE, height: 1920 * SCALE, narrationSha256: e.narrationSha256, frames, created: new Date().toISOString() };
        fs.writeFileSync(d.info, `${JSON.stringify(info, null, 1)}\n`);
        console.log(`[regress] ${e.ep}: baseline ${frames.length} stills in ${secs(t1)} s`);
      }
    });
    console.log(`[regress] baselines done in ${secs(t0)} s`);
  }

  const t1 = Date.now();
  const serveUrl = await bundleProject(repoRoot);
  console.log(`[regress] bundle ${secs(t1)} s`);
  for (const e of eis) {
    const d = dirs(e.ep);
    const info = readInfo(e.ep)!;
    fs.rmSync(d.cur, { recursive: true, force: true });
    const t2 = Date.now();
    await renderStills({ serveUrl, browser, id: e.ctx.mod.compositionId, frames: info.frames, outDir: d.cur, scale: SCALE, onFrame: () => undefined });
    const r = spawnSync("python3", ["-I", "scripts/image-diff.py", "--base", d.base, "--cur", d.cur, "--diff", d.diff, "--names", info.frames.map(fileName).join(",")], { cwd: repoRoot, encoding: "utf8" });
    process.stdout.write(r.stdout.split("\n").filter(Boolean).map((l) => `  ${l}\n`).join(""));
    if (r.stderr) process.stderr.write(r.stderr);
    const ok = r.status === 0;
    if (!ok) failed++;
    console.log(`${e.ep}: ${ok ? "OK" : "FAIL"}  ${info.frames.length} stills at ${info.width}x${info.height} vs ${info.commit.slice(0, 8)} (${secs(t2)} s)${ok ? "" : `  diffs in ${path.relative(repoRoot, d.diff)}/`}`);
    if (ok) fs.rmSync(d.diff, { recursive: true, force: true });
  }
} finally {
  await browser.close({ silent: true });
}
console.log(`[regress] ${failed ? `FAIL (${failed} episode(s))` : "PASS"} in ${secs(t00)} s`);
process.exit(failed ? 1 : 0);
