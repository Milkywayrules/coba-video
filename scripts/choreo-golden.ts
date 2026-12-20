// Tier 0 regression gate (no browser, seconds): numeric golden of an episode's choreography.
//   npx tsx scripts/choreo-golden.ts --ep=road-bike/ep01|road-bike/ep02   compare with tests/golden/<ep>.json (exit 1 on a diff)
//   npx tsx scripts/choreo-golden.ts --all                                every episode that has series/<s>/episodes/<slug>/fixtures/paced_manifest.json
//   npx tsx scripts/choreo-golden.ts --ep=... --update                    rewrite the golden (only with the human's OK: it declares the new behaviour right)
// Inputs come from git alone: the narration timing is `series/<s>/episodes/<slug>/fixtures/paced_manifest.json` (a copy of out/<s>/<slug>/en/paced_manifest.json;
// refresh it only together with the golden when the narration is re-paced), the script and bible are the committed generated JSON, the closer hold is the
// one the episode pins in module.ts, exactly what its composition uses. Recorded (numbers rounded to 1e-6): timing, every static list the choreo exposes
// (cards, callouts, focus, highlights, ticks, hookClicks, cameraPlan, ...), per frame the camera pose + orbit and the FrameState (every frame, or every
// 5th if the file would pass ~2 MB), callout anchors on screen, and the recap lift. Does NOT see shaders, materials or React z-order: that is `npm run regress`.
import fs from "node:fs";
import path from "node:path";
import { episodesWithFixture, fixtureManifest, loadEpisodeContext, pinnedEndHoldS, repoRoot } from "./episode-context";
import { episodesFromArgv } from "./lib/episodeArgs";

const W = 1080;
const H = 1920;
const TOL = 1e-6;
const MAX_BYTES = 2_000_000;
const STEPS = [1, 5];
const ANCHOR_STEP = 3;

const args = process.argv.slice(2);
const update = args.includes("--update");

const goldenPath = (ep: string): string => path.join(repoRoot, "tests", "golden", `${ep}.json`);

const rnd = (x: number): number => {
  const r = Math.round(x / TOL) * TOL;
  return Object.is(r, -0) ? 0 : Number(r.toFixed(6));
};
/** JSON-safe copy: numbers rounded to 1e-6, functions dropped, non-finite numbers as strings (so a NaN is a diff, not a silent null). */
const clean = (v: unknown): unknown => {
  if (typeof v === "number") return Number.isFinite(v) ? rnd(v) : String(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === "function" || x === undefined ? null : clean(x)));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (typeof x !== "function" && x !== undefined) o[k] = clean(x);
    return o;
  }
  return v;
};

type Json = Record<string, unknown>;
const record = async (ep: string, stateStep: number): Promise<Json> => {
  const { mod, timing, ch: review } = await loadEpisodeContext(ep, fixtureManifest, await pinnedEndHoldS(ep));
  if (timing.source !== "manifest") throw new Error(`${ep}: timing is "${timing.source}", not from the fixture (series/*/episodes/${mod.slug}/fixtures/paced_manifest.json missing or incomplete)`);
  // the review type is the subset the review scripts use; the real object has everything the episode's own Choreo exposes
  const ch = review as unknown as Record<string, any>;
  const total = timing.totalFrames;
  const frames: unknown[] = [];
  for (let f = 0; f < total; f++) {
    const pose = ch.camera(f, W, H);
    const o = ch.cameraOrbit(f, W, H);
    const e: Json = { f, pose: clean(pose), orbit: clean(o) };
    if (f % stateStep === 0 || f === total - 1) e.state = clean(ch.frame(f));
    frames.push(e);
  }
  const perFrame = new Set(["frame", "camera", "cameraOrbit", "cameraPlan", "calloutAnchor", "recapLift", "toWorld", "rampToWorld"]);
  const statics: Json = {};
  for (const [k, v] of Object.entries(ch)) if (!perFrame.has(k) && typeof v !== "function") statics[k] = clean(v);
  statics.cameraPlan = clean(ch.cameraPlan(W, H));
  const anchors: Json = {};
  for (const [i, c] of (ch.callouts as { anchor: string; start: number; end: number }[]).entries()) {
    const a: unknown[] = [];
    for (let f = c.start; f <= c.end; f += ANCHOR_STEP) a.push({ f, ...(clean(ch.calloutAnchor(c.anchor, f, W, H)) as object) });
    anchors[`${i}:${c.anchor}`] = a;
  }
  const extras: Json = { anchors };
  if (typeof ch.recapLift === "function") {
    const lift: Json = {};
    for (let f = 0; f < total; f++) {
      const r = ch.recapLift(f, W, H);
      if (r) lift[String(f)] = clean(r);
    }
    extras.recapLift = lift;
  }
  if (typeof ch.counter?.turnsAt === "function") extras.counterTurns = Array.from({ length: ch.counter.end - ch.counter.start + 1 }, (_, i) => rnd(ch.counter.turnsAt(ch.counter.start + i)));
  return {
    meta: { ep, slug: mod.slug, fps: mod.fps, width: W, height: H, tolerance: TOL, totalFrames: total, stateStep, source: timing.source },
    timing: clean({ totalFrames: timing.totalFrames, source: timing.source, beats: timing.beats }),
    static: statics,
    extras,
    frames,
  };
};

/** One line per frame, so a git diff of the golden points at frames. */
const serialize = (g: Json): string => {
  const { frames, ...head } = g;
  const lines = Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n${lines.join(",\n")},\n"frames": [\n${(frames as unknown[]).map((x) => JSON.stringify(x)).join(",\n")}\n]\n}\n`;
};

// ---- compare -----------------------------------------------------------------------------------------------------------------
const diffs: { path: string; a: unknown; b: unknown }[] = [];
const walk = (p: string, a: unknown, b: unknown): void => {
  if (typeof a === "number" && typeof b === "number") {
    if (Math.abs(a - b) > TOL * 1.0001) diffs.push({ path: p, a, b });
  } else if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) diffs.push({ path: `${p}.length`, a: a.length, b: b.length });
    for (let i = 0; i < Math.min(a.length, b.length); i++) walk(`${p}[${i}]`, a[i], b[i]);
  } else if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as object);
    const kb = Object.keys(b as object);
    for (const k of new Set([...ka, ...kb])) {
      if (!ka.includes(k)) diffs.push({ path: `${p}.${k}`, a: undefined, b: (b as Json)[k] });
      else if (!kb.includes(k)) diffs.push({ path: `${p}.${k}`, a: (a as Json)[k], b: undefined });
      else walk(`${p}.${k}`, (a as Json)[k], (b as Json)[k]);
    }
  } else if (a !== b) diffs.push({ path: p, a, b });
};
const show = (x: unknown): string => {
  const s = JSON.stringify(x);
  return s === undefined ? "(absent)" : s.length > 120 ? `${s.slice(0, 117)}...` : s;
};

const check = async (ep: string): Promise<boolean> => {
  const file = goldenPath(ep);
  const t0 = Date.now();
  if (update) {
    let g = await record(ep, STEPS[0]);
    let text = serialize(g);
    for (const step of STEPS.slice(1)) {
      if (text.length <= MAX_BYTES) break;
      g = await record(ep, step);
      text = serialize(g);
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log(`${ep}: golden written ${path.relative(repoRoot, file)} (${(text.length / 1e6).toFixed(2)} MB, ${(g.meta as Json).totalFrames} frames, FrameState every ${(g.meta as Json).stateStep}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    return true;
  }
  if (!fs.existsSync(file)) {
    console.error(`${ep}: no golden at ${path.relative(repoRoot, file)}; create it with --ep=${ep} --update`);
    return false;
  }
  const want = JSON.parse(fs.readFileSync(file, "utf8")) as Json;
  const got = JSON.parse(JSON.stringify(await record(ep, (want.meta as Json).stateStep as number))) as Json;
  diffs.length = 0;
  for (const k of ["meta", "timing", "static", "extras"]) walk(k, want[k], got[k]);
  const wf = want.frames as Json[];
  const gf = got.frames as Json[];
  if (wf.length !== gf.length) diffs.push({ path: "frames.length", a: wf.length, b: gf.length });
  for (let i = 0; i < Math.min(wf.length, gf.length); i++) walk(`frames[${i}]`, wf[i], gf[i]);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!diffs.length) {
    console.log(`${ep}: OK  ${wf.length} frames, tolerance ${TOL} (${secs} s)`);
    return true;
  }
  const frameOf = (p: string): number | undefined => {
    const m = /^frames\[(\d+)\]/.exec(p);
    return m ? (wf[Number(m[1])]?.f as number) : undefined;
  };
  const framesHit = [...new Set(diffs.map((d) => frameOf(d.path)).filter((x): x is number => x !== undefined))];
  console.error(`${ep}: FAIL  ${diffs.length} differing value(s)${framesHit.length ? ` in ${framesHit.length} frame(s) (frames ${Math.min(...framesHit)}..${Math.max(...framesHit)})` : ""}  (${secs} s)`);
  const report = (label: string, d: (typeof diffs)[number]): void => {
    const f = frameOf(d.path);
    console.error(`  ${label}: ${d.path}${f !== undefined ? `  (frame ${f}, ${(f / (want.meta as { fps: number }).fps).toFixed(2)} s)` : ""}\n    golden ${show(d.a)}\n    now    ${show(d.b)}`);
  };
  report("first diff", diffs[0]);
  const firstFrame = diffs.find((d) => frameOf(d.path) !== undefined);
  if (firstFrame && firstFrame !== diffs[0]) report("first differing frame", firstFrame);
  const sections = new Map<string, number>();
  for (const d of diffs) {
    const section = d.path.replace(/^frames\[\d+\]\./, "frames.").split(/[.[]/).slice(0, 2).join(".");
    sections.set(section, (sections.get(section) ?? 0) + 1);
  }
  console.error(`  where: ${[...sections].slice(0, 8).map(([k, n]) => `${k} x${n}`).join(", ")}`);
  console.error(`  intended change? re-run with --ep=${ep} --update (only with the human's OK) and review the golden diff.`);
  return false;
};

const eps = args.includes("--all") ? await episodesWithFixture() : (await episodesFromArgv(args)).map((e) => e.ep);
if (!eps.length) {
  console.error("usage: tsx scripts/choreo-golden.ts --ep=road-bike/ep01 [--ep=...] | --all  [--update]");
  process.exit(2);
}
let ok = true;
for (const ep of eps) ok = (await check(ep)) && ok;
process.exit(ok ? 0 : 1);
