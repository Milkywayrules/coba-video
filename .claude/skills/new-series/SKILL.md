---
name: new-series
description: Start a new coba-video series (a new machine or topic, e.g. car engine, jet engine, inkjet printer) with its folder, bible, story pattern, voice, roadmap and number. Use when the human picks a new topic that isn't an episode of an existing series.
---

# /new-series `<slug>`

A series is a new folder `series/<slug>/` with its own bible. Nothing in another series' bible applies to it; the
repo-wide brand layer (`brand.yaml`: watermark `@dioilham`, brand closer, tagline) applies to every series unchanged.

## Steps

1. **Number:** next free 3-digit number in start order (`grep -h "^number" series/*/bible/series.yaml`, quoted string `"NNN"`; road-bike = 001).
2. **Interview the human** (one short message, offer a recommended default for each):
   - the thing and the audience; the story pattern (`docs/STORY-PATTERNS.md`, say why it fits);
   - the signature look (road-bike: the Ghost bike; reuse the toon + Ghost system unless there's a reason not to);
   - narrator: reuse a ranked voice from `series/road-bike/bible/voices/README.md` or run /voice-casting;
   - language(s), and whether the research gate is `required` by default (it is, for anything outside common knowledge).
3. **Bible** (`series/<slug>/bible/`), copying the structure of `series/road-bike/bible/`:
   - `series.yaml`: `number`, palette (realistic part colors, readable, contrast-checked), fonts, cards, captions, voice,
     `pacing`, `look` (outline, ghost, camera limits), `story.pattern` with the reason.
   - `episode-template.md`, `canon.md` (empty facts list + reference spec of the thing), `roadmap.md` (6 episode ideas,
     status `idea`), `voices/` (reference clip, `S#_<voice_name>`).
4. `series/<slug>/remotion/index.tsx` exporting `compositions` (`src/Root.tsx` finds it automatically via `require.context`).
5. `npm run bible`, `npx tsc --noEmit`, a Hero still of the main object for the look review (review level 2, model sheet and storyboard, starts with it).
6. Delegate the 3D parts to the `parts-modeler` agent only after the human approves the bible.
7. Add the series to `README.md`'s layout and anything new you learned to `docs/STORY-PATTERNS.md`.
