# Episode template: "build from zero"

Every episode is one continuous build. Each new part solves a problem the previous state created.
The viewer should always be one question ahead of the narration.

| Beat | Job | Length |
|---|---|---|
| 1. Hook | Title card + the bare starting part on the road slab. Promise: "let's build X from zero". | ≤ 6 s, ≤ 16 words |
| 2..n-2. Problem → part | "But …" (problem, often an alert card) → "So add …" (part drops in, callout tag) → one stat card when a number makes it click. | 4–10 s each |
| n-2. Payoff | Camera pulls back to the whole assembly working. | 3–5 s |
| n-1. Recap | Staggered checklist (3–5 items) of facts already stated in this episode; every episode has one before the teaser. | ~5–12 s |
| n. Outro | Signature line ("Congratulations! You built …") + teaser for next episode. The brand closer (`brand.yaml`, 5 s) follows. | ≤ 5 s |

Rules:
- One idea per beat. If a beat needs two stat cards, split it.
- At most one history card per episode (year + name).
- Numbers on cards use digits; the spoken `say` text spells them out.
- Vary the order of problems, camera moves and stat types between episodes so episodes never feel templated.
- Every episode ends on a teaser that points to a real next episode in `bible/roadmap.md`.

## episode.yaml shape

```yaml
id: ep02
title: { en: ... }                       # add `id:` (Indonesian) per field later if the series goes bilingual
thing: { en: a freehub }
status: scripting                        # docs/SYSTEM.md "Episode status"
status_log:
  - { status: scripting, date: YYYY-MM-DD, note: ... }
published: {}                            # platform -> URL, after posting
closer_cta: "FOLLOW FOR EPISODE 3"       # CTA line of the brand closer
research:                                # mandatory decision (CLAUDE.md research gate)
  status: required                       # or waived, with the human's reason
  reason: ...
  sources:
    - { url: "https://...", backs: "which claim this source supports" }
beats:
  - id: hook
    say: { en: "..." }                   # exactly what the TTS speaks (numbers spelled out)
    caption: { en: "..." }               # optional, if on-screen text differs from say
    visual: "plain-language description of what happens on screen"
    parts_added: [wheel_front, wheel_rear]
    cards: [{ type: title, text: { en: "LINE 1 | LINE 2" } }]   # types: title, stat, alert, recap
    callouts: [{ part: hub, text: { en: HUB } }]
    camera: "slow orbit left, start wide"
    pause_before_ms: 1000                # optional: silence BEFORE the first word (cold open; pipeline/pace.py `lead_s`)
    pause_after_ms: 1000                 # optional: silence after this beat (overrides pacing.beat_pause_ms)
    reveal: true                         # optional: after_reveal pause (a number or finished build to take in)
```
