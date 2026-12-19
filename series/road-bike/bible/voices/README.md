# Narrator voice catalog (VoxCPM2)

Every voice is made from a **style prompt** written in parentheses before the text, and cloned from a
**reference clip** (`reference_wav_path`) so it stays the same speaker on every line.
Generation settings: `cfg_value=2.0`, `inference_timesteps=20`.

## Narrator: S2 "Sarcastic buddy" (locked)

| Field | Value |
|---|---|
| Reference clip | `S2_sarcastic_buddy_casting.wav` (12 s, since Ep02; Ep01 used the 2.4 s seed clip `S2_sarcastic_buddy.wav`) |
| Voice conversion | after TTS, Chatterbox VC re-voices every beat to the casting sample (`series.yaml` `voice.convert`, `pipeline/vc.py`) |
| Style prompt | young American man, playful and lightly sarcastic, quick comedic timing |
| Speed | 1.0 |
| Character | excited, playful "bro" energy |

### S2 moods (since Ep02)

Every line clones straight from the 12 s casting sample `S2_sarcastic_buddy_casting.wav` (the one the human picked):
**one step from a human-approved clip, never a copy of a copy.** A mood is only a style prompt plus a target profile
(`series.yaml` `voice.anchors`): explain (default, almost every beat) and hype (hook punchline, payoff, teaser).
A mood changes the delivery (energy, pace, pitch range), not the person.

Rejected (2026-12-18): mood anchor clips (`S2_anchor_explain/hype.wav`, cloned from the casting sample, then used as
the reference for lines). Lines came out muffled, "talking in a bottle" (the human): 3.5-8.5 dB less presence than the
casting sample. A clarity EQ did not save them. A "calm" mood was also dropped (shaky start, ranked last).
`S2_sarcastic_buddy.wav` is the 2.4 s seed clip used for Ep01; too short to hold the voice steady.

## Ranked alternates (for future series, versions or a co-host)

| Rank | # | Voice | File | Style prompt | Speed |
|---|---|---|---|---|---|
| 1 | **S2** | Sarcastic buddy (m) — narrator | `S2_sarcastic_buddy.wav` | young American man, playful and lightly sarcastic, quick comedic timing | 1.0 |
| 2 | **S4** | Lively storyteller (f) — female version | `S4_lively_storyteller.ogg` | warm female storyteller, expressive and lively, smiling while she talks | 1.0 |
| 3 | **S3** | Tech reviewer (f) | `S3_tech_reviewer.ogg` | confident female tech reviewer, crisp, modern and energetic | 1.0 |
| 4 | **S7** | Secret hype (f) | `S7_secret_hype.ogg` | warm expressive woman, excited like sharing a cool secret, lively and punchy | 1.1 (1.2 sounded too fast) |

File = the reference clip that defines the voice. Name pattern: `S#_<voice_name>`.

## Rejected (don't retry these directions)

- Shortlist: S1 radio baritone (too slow), S5 bestie tech (glitchy), S6 fast story (shrill).
- Round 3: M1 science YouTuber (m), M4 sports caster, F1 science YouTuber (f) (broken), F4 cheeky bubbly (childish, broken).
- Round 4: M3b big bro (blurry, wrong vibe), M3c punchy jokes, MX1 crisp buddy, FX1 playful tech (broken), F3b warm sass.
- Round 1–2: A first English, 1 deep bass hype, 5 gruff mechanic, 6 witty British, bright female, warm documentary, hype gamer (none clicked).

Audio of rejected voices was deleted; this list stays so those directions are not retried.

## Lessons

- VoxCPM2 invents a new speaker on every un-cloned run: quality is a lottery. Always clone from a vetted reference.
- Make 4 seeded takes per line; keep the one closest to its mood anchor that passes the word and confidence checks.
- Change speed after generation with ffmpeg `atempo` (keeps pitch); prompt words like "fast" are unreliable.
