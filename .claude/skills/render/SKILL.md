---
name: render
description: Render coba-video review material and videos - model sheets (level 2a), storyboards (level 2b), rough cuts = half-resolution (level 3), single beats after feedback, and the full-resolution final cut (level 4). Use for "render the rough cut", "re-render beat X", "make the final", "show me stills".
---

# /render `<what>`

Rendering is scripts, not AI: re-rendering costs CPU time, not tokens. CPU only (SwiftShader); always `--concurrency=3`.
Times on this machine: a rough cut ~10–15 min, the final ~15–25 min, one beat ~1–2 min.

| Level | Command | Output |
|---|---|---|
| 2a model sheet | `npx tsx scripts/model-sheet.ts --only=<group> --out=out/model-sheet_rNN` | `sheet_<group>.jpg`: each new part solid / ghost / highlight, 3 views |
| 2b storyboard (real key frames) | `npx tsx scripts/storyboard.ts --ep=<series>/<epNN> --frames=a,b,c --out=out/storyboard_rNN` or `scripts/review-storyboard.ts jobs.json --ep=<series>/<epNN>` (non-episode composition: `--id=<Comp>`) | key frames from the 3D scene (`f<frame>.png`); add `--prep` after narration or episode.yaml changes |
| 3 rough cut | `npm run render:ep -- --ep=<series>/<epNN> --rough-cut --concurrency=3` | `<epNN>_en_roughcut.mp4` (540x960, -14 LUFS) |
| feedback on beats | `npm run render:ep -- --ep=<series>/<epNN> --rough-cut --beats=id1,id2 --no-pace` | `_beat_<id>.mp4` |
| 4 final cut | see below | `<NNN>-<NN>_<slug>_en_final_vNNN.mp4` |

Add `--dry-run` to any `render:ep` line to print the composition id, narration folders and output file first (nothing runs). `--ep` is required (no default episode); the old `--series/--episode/--id` flags still work for one release with a warning.

Version every file the human sees: rename rough cuts to `..._roughcut_vNNN.mp4`, never overwrite a version the human reviewed.

## Final (level 4)

The full-resolution render does NOT normalise loudness. Do:
```bash
npm run render:ep -- --ep=<series>/<epNN> --no-pace --concurrency=3 --out=<dir>/final_raw.mp4 --crf=18 --x264-preset=medium
ffmpeg -i <dir>/final_raw.mp4 -af alimiter=limit=0.708:attack=2:release=50:level=0,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null -     # pass 1 (after the -3 dBFS peak limiter): read measured_*
ffmpeg -y -i <dir>/final_raw.mp4 -c:v copy -af alimiter=limit=0.708:attack=2:release=50:level=0,loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=..:measured_TP=..:measured_LRA=..:measured_thresh=..:offset=..:linear=true \
  -ar 48000 -c:a aac -b:a 192k -movflags +faststart <dir>/<NNN>-<NN>_<slug>_en_final_vNNN.mp4
rm <dir>/final_raw.mp4
# The limiter is the same one render-episode.ts puts in front of the rough cut's loudness pass (PEAK_LIMIT): the narration beats peak at about
# -0.2 dBFS, so without it the linear gain has no room under TP -1.5 (Ep03 rough cut: +2.1 dBTP).
# If pass 1 says normalization_type "dynamic" (not enough peak room for the gain), skip loudnorm and apply the gain
# linearly instead: -af volume=<X>dB with X = whatever keeps true peak <= -1.5 dBTP (Ep02: +0.3 dB -> -14.2 LUFS, in QA range).
```
Then run /qa. The file must stay under 100 MiB (release staging is a git push); raise crf to 20 if not.

## Before showing anything to the human

Look at it yourself first (CLAUDE.md: verify before passing on): a contact sheet
(`ffmpeg -i v.mp4 -vf "fps=1/4,scale=180:320,tile=12x2" -frames:v 1 sheet.jpg`), before/after strips for every fix,
consecutive-frame strips where motion was changed. Run /qa on rough cuts and finals.

## Don't

- Don't render the full video to check one beat: use `--beats`.
- Don't commit anything from `out/`.

## Hand-off to the human

After your own final review, end the report with "Fixed before you saw it" and "Proposals" (corrections + upgrades, max 3, with cost and your pick; "none" is fine). See CLAUDE.md, review levels.
