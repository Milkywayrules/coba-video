# Instructions for AI agents working in this repo

Read `README.md` first, then `docs/SYSTEM.md` (how the pipeline works), `docs/GLOSSARY.md` (names of
on-screen elements), `docs/LESSONS.md` (what past reviews taught us; add to it after each review round),
`docs/STORY-PATTERNS.md` (story spines), `docs/CODEMAP.md` (where code lives, before touching code), optionally `docs/PRODUCTION-GLOSSARY.md` (industry terms) and the bible of the series you are touching (`series/<slug>/bible/`).

## Skills and agents

Use the project skills for each step (`.claude/skills/`: /new-series, /voice-casting, /new-episode, /narrate, /render,
/qa, /publish-kit, /release, /status, /unify) and the agents in `.claude/agents/` (fact-checker, parts-modeler, scene-builder).
For Remotion APIs (animation, audio, captions, 3D, rendering), check the Remotion plugin skills first
(`remotion:remotion-best-practices` routes to the others; `remotion:remotion-docs` searches the docs). Our bible and
skills win over its generic advice (no music, no stock, our caption style).
Read the episode's `status` (docs/SYSTEM.md "Episode status") before working on it. Improve a skill whenever a review
teaches something new, and log the lesson in `docs/LESSONS.md`.

## Content rules

- The bible is law for its series: palette, fonts, caption style, voice settings, episode template.
  Do not invent new colors, fonts or card styles inside an episode; add them to the bible first.
- `bible/canon.md` lists facts already stated on screen. A new episode must not contradict it;
  append new facts after an episode is approved.
- **Truth comes first.** Every technical claim in a script must be true. Prefer round, defensible numbers
  and say "about". When unsure, cut the claim; never fill a gap with a plausible guess.
- **Research gate (mandatory decision, every episode):** `episode.yaml` must contain
  `research: { status: required | waived, reason: ..., sources: [...] }`.
  - `required` (default for any new series or topic outside common knowledge): every claim in the script
    is checked against at least one reliable source (manufacturer docs, textbooks, standards bodies,
    reputable references); list them in `sources`. The script cannot be approved before this is done.
  - `waived`: only for common-knowledge topics the human explicitly waives (e.g. road-bike ep01), with the reason.
- Visuals are code (React Three Fiber parts). Never use stock footage, other creators' clips, brand logos
  (Shimano, SRAM, Campagnolo, etc.) or copyrighted music.
- Narration text must spell numbers the way they should be spoken when they go to TTS
  (the `say` field), while on-screen cards use digits.
- Only use tools/models/assets whose code, weights AND output licenses allow commercial use. Flag anything
  CC-BY-NC. Sound effects: CC0 or self-generated only.
- Sound: SFX are sparse and low (under the voice, never on every beat); no background music unless the bible says so.

## Review levels (never skip a level; see docs/SYSTEM.md)

1. **Script + shot list** (text) → human approves.
2. **Look**: 2a model sheet (each new part solid / ghost / highlight; script `model-sheet.ts`), then 2b storyboard
   (real key frames from the 3D scene; scripts `storyboard.ts`, `review-storyboard.ts`) → automatic checks + Claude review →
   human approves the look. The storyboard heard with the narration is the animatic.
3. **Rough cut** (half-resolution, full fps) → automatic checks (camera smoothness, spin aliasing,
   contrast, safe zones, caption sync) + Claude reviews consecutive-frame strips → human approves motion.
4. **Final cut / picture lock** (full resolution, loudness −14 LUFS) → automatic checks → human approves to publish.
Feedback on one beat → re-render only that beat.
We use industry names so freelancers and search results match; the level numbers give the order
(`docs/PRODUCTION-GLOSSARY.md`).

**Every review hand-off to the human ends with two short lists** (human, 2026-12-19), after Claude's own final review of
that level's result (script, model sheet, storyboard, rough cut, final):
1. *Fixed before you saw it*: one line each, what Claude's review caught and fixed.
2. *Proposals*: corrections (anything untrue or misleading, e.g. "every bike clicks" ignores fixed gears) and upgrades
   (hook, clarity, retention, look), at most 3, each with its cost (time, length, re-render) and Claude's pick.
   The human decides; nothing in this list is done before they say so. "None" is a valid answer: don't invent filler.

## Subagent policy (tokens and money are limited)

| Task | Model | Effort |
|---|---|---|
| New 3D parts, new scene choreography, hard debugging | sonnet | high (xhigh only if high failed) |
| Small fixes, color/size tweaks, renders, file chores | sonnet or haiku | medium/low |
| Research / fact-check | sonnet | medium |
| Planning, script writing, final reviews | main session | — |

Give subagents narrow tasks with exact acceptance criteria and a stop point (e.g. "storyboard only, no full render").

## Git and GitHub (verasic governance, human 2026-12-20)

- Never commit or push to `main`. Hooks (lefthook, installed by `npm install`) block a direct push; break-glass
  `VERASIC_GOVERNANCE_BYPASS=1` only with the human's OK. On GitHub, the ruleset "protect main" (set by the human,
  2026-12-20) enforces it server-side: PR required (0 approvals: Claude opens the PRs, but through the human's
  GitHub login, so GitHub sees the human as author and blocks their Approve button; the human's approval is given in
  chat and recorded as an approval commit, and only the human merges an episode PR), required check `ci`, no force push, no deletion, no bypass; merge methods merge commit and
  squash (rebase off); merged branches are deleted automatically. The `ci` check (typecheck, Python syntax, `npm test`)
  must pass before any merge.
- **One episode = one branch = one PR**: branch `feat/<NNN>-<NN>-<slug>` (`feat/001-04-gears`; Ep03 started as
  `feat/ep03-the-shift`), PR title `feat(<NNN>-<NN>): <episode title, lowercase>`, opened as a draft when the episode's work starts.
  Commit scope is the episode ID: `feat(001-03): ...`.
  Commits go on it as work happens; each human approval is its own commit that adds the `status_log` line
  (`chore(<NNN>-<NN>): approve <level name> (level <N>)`, level names: script, model sheet, storyboard, rough cut,
  final; the `status_log` note starts with `level <N> approved (human):`), so the approvals live in git history. The human merges it
  (merge commit, never squash: the approval commits must survive) when they approve the final (level 4).
  Shared code an episode needs (shared/, bible, scripts) rides on the episode branch.
- **Anything else** (a fix to a published episode, docs, tooling, skills): a short branch (`fix/...`, `docs/...`,
  `chore/...`) and a small PR; Claude merges it (squash) once `ci` is green and lists it in the next hand-off.
- A worktree has no `node_modules`; symlink the main checkout's (`ln -s <main>/node_modules node_modules`), or lefthook
  is not found and the hooks are silently skipped.
- Commit messages follow `.agents/skills/verasic-git-commits-convention` (the human's skill): `type: summary` or
  `type(scope): summary`, lowercase, imperative, no trailing period, blank line, then a body that says why (`- ` lists
  for several items). Exception for this repo only: the Co-Authored-By / Claude-Session trailers are allowed
  (`scripts/hooks/commit-msg` checks the message without stripping them).
- Release staging branches (`release-staging/<tag>`) are pushed directly, as before; they never touch `main`.
- GitHub settings changes (protection, repo settings) go through `.agents/skills/verasic-github-governance` and need
  the human's explicit OK. The cloud proxy blocks settings writes (and deleting remote branches), so Claude reads them
  with `gh api` and gives the human the click path; Settings → Rules → Rulesets for branch rules.
- While a subagent is editing the tree, commit exact paths only (never `git add <dir>`).

## Repo hygiene

- Do not commit rendered video, audio or model weights: they go in `out/` or caches.
  Exception: voice reference clips in `series/*/bible/voices/` (`S#_<voice_name>`).
- Delete experiments and rejected assets once a decision is made; record the decision in text.

## Versioning and deliverables

- Code, bible and scripts: git; `main` is the published truth. Rendered media never goes in git history.
- Every series has a 3-digit number in the order it was started (road-bike = 001), set in its bible
  (`series.yaml: number`).
- **Episode ID `<NNN>-<NN>`** (series number + episode number, e.g. `001-03`; human, 2026-12-20). It goes first
  everywhere we sort or search: release titles and tags, deliverable and review file names, branches, commit scopes,
  PR titles. It is internal only: public post titles (YouTube, TikTok, Reels) never carry it.
- Code folders keep the slug (`series/road-bike/episodes/ep03-the-shift/`, `--ep=road-bike/ep03`) until the series is
  marked done; then one PR renames that series' folders to the ID (human, 2026-12-20).
- The episode's title lives in one place, `episode.yaml` `title.en`; the release title uses it. The public post title
  is written separately in the publish kit.
- Deliverables: `<NNN>-<NN>_<series>_<lang>_<kind>_v<NNN>.<ext>`, e.g. `001-03_road-bike_en_final_v001.mp4`.
  `kind` is one of `final`, `roughcut`, `narration` (zip of the paced beats + manifests), `cover`. Bump `vNNN` on any
  change of that file; never overwrite. Review files for the human: `<NNN>-<NN>_<what>.<ext>` in `out/share/`.
- Each episode has one GitHub release per public cut: tag `<NNN>-<NN>-v<N>` (`001-03-v1`), title
  `<NNN>-<NN> · <Series name> · <Episode title>` (`001-03 · Road Bike · How Your Derailleur Shifts Gears`); a re-cut
  after publishing gets the next tag and ` · v2` at the end of the title. Tag `vN` counts public cuts, file `vNNN`
  counts revisions of one file: they move independently. Kept as a **draft** (private) until the episode is published.
  Notes follow the fixed template in `.claude/skills/release/SKILL.md`; `scripts/stage-release.sh` checks tag, title,
  notes and asset names.
- The repo has **immutable releases**: once published, a release takes no new or changed assets, and its tag name can
  never be used again, even after the release is deleted. Publish only a draft that already holds every asset (the
  workflow does draft, upload, then publish). Ep01/Ep02 (published before the ID names) keep their tags
  `001-road-bike-ep0N-v1` and asset names; only their titles and notes follow the new layout.
- Cloud sessions cannot call the releases API. Instead push an orphan branch `release-staging/<tag>` holding
  `release.json` ({tag, title, notes, draft}), `assets/` and a copy of `.github/workflows/release-from-staging.yml`
  (a push only triggers workflows present in the pushed commit). The workflow creates/updates the release, uploads
  the assets with sha256 sums, and deletes the staging branch.
