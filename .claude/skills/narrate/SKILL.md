---
name: narrate
description: Generate an approved episode's narration in coba-video with the series' locked cloned voice (VoxCPM2), check it with Whisper, and pace it. Use after the script is approved ("narrate ep02", "/narrate road-bike ep02", "redo the voice of beat X").
---

# /narrate `<series-slug> <episode-folder> [--only beat ...]`

Order: `voice.py` → `vc.py` → `pace.py` → render. Requires `status: script_approved` (or later, when re-doing a beat). CPU only: about 1–2 min per beat per take.

## Setup (once per container; the venv is not in git)

```bash
cd /home/user/coba-video
uv venv --python 3.12 .venv-tts
uv pip install --python .venv-tts/bin/python voxcpm faster-whisper soundfile pyyaml num2words numpy
```
Weights come from Hugging Face on first run (VoxCPM2 ~5 GB, ~11 GB RAM). Set `HF_HOME` to a cache outside the repo.
If a venv already exists somewhere (e.g. the session scratchpad `tts/venv`), reuse it.

Voice conversion (bible `voice.convert`) needs its own venv: chatterbox pins torch 2.6, which must not touch the VoxCPM one.
```bash
uv venv --python 3.11 .venv-vc
uv pip install --python .venv-vc/bin/python chatterbox-tts faster-whisper num2words pyyaml
```

## Steps

1. `.venv-tts/bin/python pipeline/voice.py series/<slug>/episodes/<ep> --lang en` (add `--only id1 id2` to redo beats).
   Voice, style prompt, cfg, steps and takes come from the bible `voice:` section; takes are seeded (crc32 of
   beat:take), so a re-run reproduces the same audio.
2. Read `out/<slug>/<ep>/en/manifest.json`: every beat with `flag: true` (ASR word error rate > 15 %) gets a re-take
   with `--only`. Listen-check is the human's job; report flagged beats and WER numbers.
   Take picking (voice.py): word check, unsure words, then distance to the mood's profile: pitch, brightness, pace and
   clarity (presence vs body, compared with the reference clip; a deficit over 2.5 dB means muffled). Tweak scoring
   and re-pick without new TTS with `--rescore`; try changes on a few beats with `--out <folder>` first.
3. Voice conversion, when the bible has `voice.convert` (road-bike since 2026-12-19):
   `.venv-vc/bin/python pipeline/vc.py series/<slug>/episodes/<ep> --lang en` re-voices every chosen beat to the casting
   sample (timing and emotion kept; the TTS take is kept in `beats_tts/`), re-times the caption words with ASR on the
   converted audio and flags WER > 15 % or a duration change > 3 %. Only beats voice.py re-made are converted again
   (`--all` forces every beat). Never run voice.py and vc.py at the same time: both write manifest.json.
   Check the converted beats yourself (spectrogram: no thin horizontal tone lines on the words) before the human hears them.
4. Pacing (no TTS): `python3 pipeline/pace.py series/<slug>/episodes/<ep> --lang en` → `paced/*.wav` +
   `paced_manifest.json` (bible `pacing:` + per-beat `pause_before_ms` / `pause_after_ms` / `reveal`). `render-episode.ts --ep=<series>/<epNN>` also runs it (`npm run link:narration -- --ep=<series>/<epNN>` = pace + link only).
5. Make `out/<slug>/<ep>/en/narration_preview.wav` (concat of paced beats, loudnorm -14) for the human to listen to.
   Review files: one short file per question (one per beat pair or comparison, e.g. `hook_old-new.wav`), not one long
   merged file; the human found long merged A/B files hard to review. Say in the caption what plays in which order.
6. Report: total length, per-beat durations, flagged beats. Narration zip for the release is made at /release time.

## Don't

- Don't change voice settings in an episode: change the bible (and the voices README) with the human's OK.
- Don't regenerate beats that passed just to "try again": takes are seeded and reviewed.

## Hand-off to the human

After your own final review, end the report with "Fixed before you saw it" and "Proposals" (corrections + upgrades, max 3, with cost and your pick; "none" is fine). See CLAUDE.md, review levels.
