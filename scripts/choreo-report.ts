// Review report for the pacing / comfort rules of an episode (no render): camera moves vs the bible look.camera limits, measured peak camera
// speed per frame, read time of every spec tag and callout (bible cards.min_read), and the beat timeline.
//   npx tsx scripts/choreo-report.ts [--ep=road-bike/ep02]   (default road-bike/ep01; uses out/.../paced_manifest.json when it exists)
import fs from "node:fs";
import path from "node:path";
import { anchorStageFade, boxesOverlap, calloutTagBox, calloutTagCentre, estimateLabelWidth, loadBible, type Box } from "../shared";
import { BRAND_END_HOLD_S } from "../shared/brand";
import { epArg, loadEpisodeModule } from "../shared/episodeModule";
import { buildTiming } from "./beat-timing";

const root = path.resolve(import.meta.dirname, "..");
const mod = await loadEpisodeModule(epArg());
const { episode, cardText, fps: FPS } = mod;
const timing = buildTiming(path.join(root, "out", mod.series, mod.slug, "en/manifest.json"), mod);
const bibleJson = JSON.parse(fs.readFileSync(path.join(root, "series", mod.series, "remotion/bible.generated.json"), "utf8"));
const bible = loadBible(bibleJson, "bible");
const cards = Object.fromEntries(episode.beats.map((b) => [b.id, (b.cards ?? []).map((c) => ({ type: c.type, text: cardText(c.text.en) }))]));
const callouts = Object.fromEntries(episode.beats.map((b) => [b.id, Object.fromEntries((b.callouts ?? []).map((c) => [c.part, cardText(c.text.en)]))]));
const ch = mod.buildChoreo({ timing, bible, cards, callouts, endHoldS: BRAND_END_HOLD_S });
const W = 1080;
const H = 1920;
const t = (f: number) => (f / FPS).toFixed(2).padStart(6);
const beatOf = (f: number) => [...timing.beats].reverse().find((b) => f >= b.startFrame)?.id ?? "-";
const mr = bible.cards.min_read ?? { min_s: 1.5, per_word_s: 0.3, plus_s: 0.5 };
const wordsOf = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const need = (text: string) => Math.max(mr.min_s, mr.per_word_s * wordsOf(text.replace("|", " ")) + mr.plus_s);

console.log(`total ${(timing.totalFrames / FPS).toFixed(1)} s (${timing.source})`);
console.log("\n== beats ==");
for (const b of timing.beats) console.log(`${b.id.padEnd(13)} ${t(b.startFrame)} - ${t(b.endFrame)}  speech ends ${t(b.speechEndFrame)}  words ${b.words.length}`);

console.log("\n== camera moves (limits: " + JSON.stringify(bible.look.camera) + ") ==");
for (const m of ch.cameraPlan(W, H)) {
  if (m.index === 0) continue;
  console.log(
    `#${String(m.index).padStart(2)} ${beatOf(m.arriveFrame).padEnd(13)} ${t(m.startFrame)} -> ${t(m.arriveFrame)}  move ${m.moveS.toFixed(2)} s (authored ${m.authoredMoveS.toFixed(2)}${m.stretched ? ", STRETCHED, needs " + m.needS.toFixed(2) : ""})  ${m.deg.toFixed(0)} deg  zoom ${m.zoom.toFixed(2)}  pan ${m.pan.toFixed(2)}  hold before ${m.holdBeforeS.toFixed(2)} s  az ${m.az} el ${m.el}`,
  );
}

// measured peak speeds over all frames (the camera as it is rendered, drift and follow-the-bike included)
let peakDeg = 0, peakZoom = 0, peakPan = 0, fDeg = 0, fZoom = 0, fPan = 0;
let still = 0;
let prev = ch.cameraOrbit(0, W, H);
const seg: number[] = [];
for (let f = 1; f < timing.totalFrames; f++) {
  const o = ch.cameraOrbit(f, W, H);
  const deg = Math.hypot(o.azimuth - prev.azimuth, o.elevation - prev.elevation) * FPS;
  const zoom = Math.abs(Math.log(o.distance / prev.distance)) * FPS;
  const pan = (Math.hypot(o.target[0] - prev.target[0], o.target[1] - prev.target[1], o.target[2] - prev.target[2]) / o.distance) * FPS;
  if (deg > peakDeg) [peakDeg, fDeg] = [deg, f];
  if (zoom > peakZoom) [peakZoom, fZoom] = [zoom, f];
  if (pan > peakPan) [peakPan, fPan] = [pan, f];
  if (deg < 0.5 && zoom < 0.02 && pan < 0.02) still++;
  seg.push(deg);
  prev = o;
}
console.log(`\nmeasured peak: orbit ${peakDeg.toFixed(1)} deg/s @${t(fDeg)} s, zoom ${peakZoom.toFixed(2)} /s @${t(fZoom)} s, pan ${peakPan.toFixed(2)} /s @${t(fPan)} s; camera nearly still ${((still / timing.totalFrames) * 100).toFixed(0)} % of the frames`);

console.log("\n== spec tags (read time = max(min_s, per_word_s * words + plus_s)) ==");
const nextStart = (i: number) => ch.cards[i + 1]?.start ?? Infinity;
ch.cards.forEach((c, i) => {
  const dur = (c.end - c.start) / FPS;
  const n = need(c.text);
  console.log(`${beatOf(c.start).padEnd(13)} ${t(c.start)} - ${t(c.end)}  ${dur.toFixed(2)} s (needs ${n.toFixed(2)}) ${dur + 0.01 >= n ? "ok" : "TOO SHORT"}${c.end > nextStart(i) ? "  OVERLAPS NEXT CARD" : ""}  "${c.text}"`);
});
console.log("\n== callouts ==");
ch.callouts.forEach((c) => {
  const dur = (c.end - c.start) / FPS;
  const n = need(c.label);
  console.log(`${beatOf(c.start).padEnd(13)} ${t(c.start)} - ${t(c.end)}  ${dur.toFixed(2)} s (needs ${n.toFixed(2)}) ${dur + 0.01 >= n ? "ok" : "TOO SHORT"}  "${c.label}" on ${c.anchor}`);
});

// ---- callout check: (1) a visible callout's anchor is inside the stage zone (the episode fades a callout whose anchor leaves it: reported here, because the
// viewer then loses the callout before its read time is up); (2) no two visible callouts' tags overlap. Tag widths are estimated (the font cannot be measured here).
console.log("\n== callout check (anchor inside the stage zone, no overlapping tags) ==");
let problems = 0;
const range = (fs: number[]): string => {
  const out: string[] = [];
  let a = fs[0], p = fs[0];
  for (const f of [...fs.slice(1), Infinity]) {
    if (f !== p + 1) {
      out.push(a === p ? t(a).trim() : `${t(a).trim()}-${t(p).trim()}`);
      a = f;
    }
    p = f;
  }
  return out.join(", ") + " s";
};
const fontPx = bible.cards.callout.font_px;
const safe = bible.safe_zones;
const POP = 9; // frames until the tag has popped in (see <Callout>)
const live = (c: (typeof ch.callouts)[number], f: number) => f >= c.start && f <= c.end;
const tagBox = (c: (typeof ch.callouts)[number], f: number): { box: Box; fade: number } => {
  const a = ch.calloutAnchor(c.anchor, f, W, H);
  const size = calloutTagBox(estimateLabelWidth(c.label, fontPx), fontPx);
  const [cx, cy] = calloutTagCentre(a.screen, c.offset, size, W, H, safe);
  return { box: { cx, cy, w: size.w, h: size.h }, fade: anchorStageFade(a.screen, W, H, safe) };
};
ch.callouts.forEach((c, i) => {
  const off: number[] = [];
  for (let f = c.start; f <= c.end; f++) if (anchorStageFade(ch.calloutAnchor(c.anchor, f, W, H).screen, W, H, safe) < 0.5) off.push(f);
  if (off.length) {
    problems++;
    console.log(`ANCHOR OFF-SCREEN  ${beatOf(c.start).padEnd(13)} "${c.label}" on ${c.anchor}: anchor outside the stage zone for ${off.length} frames (${range(off)})`);
  }
  for (let j = i + 1; j < ch.callouts.length; j++) {
    const d = ch.callouts[j];
    const hit: number[] = [];
    for (let f = Math.max(c.start, d.start) + POP; f <= Math.min(c.end, d.end); f++) {
      const a = tagBox(c, f);
      const b = tagBox(d, f);
      if (a.fade > 0.3 && b.fade > 0.3 && boxesOverlap(a.box, b.box)) hit.push(f);
    }
    if (hit.length) {
      problems++;
      console.log(`TAGS OVERLAP       ${beatOf(hit[0]).padEnd(13)} "${c.label}" x "${d.label}" for ${hit.length} frames (${range(hit)})`);
    }
  }
});
console.log(problems ? `callout check: ${problems} problem(s)` : `callout check: ok (${ch.callouts.length} callouts: every anchor inside the stage zone for its whole read time, no overlapping tags)`);
void live;
process.exit(problems ? 1 : 0);
