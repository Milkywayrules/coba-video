# coba-video

AI-made short-form explainer videos (YouTube Shorts, TikTok, Reels), target 140 s (soft), hard cap 170 s, recap, teaser and brand closer included; vertical 9:16.
Over the soft cap the human decides case by case.
A human picks the topics and approves the work. AI does the rest: script, voice, 3D animation, captions, assembly.

## Layout

```
coba-video/
├── series/                  one folder per series or title
│   └── road-bike/           "How a Road Bike Works"
│       ├── bible/           series identity: style, voice, canon, episode template
│       ├── episodes/        one folder per episode (episode.yaml = script + beats)
│       └── remotion/        series-specific 3D parts and scenes
├── shared/                  Remotion components reused by every series (captions, cards, camera, toon look, brand layer)
├── pipeline/                Python: voice.py (TTS + ASR check → manifest), vc.py (voice conversion), pace.py (breathing room, no re-TTS)
├── scripts/                 render, storyboard, model sheets, QA checks, release staging, bible → JSON
├── docs/                    SYSTEM (how it works), GLOSSARY, LESSONS, STORY-PATTERNS, PRODUCTION-GLOSSARY
├── src/                     Remotion entry: Root auto-registers every series/<slug>/remotion/index.tsx
├── public/                  fonts (OFL) and self-generated SFX
├── brand.yaml               brand layer for ALL series: watermarks, brand closer, tagline
└── .claude/                 project skills (/new-episode, /narrate, /render, /qa, ...) and agents
```

A new series = a new folder under `series/` with its own `bible/`. Nothing in one series' bible applies to another.

## Pipeline (per episode, per language)

1. `episode.yaml` holds the beats: narration per language, what is on screen, on-screen cards.
2. TTS each beat (VoxCPM2, cloned from the casting sample) → audio clips + beat durations (the timing manifest).
   Then voice conversion (`pipeline/vc.py`, Chatterbox VC) re-voices each beat to the same casting sample (`voice.convert` in the bible).
   Order: `voice.py` → `vc.py` → `pace.py` → render.
3. ASR (faster-whisper) on each take (re-run on the converted audio by `vc.py`) → word timestamps for the captions + a word-error check against the script.
4. Pacing adds breathing room (no re-TTS). Remotion renders the visuals; each beat stretches to its narration.
5. Remotion encodes video + voice + sparse SFX (no music); loudness → -14 LUFS. The publish kit (one caption,
   YouTube title, hashtags, cover) is written next to the episode (`publish.md`). No AI-disclosure line (human decision).

## Stack (all free / open source, commercial use allowed)

| Part | Tool |
|---|---|
| Visuals | Remotion 4.x + React Three Fiber (toon-shaded 3D, code-built parts) |
| Voice | VoxCPM2 (Apache-2.0) TTS, cloned from the casting sample in the series bible, then Chatterbox voice conversion (MIT) |
| Captions / ASR check | faster-whisper word timestamps |
| SFX | self-generated (`scripts/make-sfx.py`), no samples |
| Assembly / loudness | Remotion encoder + ffmpeg (loudnorm, checks) |

Rendered videos are not committed (`out/` is gitignored).

## Visuals: run it

```
npm install
npm run bible        # series/<slug>/bible/series.yaml -> series/<slug>/remotion/bible.generated.json (commit the JSON)
npm run fonts        # only if public/fonts is missing: download the OFL fonts the bible names
npm run studio       # live preview
npm run still  -- RoadBike-Hero out/hero.png --frame=0
npm run render:ep -- --ep=road-bike/ep02 --concurrency=3      # full episode (see scripts/render-episode.ts)
```

### Episodes with real narration

An episode composition (e.g. `RoadBike-Ep01`, `series/road-bike/remotion/ep01/`) is driven by the voice pipeline's output
`out/<series>/<episode>/<lang>/manifest.json` (+ `beats/*.wav`): `calculateMetadata` sets the length, every beat starts when its
narration starts, the Captions use the word timings, and the actions inside a beat hang on spoken words (`cueFrame` in
`shared/narration.tsx`). Without a manifest it falls back to estimated durations. **Pacing:** `pipeline/pace.py` (run by
`render-episode.ts`, no TTS) adds silence after sentences and beats (bible `pacing:`, per-beat `pause_before_ms` (cold open) / `pause_after_ms` / `reveal` in
`episode.yaml`) and writes `paced/<beat>.wav` + `paced_manifest.json`, which the composition prefers over `manifest.json`
(only the plain manifest uses `pause_between_beats_ms`). **Brand layer** (all series): `brand.yaml` at the repo root -> `shared/brand.tsx` (`Watermarks` from frame 0, `BrandCloser` (tagline -> CTA -> handle, staggered stack push, no boxes, soft scrim, one landing tock each) in an extra `end_hold_s` at the end (5.0 s; Ep01 pins 3.0 s in its own module); self-generated SFX: `python3 scripts/make-sfx.py`; `npm run bible` generates `shared/brand.generated.json`). `scripts/spike-check.py <video>` runs the per-second frame-difference spike check. `npx tsx scripts/choreo-report.ts --ep=road-bike/ep02` prints camera moves vs the bible
`look.camera` limits, read times of tags/callouts and the beat timeline (with the closer hold the episode pins in its `module.ts`).

```
npm run render:ep -- --ep=road-bike/ep02                  # video -> out/road-bike/ep02-the-click/en/ep02_en.mp4 (h264 + AAC)
npm run render:ep -- --ep=road-bike/ep02 --still=600     # one frame -> out/ep02_storyboard/ep02_en_f00600.png
npm run render:ep -- --ep=road-bike/ep02 --concurrency=3 --scale=0.5   # anything else is passed on to `remotion render`
npm run render:ep -- --ep=road-bike/ep02 --rough-cut --concurrency=3   # rough cut: 540x960, 30 fps, x264 veryfast, loudnorm -14 LUFS -> ep02_en_roughcut.mp4
npm run render:ep -- --ep=road-bike/ep02 --rough-cut --beats=hook,recap   # only those beats' frames; ONE FILE PER BEAT: ep02_en_roughcut_beat_<id>.mp4
npm run render:ep -- --ep=road-bike/ep02 --rough-cut --dry-run   # prints the composition id, narration folders and output file, runs nothing
npm run link:narration -- --ep=road-bike/ep02 && npm run studio  # make the narration visible to the Studio
```

Every script that works on one episode takes `--ep=<series>/<epNN>` (the full slug `road-bike/ep02-the-click` works too) and `--lang=<code>` (default `en`);
`scripts/lib/episodeArgs.ts` resolves series, episode folder, composition id (from the episode's `module.ts`), narration folders and output paths.
There is **no default episode**: without `--ep` a script stops and lists the episodes that exist. `render-episode.ts` still accepts the old
`--series=<s> --episode=<slug> [--id=<Comp>]` for one release and prints a deprecation warning. (The Python pipeline CLIs `voice.py`, `vc.py`, `pace.py` still take a positional episode folder.)

`scripts/render-episode.ts` symlinks the narration folder into `public/narration/<series>/<episode>/<lang>` (git-ignored; the audio is
never copied or committed) so `staticFile()` can reach it, regenerates the bible/episode JSON, then renders.

Beat ranges come from the narration manifest with the same timing code as the composition (`scripts/beat-timing.ts`), so a
beat re-render matches the same frames of the full render. `--beats` also works without `--rough-cut` (full resolution, no loudnorm).

Model sheet (review level 2a): `npx tsx scripts/model-sheet.ts [--only=wheels,brakes] [--out=out/model-sheet]` renders `RoadBike-ModelSheet` stills (road-bike only for now) (one isolated part each)
and lays them out as `<out>/sheet_<group>.jpg` (rows = parts; columns = solid side / three-quarter / close-up, ghost, highlight).

Storyboard (review level 2b; real key frames from the 3D scene, made by `scripts/storyboard.ts --ep=road-bike/ep02 --frames=a,b,c --out=out/storyboard_rNN` or `scripts/review-storyboard.ts jobs.json --ep=road-bike/ep02`; for a composition that is not an episode (Hero, ModelSheet) pass `--id=<Comp>` instead of `--ep`). It writes only PNGs; add `--prep` after a narration or episode.yaml change to re-link that episode's narration and re-run bible first.

A series registers compositions by exporting `compositions` from `series/<slug>/remotion/index.tsx`;
`src/Root.tsx` picks every series up automatically. Shared building blocks (toon material + outlines, stage,
spec-tag cards, callouts, captions, gear/chain geometry, the Ghost/Focus/Highlight system) live in `shared/`.
`remotion.config.ts` uses the preinstalled Chromium when present and falls back to Remotion's own download.

### Reference bike + focus system

`series/road-bike/remotion/bike/` is a complete procedural road bike (real mm dimensions, one component per part,
stable part ids in `parts.ts`). Every scene reuses it and drives it from the frame:

```tsx
<Bike timeline={[{ frame: 0, states: { "*": "solid" } },
                 { frame: 30, states: { drivetrain: "solid", "*": "ghost" } },   // ids or groups, "*" = rest
                 { frame: 120, states: { drivetrain: "solid", "*": "hidden" } }]}
      highlight={[{ ids: ["chainring_big"], from: 75, to: 129 }]} />
```

Looks (ghost, highlight, rim light, min edge contrast, safe zones, materials) come from the bible; nothing is hard-coded.
Check edge contrast of dark parts: render a still and its id pass (`--props='{"idPass":true}'`), then
`npx tsx scripts/part-ids.ts --json > ids.json` and `python3 scripts/edge-contrast.py final.png idpass.png ids.json`.
