---
name: new-episode
description: Write a new episode's script and shot list (review level 1) for an existing series in coba-video. Use when the human asks to start, script or plan an episode ("start ep 2", "/new-episode road-bike 02"). Produces episode.yaml with status scripting, the research decision, and a script review sheet; stops for the human's approval.
---

# /new-episode `<series-slug> <NN>`

Review level 1 of 4. Output: a script the human can approve in one read. **Never** go on to narration or rendering in the
same run: the human approves the script first (CLAUDE.md "Review levels").

## Read first (in this order, skim what you already know)

1. `series/<slug>/bible/series.yaml` (number, story pattern, voice, cards, pacing), `episode-template.md`, `canon.md`,
   `roadmap.md` (what this episode promised; the previous episode's teaser is a promise you must keep).
2. `docs/STORY-PATTERNS.md`, `docs/LESSONS.md` (rules learned from past reviews: apply all of them).
3. The previous episode's `episode.yaml` (format, tone, length) and its `publish.md`.

## Steps

1. **Status:** create `series/<slug>/episodes/epNN-<short-slug>/episode.yaml` with `status: scripting` and a `status_log`
   entry; set the roadmap row to `scripting`.
2. **Research gate (mandatory decision):** write `research: { status, reason, sources }`.
   - `required` unless the topic is common knowledge AND the human waived it for this episode. Ep01's waiver does
     not carry over. When in doubt: `required`.
   - Delegate the fact-check to the `fact-checker` agent (sonnet, medium) with the list of claims. Every claim in `say`
     and every card must end up either sourced or cut. Put the sources in `sources:` with a note on what each one backs.
3. **Script** (English only unless the bible says otherwise; keep the `id:` keys if the series has them):
   - Follow the series story pattern and the episode template: hook ≤ 16 words / ≤ 6 s with the promise, one idea per beat,
     "But…" problems with breathing room, one history card at most, payoff, recap (a staggered checklist of 3-5 things this video covered, facts already stated only, ~5-12 s; human 2026-12-19; every episode has one before the teaser), teaser pointing to a real roadmap episode (a concrete open question, not a bare title).
   - `say` spells numbers as spoken; cards use digits. Round, defensible numbers with "about"/"~".
   - Spec tags must teach something the narration doesn't already say (LESSONS: no restating the caption).
   - Up to 140 s total including recap, teaser and brand closer (bible `target_length_s`, soft; `max_length_s` 170 is the hard cap). If the research needs more than
     140 s, ask the human (case by case): keep it in this episode (up to 170 s), or split the extra into a new episode
     (or one where it fits) and update the roadmap. Give the estimate for both options; don't decide alone. Give every beat a `mood` from the bible `voice.anchors` (default explain; hype for the
     hook punchline, payoff and teaser) so the episode has an energy arc, not one flat level.
   - Length is estimated at the narrator's pace (S2 after voice conversion: ~3.1 words/s raw; pacing adds ~13 %, so ~2.75 words/s paced; Ep02 measured).
   - `closer_cta` names the next episode ("FOLLOW FOR EPISODE N+1").
   - Per beat: `visual`, `camera`, `parts_added`, `cards`, `callouts`, optional `pause_before_ms` (cold open) / `pause_after_ms` / `reveal` (see the
     previous episode for the exact shape).
4. **Canon:** check every fact against `bible/canon.md`; no contradictions. Do not append to canon yet (that happens
   after approval of the final).
5. **New assets list:** name every 3D part, prop or scene element the episode needs that does not exist yet (check
   `series/<slug>/remotion/` and `scripts/part-ids.ts`). These go to the `parts-modeler` agent after approval.
6. Run `npm run bible` (YAML must parse) and `npx tsc --noEmit`.
7. **Review sheet** for the human (in the reply, short): beat table (id, spoken line, card, what's on screen),
   estimated length, research status with the key sources, new assets needed, open questions. Then stop and ask for
   approval. On approval: `status: script_approved` + log entry + roadmap row.

## Don't

- Don't invent colors, fonts or card types: add them to the bible first and say so.
- Don't write a claim you couldn't source. Cut it.
- Don't start narration, parts or scenes before `script_approved`.

## Hand-off to the human

After your own final review, end the report with "Fixed before you saw it" and "Proposals" (corrections + upgrades, max 3, with cost and your pick; "none" is fine). See CLAUDE.md, review levels.
