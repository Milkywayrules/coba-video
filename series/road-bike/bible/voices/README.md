# Narrator voice catalog (VoxCPM2)

Every voice is made from a **style prompt** written in parentheses before the text, and cloned from a
**reference clip** (`reference_wav_path`) so it stays the same speaker on every line.
Generation settings: `cfg_value=2.0`, `inference_timesteps=20`.

## Narrator: S2 "Sarcastic buddy" (locked)

| Field | Value |
|---|---|
| Reference clip | `narrator_ref.wav` (same as `ref_S2.ogg`) |
| Style prompt | young American man, playful and lightly sarcastic, quick comedic timing |
| Speed | 1.0 |
| Character | excited, playful "bro" energy |

## Ranked alternates (for future series, versions or a co-host)

| Rank | # | Voice | Reference | Style prompt | Speed |
|---|---|---|---|---|---|
| 1 | **S2** | Sarcastic buddy (m) — narrator | `ref_S2.ogg` | young American man, playful and lightly sarcastic, quick comedic timing | 1.0 |
| 2 | **S4** | Lively storyteller (f) — female version | `ref_S4.ogg` | warm female storyteller, expressive and lively, smiling while she talks | 1.0 |
| 3 | **S3** | Tech reviewer (f) | `ref_S3.ogg` | confident female tech reviewer, crisp, modern and energetic | 1.0 |
| 4 | **S7** | Secret hype (f) | `ref_S7.ogg` | warm expressive woman, excited like sharing a cool secret, lively and punchy | 1.1 (1.2 sounded too fast) |

Listening samples: `shortlist_S#_*.ogg` (the "giant wheel" beat + teaser).

## Rejected (don't retry these directions)

- Shortlist: S1 radio baritone (too slow), S5 bestie tech (glitchy), S6 fast story (shrill).
- Round 3: M1 science YouTuber (m), M4 sports caster, F1 science YouTuber (f) (broken), F4 cheeky bubbly (childish, broken).
- Round 4: M3b big bro (blurry, wrong vibe), M3c punchy jokes, MX1 crisp buddy, FX1 playful tech (broken), F3b warm sass.
- Round 1–2: A first English, 1 deep bass hype, 5 gruff mechanic, 6 witty British, bright female, warm documentary, hype gamer (none clicked).

Archive samples from rounds 2–4 (`r2_*`, `r3_*`, `r4_*`) are kept for reference.

## Lessons

- VoxCPM2 invents a new speaker on every un-cloned run: quality is a lottery. Always clone from a vetted reference.
- Make 2–3 takes per line and keep the cleanest (glitches happen per take).
- Change speed after generation with ffmpeg `atempo` (keeps pitch); prompt words like "fast" are unreliable.
