---
name: unify
description: Bring the whole coba-video repo in line with the latest decisions after a stretch of iteration - wording, glossary terms, names in code and files, docs, skills, bible comments, numbers, and lessons that have become rules. Use when the human asks to "unify", "sync everything to the latest", "rapihin repo", "samain semua", or runs /unify.
---

# /unify

After many rounds, decisions live in different places at different ages. /unify makes every place say the newest thing.

## Order of authority (newest wins inside each level)

1. The human's decisions in conversation (and `status_log` notes that quote them).
2. `CLAUDE.md`.
3. Bible + `brand.yaml` (values), then `docs/LESSONS.md` (newest round wins over older rounds).
4. Skills (`.claude/skills/`), agents (`.claude/agents/`).
5. Docs (`README.md`, `docs/*.md`, bible `*.md`), then code comments, CLI help text, names of files/flags/identifiers.

## 1. Collect what changed

- Since the last unify: `git log --oneline --grep="^unify" -1`, then `git log <that>..HEAD --oneline` and the
  LESSONS rounds and `status_log` lines added since.
- Write a short list of decisions/terms/numbers that changed (e.g. caps 140/170, closer 5 s, "storyboard" not "stills").

## Scope (everything, not only docs)

- AI-facing files: `CLAUDE.md`, `.claude/skills/**`, `.claude/agents/**`, `.claude/settings.json` hooks, prompts inside
  scripts.
- Diagrams: every mermaid block in docs must match the real pipeline (files, order, tools); check against the code.
- Code: file and folder names, flags, identifiers, types, constants, comments, CLI help, log messages, default paths.
- Data: bible YAML comments, `episode.yaml` status/status_log, generated JSON (regenerate, never hand-edit).
- Docs: README, docs/*.md, bible *.md, roadmap.

## 2. Sweep (a sonnet subagent, medium effort, with the list from step 1 and the order above)

- **Wording and glossary**: one term per thing (`docs/GLOSSARY.md`, `docs/PRODUCTION-GLOSSARY.md`); grep old terms in
  docs, skills, code, file names, flags, folder defaults, CLI help.
- **Numbers**: caps, durations, loudness, levels, rates: same value everywhere, from the bible/brand.yaml.
- **Lessons → rules**: a lesson that is now a standing rule moves into the skill/bible/CLAUDE.md that applies it;
  LESSONS keeps the history line with a pointer. Don't delete history.
- **Docs**: stale steps, wrong paths/commands (verify against code), duplicates, broken cross-references.
- **Code hygiene**: unused files/exports (verify with grep + `npx tsc --noEmit`), leftover experiments, temp folders,
  out/ experiments whose decision is made (list before deleting).
- **Status**: episode statuses and roadmap rows agree.

Fix directly: factual staleness and naming against decisions already made. Do NOT change rules, taste, approved
content or values on your own: list them. Published episodes' output must not change (render a few Ep01 frames
before/after if shared code moved).

## 3. Check and hand off

- `npx tsc --noEmit`, `npx tsx scripts/choreo-report.ts` for each episode, YAML files parse, `npx tsx scripts/bible.ts`.
- Claude reviews the diff itself, commits as `unify: <summary>` (marks the baseline for the next unify), pushes.
- Hand-off: what changed (grouped, short), then "Fixed before you saw it" and "Proposals" (CLAUDE.md).
