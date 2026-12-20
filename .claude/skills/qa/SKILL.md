---
name: qa
description: Run coba-video's automatic checks and Claude's own visual review on a rough cut or final video before the human sees it - format, loudness, true peak, frame-difference spikes, camera speed, callout and card read times, and a frame-strip look. Use after every render that goes to the human.
---

# /qa `<video.mp4> [--final]`

## 1. Automatic (no tokens)

```bash
scripts/qa-video.sh <video.mp4> [--final]     # size/fps/pix_fmt/audio/duration, -14 LUFS ±0.5, TP ≤ -1 dBTP, duration 15–170 s (hard cap), file < 100 MiB, spikes
npx tsx scripts/choreo-report.ts --ep=road-bike/ep02   # camera moves vs bible look.camera limits, card + callout read times, callout anchors
```
`choreo-report.ts` loads the episode's `remotion/<epNN>/module.ts` (contract: `shared/episodeModule.ts`) and uses the closer hold that module pins (Ep01 3 s, Ep02 5 s). `--ep=<series>/<epNN>` is required (no default episode; parser: `scripts/lib/episodeArgs.ts`).

Spikes are not failures: look at each flagged second; intended reveals are fine (Ep01's 0.5, 10.5, 23.5, 37.5 s are).

## Regression gate (code changed, published episodes must not)

Ep01 (published) and Ep02 (approved) must render exactly the same after any refactor of shared code, choreo, bible or brand.

```bash
npm test            # Tier 0, seconds: numeric golden of every episode's choreography (tests/golden/<series>/<ep>.json) vs the code now
npm run regress     # Tier 1, minutes: ~40 stills per episode at 540x960 vs a baseline rendered from the commit in tests/regress-base.txt
```
- Run `npm test` after **any** code change. Run `npm run regress` before committing changes to `shared/`, `bike/`, an episode's `choreo.ts`/composition, `series.yaml` or `brand.yaml`.
- Both exit non-zero on a difference and print where (first frame + path / diff PNGs in `out/regress/<ep>/diff/`). A diff is a bug until the human says the change is intended.
- `--update` (golden) and a new `tests/regress-base.txt` / `--base=<commit>` (stills) rewrite what "correct" means: only with the human's OK, and in the same commit as the intended change.
- Inputs are committed (`series/*/episodes/*/fixtures/paced_manifest.json`; refresh it with the golden when the narration is re-paced). Baseline stills stay in `out/` (not in git) and are rebuilt from a temporary git worktree.

## 2. Visual review (Claude)

- Contact sheet of the whole video (one frame per 4 s) and consecutive-frame strips (6 frames) for every changed beat.
- Check against `docs/LESSONS.md` and the bible: the subject being explained is solid (never ghost); callouts only while
  their anchor is on screen; nothing important outside the safe zones; no hard-edged ghost slabs near the lens; whole
  subject in frame after pull-backs; captions readable; watermarks in place; no white flashes on ghost→solid.
- Facts: every on-screen number matches `episode.yaml` and the sources.

## 3. Report

PASS/FAIL per check with the numbers, the frames you looked at, and anything you'd still change. Only pass it to the
human when it passes or when you name the remaining flaw and why it's acceptable.

## Hand-off to the human

After your own final review, end the report with "Fixed before you saw it" and "Proposals" (corrections + upgrades, max 3, with cost and your pick; "none" is fine). See CLAUDE.md, review levels.
