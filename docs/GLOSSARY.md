# On-screen glossary

The shared vocabulary for everything we see in a video. Use these exact names in scripts, `episode.yaml`,
code (component names match) and feedback. Applies to every series; a series bible sets the colors/sizes.

## Screen layers (back → front)

```
┌──────────────────────────┐
│ ▬▬▬▬▬▬▬▬▬░░░░░░░░   6 /11│  ← Progress bar (from Ep03)
│  TOP ZONE                │  ← Spec tag (Title / Stat / Alert)
│  ┌────────────────────┐  │
│  │ 50 ÷ 11 = 4.5 TURNS│  │
│  └────────────────────┘  │
│                          │
│  STAGE ZONE              │  ← the 3D world: Ghost + Focus parts, Highlight, Callouts
│     ◯══════⚙   [COG]     │
│                          │
│  CAPTION ZONE            │  ← Captions (Live word highlight); first line always starts at the same height
│    MORE TEETH MEAN       │
│ ░░░FASTER CLICKS░░░░░░░░ │  ← from Ep03 the 2nd caption line may hang into the top of the app zone
│ ░ PLATFORM UI ZONE ░░░░░ │  ← bottom ~20%: app buttons/descriptions cover this. Nothing important here.
└──────────────────────────┘
```

| # | Name | What it is | Component |
|---|---|---|---|
| 1 | **Background** | The **Backdrop** (navy with a soft glow behind the stage zone and a vignette in the corners, bible `look.backdrop`; `flat` = plain navy) + the floor **Grid** | `backdropCss`, `Stage` |
| 2 | **Stage** | The asphalt slab with the dashed **Road line** that everything is built on | `Stage` |
| 3 | **Ghost** | The full real object (e.g. the whole road bike) drawn see-through, to show *where* things live. Ghost parts closer than bible `ghost.near_fade` (world units from the lens, per pixel) fade out so close-ups never fill with white ghost tubes | `Ghost` |
| 4 | **Focus parts** | The parts this beat is about, drawn solid in their real colors | `FocusPart` |
| 5 | **Highlight** | Orange glowing rim on the part being talked about *right now* | `Highlight` |
| 6 | **Callout** | A label tag + leader line pointing at a part, e.g. `COG` | `Callout` |
| 7 | **Spec tag** | The card at the top. Three kinds: **Title tag** (episode name, outro), **Stat tag** (a number that makes it click, big line + **Subline**), **Alert tag** (orange, a problem: `TOO HEAVY`) | `SpecTagCard` |
| 8 | **Captions** | Spoken words with **Live highlight** (current word in gold). From Ep03: up to 7 words on up to 2 lines, **top-aligned** (the first line always starts at the same height). Ep01–Ep02: 1–3 words on one line | `Captions` |
| 8b | **Progress bar** | From Ep03: a thin bar at the very top, one segment per build step (done = off-white, current fills orange) and the big orange step number `6 / 11` at its right end | `ProgressBar` |
| 9 | **X-ray cutaway** | Everything except the subject turns Ghost so we can see inside a part (Ep01 teaser: the ratchet ring inside the hub). Ghost parts near the lens are hidden, never a pale slab | per-episode choreography |
| 10 | **Watermarks** | `@dioilham`, small and quiet: top-right and bottom-left, outside the important zones, on every frame of every series (`brand.yaml`) | `Watermarks` |
| 11 | **Brand closer** | The last ~5 s (`end_hold_s` 5.0 in `brand.yaml`; Ep01 pins 3.0): soft **Scrim**, then a stacked text **Tagline** → **CTA** ("FOLLOW FOR EPISODE N") → **Handle**, each landing with one quiet tock. No boxes or pills | `BrandCloser` |

### Focus rule (Ghost vs Solid)

- The part the narrator is talking about, or that a **Callout** / **Spec tag** points at, is **always Solid**. Never ghost the subject (e.g. the pedals in "pedals on the front wheel", the frame that was just built).
- **Ghost** is context only: (a) where a part is about to go ("moved the pedals to the middle"), (b) built parts we are not talking about during an **Isolate**.
- Ghost is **fluid**: it fades in only where it helps and out when it does not. Do not leave a ghost bike on screen for its own sake.
- **Ghost is a tool, not a fixed pattern.** Any set of parts can be ghosted, in any sequence (A→B→A, A→B→C→D…), only when it serves the explanation; never forced into a pattern (e.g. the finished bike turns Ghost while a historical high-wheeler takes the stage, the chain is Ghost while the gears are the subject, only the parts far from the hub are Ghost in the teaser).
- Checked per beat when the choreography changes (see `ghost.focus_rule` in the series bible).

## Motion words

| Name | Meaning |
|---|---|
| **Beat** | One narration line + what happens on screen during it (one entry in `episode.yaml`) |
| **Ghost in** | The see-through full object appears (start of an episode or a "where is it?" moment) |
| **Ghost fade** | The ghost slowly disappears, leaving only the Focus parts |
| **Isolate** | Ghost fade + camera moves to the Focus parts (the signature move of the road-bike series) |
| **Drop-in** | A new part falls into place with a small bounce |
| **Fly-in** | A new part slides in along the axis it mounts on |
| **Push-in** | Camera moves closer to a part |
| **Pull-back** | Camera moves away to show the whole |
| **Orbit** | Camera circles slowly around the subject |
| **Slam-in** | How a Spec tag enters (fast with a spring bounce) |

## Feedback example

> "Beat `ratio`: the Stat tag subline is too long; make the Callout `COG` bigger; slower Ghost fade."
