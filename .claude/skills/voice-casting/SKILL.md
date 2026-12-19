---
name: voice-casting
description: Find and lock a narrator voice for a coba-video series with VoxCPM2 voice design and cloning, by generating comparable samples for the human to rank. Use when a new series needs a voice, a co-host is wanted, or the human dislikes the current voice.
---

# /voice-casting `<series-slug>`

Catalog of voices already made: `series/road-bike/bible/voices/README.md` (ranked alternates and rejected directions).
Start there: a ranked voice may already fit. Don't retry rejected directions.

## How voices are made

1. **Design:** VoxCPM2 with a style prompt in parentheses before the text, no reference clip. Seeded takes.
2. **Shortlist:** 4–8 candidates, each saying the SAME line (a real line from the series' first script, 10–15 s, with a
   number and a question in it) so the human compares voices, not lines.
3. **Clone:** the winner's best take becomes the reference clip (`series/<slug>/bible/voices/S#_<voice_name>.wav`);
   every later line uses `reference_wav_path` so the speaker never drifts. Check with faster-whisper (WER ≤ 15 %).
   **Never clone from a clone:** every line clones from that human-approved reference in one step, never from a
   generated clip (a mood sample, an earlier episode's line). Each extra step loses presence and adds boom (Ep02:
   "talking in a bottle"). Moods are style prompts + target profiles in the bible, not audio clips. Prefer a reference
   of 10 s or more (a 2.4 s clip drifted in pitch). The same casting sample is the target of the voice conversion
   after TTS (bible `voice.convert`, `pipeline/vc.py`), so keep it clean.
4. **Speed:** post-TTS atempo 1.0–1.2 only; above 1.1 voices start sounding wrong (S7 at 1.2).

## Rounds

- Send samples as files with a table: #, name, style prompt, speed. Ask the human to rank and say why.
- Female designs broke more often (glitches, slurring): make 2 takes per candidate and drop broken takes before sending.
- Lock the winner in the bible `voice:` section (engine, narrator, reference, style_prompt, speed, cfg_value,
  inference_timesteps, takes_per_beat) and update the catalog README (ranked alternates + rejected, with reasons).
- Delete listening samples after the decision (keep only reference clips); record the decision in text.

## Licences

Only models whose code, weights AND outputs allow commercial use (VoxCPM2: Apache-2.0). Flag anything CC-BY-NC.
