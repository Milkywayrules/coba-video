# CODEMAP: where things are (for AI agents)

One line per thing: what it does, key exports, who calls it. Read README.md, CLAUDE.md, docs/SYSTEM.md for the why.
Rule of the repo: Remotion code is a pure function of the frame; timing hangs on spoken words; the bible is law.
State of the code: only road-bike exists. `shared/` is series-neutral and imports nothing from `series/`. An episode folder imports only `shared/` and its series' `bike/` (never another episode's folder).

## Data flow in one paragraph
`series/<s>/episodes/<ep>/episode.yaml` + `series/<s>/bible/series.yaml` + `brand.yaml` --`npm run bible` (scripts/bible.ts)--> committed JSON
(`series/<s>/remotion/bible.generated.json`, `series/<s>/remotion/episodes/<ep>.generated.json`, `shared/brand.generated.json`).
`pipeline/voice.py` -> `vc.py` -> `pace.py` write `out/<s>/<ep>/<lang>/{manifest,paced_manifest}.json` + wavs. `scripts/render-episode.ts` links that folder
to `public/narration/...`; the episode composition's `calculateMetadata` loads it (`shared/narration.tsx`) and `buildChoreo` turns timing into per-frame state.

## Root files
- `package.json`: scripts `bible`, `fonts`, `studio`, `render`, `still`, `render:ep` (needs `--ep=`), `link:narration` (needs `--ep=`), `typecheck`, `test` (Tier 0), `regress` (Tier 1).
- `remotion.config.ts`: browser (preinstalled Chromium), GL = angle (CPU), h264, crf 18, png frames.
- `tsconfig.json`: strict; includes `src shared scripts series/*/remotion`. `npx tsc --noEmit` is clean.
- `brand.yaml`: repo-wide brand layer (handle, watermarks, closer stack, `end_hold_s`, closer sfx). Schema: `shared/brandSchema.ts`.
- `src/index.ts` registerRoot; `src/Root.tsx` auto-registers every `series/*/remotion/index.tsx` `compositions` (webpack `require.context`).
- `.github/workflows/release-from-staging.yml`: creates the draft GitHub release from a `release-staging/<tag>` branch (called by `scripts/stage-release.sh`).

## shared/ (Remotion components + pure math, every series)
Barrel: `shared/index.ts` (everything is imported from `"../../../../shared"`).
- `bibleSchema.ts` zod schema of `series.yaml` (`parseBible`, `Bible`); `bible.tsx` `loadBible`, `BibleProvider`, `useBible`, `backdropCss`, `withOverride` (review-only look overrides). Callers: every component, scripts/bible.ts.
- `brandSchema.ts` / `brand.tsx`: `Watermarks`, `BrandCloser`, `BRAND_END_HOLD_S`, `brandTagline`. Called by every episode composition.
- `narration.tsx`: manifest -> frames. `buildTiming`, `loadManifest`, `NarrationAudio`, `cueFrame` (frame of a spoken word), `pacedOffsetS` (raw-narration time -> paced time). Called by Ep composition, choreo, scripts/beat-timing.ts.
- `camera.ts`: `orbitPose`, `fitOrbit` (fit points into the stage rect), `lerpOrbit`, `projectToScreen`, `projectedRadius`, `stageRect`. Called by choreo (camera) and callouts.
- `calloutLayout.ts` pure tag placement + overlap + `anchorStageFade`; `Callout.tsx` the leader line + tag. Called by Ep compositions and scripts/choreo-report.ts.
- `Captions.tsx`: `Captions` (1-3 word chunks, active word, optional `pulseAt`), `chunkWords`. `SpecTagCard.tsx` title/stat/alert card (+ `countUp`). `RecapCard.tsx` checklist card.
- `focus.tsx`: the Ghost / Focus / Highlight system: `FocusProvider`, `FocusPart`, `Ghost`, `Highlight`, `FocusKeyframe`, `HighlightSpan`, `registerPartIds`, `idColorFor` (id pass). Called by every 3D part.
- `toon.tsx`: toon material + screen-space outline hull (`ToonMesh`, `useToonMaterials`, ghost uniforms). Every 3D thing goes through it.
- `Scene3D.tsx` R3F canvas (light, shadows, camera pose); `Stage.tsx` road slab, `FloorGrid`, `BackdropGrain`, `ContactShadow`.
- `gear.ts` / `Gear.tsx` sprocket geometry (1 unit = 100 mm, `MM`); `chain.ts` / `Chain.tsx` chain path + instanced chain.
- `fonts.ts` font loading (`fontFamily`, `useFontsReady`, files in `public/fonts`). `ModelSheet.tsx` generic isolated-part framing.
- `series.ts`: `SeriesComposition` / `SeriesModule` (what a series `index.tsx` exports).
- `tracks.ts`: `track/ease/prog/lerp/smooth/dropK` generic animation helpers (pure functions of the frame). `choreoTypes.ts`: `CardSpec` (spec tags + the `recap` card), `CalloutSpec`, `CameraMove`, `BuildOptions` shared by every episode's `choreo.ts`. Both are imported by path (`shared/tracks`, `shared/choreoTypes`), not through the barrel.
- `episodeModule.ts`: `EpisodeModule` contract (`compositionId`, `slug`, `tailS`, `buildChoreo`, ...) + `loadEpisodeModule("road-bike/ep02")`, `ReviewChoreo` (the part of a choreo the review scripts use). The `--ep=` parsing is in `scripts/lib/episodeArgs.ts`.

## series/road-bike/bible/ (series law)
- `series.yaml`: palette, materials, look (incl. `look.camera` limits), ghost, highlight, typography, cards (`min_read`), captions, overlays, safe_zones, sfx, voice, pacing. Validated by `bibleSchema.ts`.
- `canon.md` facts already stated on screen; `episode-template.md` build-from-zero beats; `roadmap.md` episode list + status; `voices/` reference clips (README inside).

## series/road-bike/episodes/<ep>/
- `episode.yaml`: status, research gate, beats (`say`, `cards`, `callouts`, `pause_*_ms`, `reveal`), `closer_cta`. Read by `bible.ts`, `voice.py`, `pace.py`. `publish.md`: caption, title, hashtags.

## series/road-bike/remotion/ (road-bike scenes)
- `index.tsx`: `compositions` = Hero, Ep01, Ep02, ModelSheet (register a new episode here). `Hero.tsx` one-still design review. `ModelSheet.tsx` series wrapper of shared ModelSheet.
- `bible.generated.json`, `episodes/*.generated.json`: generated, committed, do not edit.
- `bike/` (the reference bike, one component per part): `parts.ts` (`PART_IDS`, `PART_TAGS`: stable ids = vocabulary of episode.yaml), `dims.ts` (mm numbers, `DIMS`), `anchors.ts` (`PART_ANCHORS` for callouts, `*_POINTS` for camera fit), `Bike.tsx` (assembles; props = focus timeline, wheel/crank angles, `drive`, `freehub`), `Frameset/Wheel/Drivetrain/Brakes/Cockpit.tsx`, `Freehub.tsx` + `freehubDims.ts` (Ep02 internals + pure pawl math), `HighWheeler.tsx` (penny-farthing gag, both episodes), `driveline.ts` (chain layouts, `DriveSpec`), `geom.ts` geometry helpers, `BikePart.tsx` (part wrapper + offsets), `hooks.ts`, `index.ts` barrel.
- `ep01/` (published): `Ep01.tsx` composition + `ep01Metadata`; `choreo.ts` `buildChoreo` (~900 lines: cues, focus, camera shots, cards, callouts, `frame()`); `episode.ts` script JSON typed; `module.ts` `episodeModule` (pins 3 s closer hold); `overlays.tsx` DotsGrid; `props3d.tsx` Ruler, Sparks, FreehubCore, HubGlow; 
- `ep02/` (done): same file set. `Ep02.tsx` (+`retimeTicks`, SFX), `choreo.ts` (~1000 lines), `overlays.tsx` ToothCounter, TickRings; `props3d.tsx` WaveRing, BlurRing, DenseRing, GreaseDrop, ThreadHelix, ArcSweep; `module.ts` (follows brand `end_hold_s`).

## scripts/ (all run from repo root)
- `bible.ts` (`npm run bible`): yaml -> committed JSON, validates bible/brand/episode. Called by render:ep, studio, render, storyboard `--prep`.
- `lib/episodeArgs.ts`: the one parser for `--ep=<series>/<epNN>` (or the full slug) + `--lang` (default en): `episodeFromArgv`, `episodesFromArgv`, `resolveEpisode` -> series, slug, `compositionId` (from the episode's `module.ts`), narration folders (`narrationSrc` out/..., `narrationLink` public/narration/..., `narrationDirProp`), `defaultVideoOut`/`defaultStillOut`/`beatOut`. No `--ep` (or an unknown one) is an error listing the episodes; there is no default episode.
- `render-episode.ts` (`npm run render:ep`, `link:narration`): pace -> link narration -> bible -> `remotion render|still`; flags `--ep --lang --still --out --rough-cut --beats --no-pace --link-only --dry-run` (prints composition id, narration folders, output files and stops), rest passes to remotion. Deprecated for one release: `--series --episode --id` (warn, then work).
- `beat-timing.ts`: beat frame ranges exactly like the composition (used by `--beats`, `choreo-report.ts`).
- **Regression gate** (`npm test` = `choreo-golden.ts --all`: numeric golden `tests/golden/<series>/<ep>.json` from committed `episodes/<ep>/fixtures/paced_manifest.json`; `npm run regress` = `regress-stills.ts --all`: ~40 stills vs baseline from `tests/regress-base.txt`, diff by `image-diff.py`; shared loaders `episode-context.ts`, `still-session.ts`, `lib/episodeArgs.ts` (`--ep=` is required); see `.claude/skills/qa/SKILL.md`).
- `choreo-report.ts` (`--ep=road-bike/ep02`; closer hold from the episode's `module.ts` like choreo-golden): no-render check of camera limits, card/callout read time, callout anchors/overlap; exit 1 on problems.
- `storyboard.ts` (`--ep --frames --out --scale --props --prep`; `--id=<Comp>` instead of `--ep` for Hero/ModelSheet; `--prep` links the chosen episode): stills of one composition. `review-storyboard.ts jobs.json --ep=...`: stills with per-job props.
- `still-session.ts`: the one home of the bundle + headless Chromium (`/opt/pw-browsers/...`, or `REMOTION_BROWSER_EXECUTABLE`) + `renderStill` boilerplate (`bundleProject`, `openStillBrowser`, `stillRenderer`, `renderStills`, `chromiumVersion`); used by storyboard, review-storyboard, model-sheet, regress-stills.
- `model-sheet.ts` + `model-sheet-compose.py`: per-part sheets (GROUPS table is road-bike specific). `part-ids.ts` id-pass colors. `edge-contrast.py` edge contrast from still + id pass.
- `qa-video.sh <mp4> [--final]`: format, duration, LUFS, true peak, then `spike-check.py` (frame-difference spikes).
- `make-sfx.py`: generates every file in `public/sfx/`. `fonts.ts` (`npm run fonts`): downloads OFL fonts. `stage-release.sh`: builds the release-staging branch.

## pipeline/ (Python; see pipeline/README.md)
- `voice.py` TTS (VoxCPM2) + faster-whisper check -> `manifest.json`. `vc.py` voice conversion per beat. `pace.py` adds silence -> `paced_manifest.json` + `paced/*.wav` (run by render-episode.ts).

## .claude/ (workflow)
- Skills (`.claude/skills/<name>/SKILL.md`): `new-series`, `voice-casting`, `new-episode`, `narrate`, `render`, `qa`, `publish-kit`, `release`, `status`, `unify` (repo-wide wording sweep, terms in `docs/unify-terms.yaml`).
- Agents (`.claude/agents/`): `fact-checker` (research gate), `parts-modeler` (new parts + model sheet), `scene-builder` (choreography + storyboard; it names Ep01 as the model: copy Ep02 instead, see audit).
- Docs: `docs/SYSTEM.md` pipeline + status, `GLOSSARY.md` on-screen names, `LESSONS.md` review rules, `STORY-PATTERNS.md`, `PRODUCTION-GLOSSARY.md`, `unify-terms.yaml`.

## Where to change X
- **New 3D part**: id in `series/road-bike/remotion/bike/parts.ts`, numbers in `dims.ts`, component in `bike/<Group>.tsx` wrapped in `FocusPart`, mounted in `bike/Bike.tsx`, anchor in `bike/anchors.ts`, row in `scripts/model-sheet.ts` GROUPS. Prove with `npx tsx scripts/model-sheet.ts --only=<group>`.
- **New 3D prop (no part id)**: `ep0N/props3d.tsx`, mounted in `Ep0N.tsx`.
- **New episode**: `/new-episode` (episode.yaml) -> `/narrate` -> copy `ep02/` to `ep0N/` (`Ep0N.tsx`, `choreo.ts`, `episode.ts` pointing at `../episodes/<slug>.generated.json`, `module.ts`, overlays/props3d as needed) -> register in `series/<s>/remotion/index.tsx` (EP0N_ID / FPS / NARRATION_DIR / metadata) -> `npm run bible` -> `npx tsx scripts/choreo-report.ts --ep=<s>/ep0N` -> storyboard. Pin `end_hold_s` in `module.ts` if the episode will be published.
- **New series**: `/new-series` creates `series/<slug>/bible/` (copy `series.yaml` keys from road-bike; slug must equal folder), `series/<slug>/remotion/index.tsx` exporting `compositions` (auto-registered by `src/Root.tsx`), own part library. Scripts that still assume road-bike: `scripts/model-sheet.ts` (GROUPS + composition id), `part-ids.ts`. Episode scripts take `--ep=<series>/<epNN>` and need no edit.
- **New SFX**: synthesize in `scripts/make-sfx.py` (writes `public/sfx/*.wav`, committed), play with `<Sequence><Audio src={staticFile("sfx/x.wav")} volume=.../></Sequence>` in the episode composition (volumes are hard-coded in `Ep01.tsx`/`Ep02.tsx` today), list it under `sfx:` in `series.yaml`. Closer tock: `brand.yaml closer.sfx`.
- **Captions style**: values in `series.yaml captions:` / `overlays:`; code in `shared/Captions.tsx`. Per-word pop: `pulseAt` prop (Ep02 passes it). Never hard-code colors; add them to the bible first.
- **Card / callout look**: `series.yaml cards:` + `shared/SpecTagCard.tsx`, `Callout.tsx`, `RecapCard.tsx`; read time rule `cards.min_read`; callout placement `shared/calloutLayout.ts`. Content: `episode.yaml` beats; timing/placement: `ep0N/choreo.ts` (`cardStart`, `calloutPlan`).
- **Camera move**: add a `Shot` to the `shots` array in `ep0N/choreo.ts` (`at` = arrival frame from `cue()`, `move`, `pts`, `az`, `el`, `fill`, `top/bottom`, `drift`). Limits come from `series.yaml look.camera`; moves are auto-stretched. Check with `choreo-report.ts`. The rig itself (orbitOf/moveNeeds/movePlan) is copied in both choreo files: change both until it is extracted.
- **Ghost / focus timing**: `L1` pushes (`push(frame, solid, ghost)`) in `choreo.ts`; look of Ghost in `series.yaml ghost:`; shader in `shared/toon.tsx`, `focus.tsx`.
- **Brand closer / watermark**: `brand.yaml` (+ `shared/brand.tsx`). Changing `end_hold_s` re-times every episode that does not pin it (Ep01 pins 3.0).
- **Render flags**: `scripts/render-episode.ts` (flag table in its header); global encode settings in `remotion.config.ts`; env `REMOTION_GL`, `REMOTION_CONCURRENCY`, `REMOTION_BROWSER_EXECUTABLE`. Ep02: `npm run render:ep -- --ep=road-bike/ep02 --rough-cut` (add `--dry-run` to see the paths first).
- **QA checks**: video-level `scripts/qa-video.sh`, `spike-check.py`; choreography-level `scripts/choreo-report.ts`; look-level `edge-contrast.py` + `part-ids.ts`; schema-level `npm run bible`, `npm run typecheck`. Add new hard checks to `qa-video.sh` and mention them in `.claude/skills/qa/SKILL.md`.
- **Pacing / voice**: bible `pacing:` / `voice:` + per-beat `pause_*_ms` in episode.yaml; code in `pipeline/pace.py`, `voice.py`, `vc.py`.
- **Publish / release**: `ep0N/publish.md` via `/publish-kit`; `scripts/stage-release.sh` via `/release`.
