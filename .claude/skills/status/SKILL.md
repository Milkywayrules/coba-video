---
name: status
description: Report where coba-video stands right now - each episode's review level, what is waiting on the human, what is running, what comes next, and what was just done. Use when the human asks "status?", "where are we", "what's next", "current status", or runs /status.
---

# /status

Read-only. Gather facts first, then answer in the human's language (they mix Indonesian and English; match their last
message). Never guess a state you didn't read.

## 1. Gather (cheap commands, no renders)

```bash
git log --oneline -8 && git status --short                       # recent work, anything uncommitted
grep -H "^status:" series/*/episodes/*/episode.yaml               # each episode's status (docs/SYSTEM.md "Episode status")
for f in series/*/episodes/*/episode.yaml; do echo "== $f"; grep "^  - { status" "$f" | tail -2; done   # latest log lines
cat series/*/bible/roadmap.md | head -30                           # planned episodes
ls -t out/ | head -10                                              # newest review material
git ls-remote --heads origin 'release-staging/*'                   # releases still staging
```

Also check background tasks (TaskList / running agents and renders) and the last hand-off in this conversation (open
"Proposals" the human hasn't answered).

## 2. Answer (short, this shape)

1. **Now**: one line per series/episode in progress: episode, review level (1 script, 2a model sheet, 2b storyboard,
   3 rough cut, 4 final cut), status.
2. **Waiting on you**: each open decision as a question, with the file to look at. Nothing → "nothing".
3. **Running**: background renders/agents with a rough time left. Nothing → "nothing".
4. **Next**: the next 1–3 steps after the human's answers, with Claude's pick.
5. **Recently done**: 3–5 lines since the last status.

## Rules

- Never list "post links for Ep NN" as waiting: the human gives the published links when they have them, unasked
  (human, 2026-12-19). Just fill them in when they arrive.
- No new work, no commits: a status answer only reads.
