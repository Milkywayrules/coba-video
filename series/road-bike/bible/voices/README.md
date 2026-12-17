# Narrator voice catalog (VoxCPM2)

Every voice is made from a **style prompt** written in parentheses before the text. To keep one speaker
consistent, the first clip becomes the **reference clip** and later lines are cloned from it
(`reference_wav_path`). Clips here are Opus samples for listening; the chosen narrator's reference goes in
`narrator_ref.wav` once picked.

Status: **no narrator picked yet.** Choosing from the shortlist below.

## Shortlist (S1–S7)

Each voice is cloned from its reference clip (`ref_S#.ogg`, the voice's first generated line) with its style
prompt, `inference_timesteps=20`. Listening test: the "giant wheel" beat + the teaser (`shortlist_S#_*.ogg`).

| # | Origin | Style prompt | Speed | Notes from review |
|---|---|---|---|---|
| S1 | M2 | smooth male radio host, warm baritone, energetic and charismatic | 1.0 | decent character, too slow |
| S2 | M3 | young American man, playful and lightly sarcastic, quick comedic timing | 1.0 | decent, playful "bro" energy |
| S3 | F2 | confident female tech reviewer, crisp, modern and energetic | 1.0 | best momentum |
| S4 | F3 | warm female storyteller, expressive and lively, smiling while she talks | 1.0 | good momentum |
| S5 | FX2 | female tech reviewer with playful best-friend energy, crisp and fast, teasing but warm | 1.0 | loved the character; first take glitched |
| S6 | F3a | warm young woman storyteller, expressive and lively, smiling, faster pace with strong momentum | 1.0 | decent, a bit shrill |
| S7 | F3c | warm expressive woman, excited like sharing a cool secret, lively and punchy | 1.2 (atempo) | loved it, wanted faster |

## Round 1–2 (picked for a second listen; none clicked yet)

| Code | Name | Style prompt | Sample |
|---|---|---|---|
| A | First English | energetic, fast-paced, enthusiastic young narrator | `r2_A_first_english.ogg` |
| 1 | Deep bass hype | deep bass male voice, powerful and energetic, confident hype narrator | `r2_1_deep_bass_hype.ogg` |
| 5 | Gruff mechanic | gravelly middle-aged male mechanic, laid-back, friendly and funny | `r2_5_gruff_mechanic.ogg` |
| 6 | Witty British | crisp British male presenter, curious and witty, upbeat | `r2_6_witty_british.ogg` |

Not kept from round 1: 2 bright female, 3 warm documentary, 4 hype gamer.

## Round 3 (kept)

| Code | Name | Style prompt | Feedback | Sample |
|---|---|---|---|---|
| M2 | Radio baritone | smooth male radio host, warm baritone, energetic and charismatic | decent character, too slow, no momentum | `r3_M2_radio_baritone.ogg` |
| M3 | Sarcastic buddy | young American man, playful and lightly sarcastic, quick comedic timing | good: excited, playful "bro" energy | `r3_M3_sarcastic_buddy.ogg` |
| F2 | Tech reviewer | confident female tech reviewer, crisp, modern and energetic | best momentum so far | `r3_F2_tech_reviewer.ogg` |
| F3 | Lively storyteller | warm female storyteller, expressive and lively, smiling while she talks | good momentum, similar vibe to M3 | `r3_F3_lively_storyteller.ogg` |

Rejected in round 3: M1 science YouTuber (m), M4 sports caster, F1 science YouTuber (f) (broken sound),
F4 cheeky bubbly (too childish, broken sound).

## Round 4 (variations of M3, F2, F3)

| Code | Based on | Style prompt | Sample |
|---|---|---|---|
| M3a | M3 | young American man, playful buddy energy, excited like telling his best friend something cool, fast momentum, crisp | `r4_M3a_best_friend.ogg` |
| M3b | M3 | young man with a fun big-brother vibe, hyped and playful, confident, fast pacing, bright tone | `r4_M3b_big_bro.ogg` |
| M3c | M3 | young American man, playful and lightly sarcastic, quick comedic timing, punchy fast delivery, never drags | `r4_M3c_punchy_jokes.ogg` |
| MX1 | M3 × F2 (male) | confident young man, crisp, modern and energetic like a tech reviewer, playful buddy vibe, strong forward momentum | `r4_MX1_crisp_buddy.ogg` |
| FX1 | F2 × M3 (female) | confident young woman, crisp, modern and energetic, playful and lightly sarcastic, quick comedic timing | `r4_FX1_playful_tech.ogg` |
| FX2 | F2 × M3 (female) | female tech reviewer with playful best-friend energy, crisp and fast, teasing but warm | `r4_FX2_bestie_tech.ogg` |
| F3a | F3 | warm young woman storyteller, expressive and lively, smiling, faster pace with strong momentum | `r4_F3a_fast_story.ogg` |
| F3b | F3 | lively female narrator, warm and playful, a little sassy, energetic momentum | `r4_F3b_warm_sass.ogg` |
| F3c | F3 | warm expressive woman, excited like sharing a cool secret, lively and punchy | `r4_F3c_secret_hype.ogg` |

Test lines (rounds 2–3): the hook, the hill pause, the derailleur explanation from ep01.
