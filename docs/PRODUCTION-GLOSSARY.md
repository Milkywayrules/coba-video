# Production glossary: the industry words, and what they mean for us

`docs/GLOSSARY.md` names the things **on our screen** (Ghost, Spec tag, Callout...).
This file names the **craft**: the words animation studios, motion designers and video producers use.
Each entry says where it shows up in our pipeline, so you learn the term by using it.

## What industry are we in?

We sit where four fields overlap:

| Field | What they do | Our overlap |
|---|---|---|
| **Motion design / motion graphics** | animated graphics, titles, explainers | cards, captions, the whole explainer format |
| **3D animation (CG, computer graphics)** | models, rigs, cameras, rendering | the bike, the ghost, the camera moves |
| **Technical / product visualization** ("techvis", "product viz") | showing how machines work, for manuals, ads, engineering | our core: accurate mechanisms, phantom views |
| **Short-form content creation** | YouTube Shorts, TikTok, Reels | the format, hooks, retention, publishing |

The specific job titles: **motion designer**, **3D generalist**, **technical animator**, **explainer video producer**.
Our way of making it, where code builds the scenes, is **procedural animation** / **programmatic video**
(Remotion calls it "video as code").

**Is it "AI slop"?** Slop = mass-produced, low-effort, often inaccurate AI content with no point of view.
We are the opposite on purpose: an original script, mechanically correct parts made in code, a human
directing every approval gate, facts checked. AI is our crew, not our substitute for craft.

## Our art style, by its proper names

| Term | Meaning | Where we use it |
|---|---|---|
| **NPR (non-photorealistic rendering)** | 3D rendered to look drawn, not photographic | the whole look |
| **Toon shading / cel shading** | shading in a few flat bands instead of smooth gradients, like anime "cels" | `look.shading: toon` |
| **Outline / ink line (inverted hull)** | dark contour around objects, like a drawn line | `look.outlines` |
| **Rim light / fresnel** | bright edge where a surface turns away from the camera; separates objects from the background | `look.rim_light` on dark parts |
| **Phantom view / ghosted view** | technical-illustration term: outer parts drawn transparent so inner parts show | our **Ghost** |
| **Cutaway** | part of an object sliced away to show the inside | future engine/jet series |
| **Exploded view** | parts pulled apart along their assembly axes | possible "build" beats |

So our style in one line: **"cel-shaded 3D technical animation with phantom views."**

## Our review levels, by industry name

| Level | Name | What it is |
|---|---|---|
| 1 | Script + shot list | the words and the shots, as text |
| 2a | Model sheet | each new part alone, solid / ghost / highlight |
| 2b | Storyboard | real key frames from the 3D scene (animatic = storyboard heard with the narration) |
| 3 | Rough cut | half-resolution draft |
| 4 | Final cut / picture lock | full resolution, −14 LUFS |

We use industry names so freelancers and search results match; level numbers give the order.

## Pipeline stages (how studios organize the work)

| Stage | Studio term | Ours |
|---|---|---|
| Before making anything | **Pre-production** | topic, research, script, shot list |
| Making it | **Production** | voice, 3D parts, scenes, render |
| Finishing | **Post-production ("post")** | sound mix, loudness, color, export, publish kit |

### Pre-production
- **Treatment / logline**: the one-paragraph pitch of an episode. Our `title` + `thing` + hook.
- **Script**: the words spoken. Our `say` fields.
- **Beat**: one story moment. Same word in our pipeline.
- **Beat sheet**: the list of beats with their job (hook, problem, payoff). Our `episode-template.md`.
- **Shot list**: per shot: framing, camera move, what happens. Ours: the `visual` + `camera` lines of each beat in `episode.yaml`, approved with the script.
- **Storyboard**: drawings of each shot in order (the manga panels of film). Ours is made of real key frames from the 3D scene (review level 2b; scripts `stills.ts`, `review-stills.ts`).
- **Animatic**: storyboard frames or rough animation timed to the voice track. Our storyboard heard with the narration.
- **Rough cut**: the whole video edited and animated, not yet polished. Our half-resolution draft (review level 3; the flag stays `--draft`).
- **Final cut / picture lock**: the approved final edit, no more picture changes. Our full-resolution final (level 4).
- **Style guide / bible / show bible**: the rules of a series. Same word: `bible/`.
- **Model sheet / turnaround**: a character or prop shown alone from several angles so every artist draws it the same. Ours (review level 2a): each new part solid / ghost / highlight in three views (script `parts-sheet.ts`). The reference bike + `canon.md` play the same role for the whole bike.
- **Continuity**: consistency of facts and looks between shots and episodes. `canon.md`.

### Production
- **Asset**: any reusable piece (model, texture, sound). Our bike parts, voices, fonts.
- **Modeling**: building 3D shapes. Our code-built parts (`bike/`).
- **Rigging**: adding joints/controls so a model can move. Our crank, derailleur, chain math.
- **Layout**: placing camera and objects per shot, before final animation.
- **Blocking**: first rough animation pass, key poses only. A good draft level.
- **Keyframe / key pose**: a defined value at a moment; the software fills in between (**in-betweening / tweening**).
- **Easing**: how motion speeds up/slows down (ease-in, ease-out). Remotion `interpolate` + easing.
- **Spring / overshoot**: bouncy motion that goes past and settles. Our Drop-in and Slam-in.
- **Secondary motion**: smaller motion that follows the main one (chain jiggle after a shift).
- **Camera language**: **establishing shot** (wide, shows where we are), **close-up / macro**, **push-in / dolly in**, **pull-back / dolly out**, **orbit**, **pan / tilt**, **rack focus**. Our hook = establishing shot.
- **Framing / composition**: what is in the frame and where. **Rule of thirds**, **headroom**, **safe zones** (title safe / action safe on TV; platform UI zone for us).
- **Render**: computing the final frames. **Render farm** = many machines (we have one CPU).
- **Frame rate (fps)**, **resolution**, **aspect ratio (9:16)**.
- **Proxy**: a low-resolution stand-in used for fast review. Our rough cut is a proxy render.

### Post-production
- **Compositing**: combining layers (3D render + cards + captions) into one image. Remotion does it live.
- **Color grading**: final color mood across shots. Our gradient background is a step toward it.
- **Vignette**: darker edges that pull the eye to the center.
- **Motion blur**: blur on fast-moving things, as a real camera sees it.
- **Strobing / wagon-wheel effect / temporal aliasing**: fast spins look jerky or backward because the frame rate samples them badly. The cassette bug in draft 1.
- **Jitter**: unwanted frame-to-frame shake. The frame-beat wobble bug in draft 1.
- **SFX (sound effects)**: clicks, whooshes, impacts. **Foley** = everyday sounds recorded or matched to action.
- **BGM (background music)**, **score**. (We use none: voice + sparse SFX only.)
- **VO (voice-over)**: our narration. **Take**: one recording attempt. **ADR/pickup**: re-recording a line later (our `--only beat`).
- **Sound mix / ducking**: balancing voice, SFX and music; ducking = lowering music under speech (no music here, so SFX just sit ~13 dB under the voice).
- **Loudness (LUFS)**: perceived volume standard. Platforms normalize around −14 LUFS.
- **Captions vs subtitles**: captions include all spoken words for viewers watching muted; "burned-in" (open) captions are part of the picture, like ours.
- **Export / delivery / master**: the final file in the platform's spec.

### Voice-over (how we describe the narrator)
- **Pitch**: how high or low the voice is (measured as F0, the fundamental frequency, in Hz). Our narrator's target is
  about 250 Hz. Higher = younger / more excited, and above ~280 Hz ours starts to sound strained.
- **Pitch swing / intonation / melody**: how much the pitch goes up and down inside a line (in semitones). Some swing is
  life; too much sounds like constant shouting ("naik turun").
- **Timbre**: the "colour" of a voice that makes it recognisable even at the same pitch and loudness (raspy, warm, nasal…).
- **Brightness**: how much high-frequency energy the voice has (spectral centroid, Hz). Too bright = thin, shrill, "cempreng".
  Our target is ~1810 Hz.
- **Energy / delivery**: how excited the read is (loudness, speed and swing together). **Read** = one way of delivering a line.
- **Pace / speaking rate**: words (or syllables) per second. Ours ≈ 3.1 words/s raw, ≈ 2.75 words/s after pacing (Ep02 measured: 338 words, 108.2 s raw, 122.3 s paced).
- **Breathing room / beats / pauses**: silence between sentences and beats so the viewer can think. Written in the script
  with "..." (pipeline/pace.py adds the silence).
- **Take**: one generated attempt at a line. **Seed**: the random number that makes a take reproducible.
- **Voice clone / reference clip**: the sample the TTS copies the speaker from. Longer, clean references = steadier voice.
- **Artifact / glitch**: a broken syllable, robot buzz or slur in a take (e.g. a mangled "congratulations").
- **Prosody**: rhythm + stress + intonation together: what makes a read sound human rather than "robotic".
- **WER (word error rate)**: how many words the speech-to-text check heard differently from the script (ours flags > 15 %).

### Review and process
- **Dailies**: daily review of yesterday's work by the director. Our review rounds.
- **Notes**: the director's feedback. "Give notes" = give feedback.
- **Approval gate / sign-off**: a point where work can't move on without approval.
- **Version (v001, v002)**: every review output gets a version number.
- **Production tracking**: software tracking each shot's **status** (WIP → pending review → approved → final). Studios use ShotGrid or ftrack. Ours: `status` + `status_log` in each episode.yaml (docs/SYSTEM.md "Episode status").
- **Turnaround time**: time from notes to the next version.

### Short-form platform terms
- **Hook**: the first 1–3 seconds that stop the scroll.
- **Retention / audience retention graph**: percent of viewers still watching at each second.
- **Average view duration (AVD)**, **completion rate**, **rewatch / loop**.
- **CTR (click-through rate)**: for thumbnails/titles (more for long-form; Shorts mostly feed).
- **Cover frame / thumbnail**: the image shown before playing.
- **Series / playlist / "Part N"**: episodic structure that sends viewers to the next video.
- **Disclosure / AI label**: telling viewers synthetic media was used. (Human decision 2026-12-17: we don't add one; revisit if a platform requires it.)

## The name for what we're building

Studios call the whole thing the **production pipeline**: the stages, the tools, the handoffs and the approval gates.
The status of every beat and episode moving through it is **production tracking**.
"An ecosystem that has pipelines" is right: our *ecosystem* = shared engine + series bibles + skills;
each episode runs through the *pipeline*; *tracking* tells us where each one is.
