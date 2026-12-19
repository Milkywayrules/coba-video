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
`choreo-report.ts` loads the episode's `remotion/<epNN>/module.ts` (contract: `shared/episodeModule.ts`); default ep01.

Spikes are not failures: look at each flagged second; intended reveals are fine (Ep01's 0.5, 10.5, 23.5, 37.5 s are).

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
