# How the system works

Three views of the same system. The skills live in `.claude/skills/` (built after Ep01 reached `ready_to_publish`) and the
subagents in `.claude/agents/`:

| Skill | Does | Helper scripts |
|---|---|---|
| /new-series | folder, bible, number, story pattern, voice | `npm run bible` |
| /voice-casting | design, rank and lock a narrator voice | `pipeline/voice.py` |
| /new-episode | script + shot list + research gate (level 1), stops for approval | `npm run bible` |
| /narrate | cloned voice per beat, Whisper check, voice conversion, pacing | `pipeline/voice.py`, `pipeline/vc.py`, `pipeline/pace.py` |
| /render | model sheet, storyboard, rough cut, beats, final | `scripts/render-episode.ts --ep=<series>/<epNN>`, `model-sheet.ts`, `storyboard.ts --ep=<series>/<epNN>` |
| /qa | automatic checks (hard cap 170 s, −14 LUFS) + Claude's frame review | `scripts/qa-video.sh`, `choreo-report.ts --ep=<series>/<epNN>`, `spike-check.py` |
| /publish-kit | one mirrored caption + YouTube title + cover | — |
| /release | draft GitHub release via the staging branch | `scripts/stage-release.sh` |

Every episode script takes `--ep=<series>/<epNN>` (and `--lang`, default `en`) and has no default episode; the parser is `scripts/lib/episodeArgs.ts`. `render-episode.ts --dry-run` prints what it would do. The Python pipeline CLIs still take a positional episode folder.

| Agent | Model / effort | Used by |
|---|---|---|
| fact-checker | sonnet / medium | /new-episode research gate |
| parts-modeler | sonnet / high | new 3D parts after script approval |
| scene-builder | sonnet / high | episode choreography after narration |

## 1. Skills flow (what runs, in what order)

Every review level ends with Claude's own review, then a hand-off with two lists ("Fixed before you saw it",
"Proposals"). Only the human moves an episode past a level; each approved level is merged as one PR (section 4).

```mermaid
flowchart TD
    idea([You: topic idea]) --> isNew{New series?}
    isNew -- yes --> newSeries["/new-series<br/>folder + bible interview"]
    newSeries --> casting["/voice-casting<br/>pick the narrator"]
    casting --> newEp
    isNew -- no --> newEp["/new-episode<br/>script + shot list,<br/>research gate, canon check"]
    newEp --> fc[[fact-checker agent]] --> L1{"Level 1<br/>You approve the script?"}
    L1 -- edits --> newEp
    L1 -- yes --> narrate["/narrate<br/>VoxCPM2 takes, Whisper check,<br/>Chatterbox VC, pacing"]
    L1 -- yes --> sheet["/render model sheet<br/>new parts: solid / ghost / highlight"]
    sheet --> L2a{"Level 2a<br/>You approve the parts?"}
    L2a -- changes --> sheet
    L2a -- yes --> board["/render storyboard<br/>real key frames from the 3D scene"]
    narrate --> board
    board --> L2b{"Level 2b<br/>You approve the look?<br/>(storyboard + narration = animatic)"}
    L2b -- changes --> board
    L2b -- yes --> rough["/render rough cut<br/>half resolution, full fps"]
    rough --> qa3["/qa motion checks<br/>camera, spin, safe zones, captions"]
    qa3 --> L3{"Level 3<br/>You approve the motion?"}
    L3 -- "changes (only that beat)" --> rough
    L3 -- yes --> final["/render final<br/>full resolution, -14 LUFS"]
    final --> qa4["/qa final checks<br/>hard cap 170 s, loudness"]
    qa4 --> L4{"Level 4<br/>You approve to publish?"}
    L4 -- changes --> final
    L4 -- yes --> kit["/publish-kit<br/>title, caption, cover"]
    kit --> rel["/release<br/>draft GitHub release"]
    rel --> post([You post on YT Shorts / TT / IG])
    post --> pub["release made public<br/>status: published"]
    pub --> learn([Views + comments]) --> idea
    learn -. "after every review level<br/>and every post" .-> lessons[["docs/LESSONS.md + skills updated<br/>next episode starts better"]]
    lessons -.-> idea

    sheet -. delegates .-> pm[[parts-modeler agent]]
    board -. delegates .-> sb[[scene-builder agent]]
```

## 2. Product view (who does what)

```mermaid
flowchart LR
    subgraph YOU [You: the orchestrator]
        direction TB
        y1[Pick the topic]
        y2[Approve the script]
        y3[Approve the video]
        y4[Post + read comments]
    end
    subgraph AI [AI: the studio]
        direction TB
        a1[Research + write the script<br/>in the series template]
        a2[Narrate in the locked voice]
        a3[Build 3D parts + scenes<br/>ghost bike style]
        a4[Render + QA]
        a5[Write the publish kit]
    end
    y1 --> a1 --> y2 --> a2 --> a3 --> a4 --> y3 --> a5 --> y4
    y4 -. what worked .-> y1

    subgraph KEEP [What stays the same every episode]
        k1[Look: bible colors, fonts, cards, captions]
        k2[Voice: S2 narrator reference]
        k3[Facts: canon.md]
        k4[Format: build-from-zero template]
    end
    KEEP -. enforces .-> AI
```

## 3. Tech view (files, tools, data flow)

```mermaid
flowchart LR
    subgraph REPO [Git repo: coba-video]
        bible[(bible/series.yaml<br/>canon.md, voices/)]
        ep[(episodes/epNN/<br/>episode.yaml)]
        skills[(.claude/skills/<br/>.claude/agents/)]
        shared[shared/<br/>Ghost + focus, toon look,<br/>cards, captions, camera]
        parts[series/road-bike/remotion/bike/<br/>about 50 code-built part ids + the high-wheeler]
    end

    subgraph VOICE [pipeline/voice.py → vc.py → pace.py · Python]
        tts[VoxCPM2<br/>clone S2_sarcastic_buddy_casting.wav]
        asr[faster-whisper<br/>check words + timings]
        vc[Chatterbox VC<br/>re-voice to the casting sample]
        tts --> asr --> vc
    end

    subgraph VIDEO [Remotion 4 · Node 22]
        comp[Episode composition<br/>React + React Three Fiber]
        chrome[Headless Chromium<br/>SwiftShader, CPU]
        comp --> chrome
    end

    hf[(Hugging Face<br/>model weights)] -. first run .-> VOICE
    ep --> VOICE
    bible --> VOICE
    VOICE -- "paced_manifest.json (pace.py)<br/>beat durations + word times<br/>paced/*.wav" --> comp
    ep --> comp
    bible -- "npm run bible → JSON" --> comp
    shared --> comp
    parts --> comp
    chrome -- frames --> ff[ffmpeg / Remotion encoder]
    ff --> mp4[(out/…/ep01_en.mp4)]
    skills -. guide .-> VOICE
    skills -. guide .-> VIDEO
```

## 4. Git and GitHub flow (verasic governance)

Nothing is committed or pushed to `main` directly (a hook blocks it). One episode is one branch and one PR; the human's
approvals are commits on it. Small fixes, docs and tooling get their own short PRs. Deliverables never enter git.

```mermaid
flowchart TD
    subgraph EPISODE ["An episode: one branch, one draft PR"]
        eb["branch feat/ep03-the-shift<br/>+ draft PR into main"] --> ework[Claude works a review level]
        ework --> ecommit["commits<br/>(hook checks every message)"]
        ecommit --> eci{"ci on every push:<br/>typecheck, Python syntax,<br/>npm test"}
        eci -- red --> ework
        eci -- green --> erev{"You review the level<br/>(1, 2a, 2b, 3, 4)"}
        erev -- changes --> ework
        erev -- "approved 1-3" --> eapp["approval commit<br/>status_log line"] --> ework
        erev -- "approved 4 (final)" --> emerge["You merge the PR<br/>(merge commit keeps<br/>every approval)"]
    end

    subgraph SMALL ["Anything else: fix, docs, tooling"]
        sb["short branch<br/>fix/... docs/... chore/..."] --> spr[small PR] --> sci{ci green?}
        sci -- no --> sb
        sci -- yes --> smerge["Claude squash-merges,<br/>tells you in the hand-off"]
    end

    emerge --> main([main = approved truth])
    smerge --> main
    direct["git push to main"] -. "blocked by pre-push hook" .-> x((no))

    subgraph RELEASE [Deliverables: never in git history]
        stage["scripts/stage-release.sh<br/>orphan branch release-staging/tag"] --> wf["workflow release-from-staging<br/>release + assets + sha256"]
        wf --> draft[(Draft release)]
        draft -- "after you post" --> public[(Public release)]
    end
    erev -. "final approved" .-> stage
```

## Episode status (production tracking)

Each `episode.yaml` has `status` (where the episode is now), `status_log` (each change with a date) and
`published` (platform → URL). `bible/roadmap.md` mirrors `status` for the whole series.

| status | means | set when |
|---|---|---|
| idea | listed on the roadmap only | roadmap written |
| scripting | script + shot list in progress | work starts |
| script_approved | review level 1 passed | human approves script |
| look_approved | review level 2 (2a model sheet + 2b storyboard) passed | human approves look |
| rough_cut_approved | review level 3 (rough cut, half-res) passed | human approves motion |
| final | full-res final rendered, checks running | final render done |
| ready_to_publish | final approved, publish kit written, draft release has final assets | human approves final |
| published | posted; URLs in `published` | human posts |

Only the human's approval moves an episode past an `_approved` step or to `ready_to_publish`. Agents read the
status before working: never edit a script once `script_approved` without moving the status back and saying why.
`ready_to_publish` is the terminal production state; work that depends on a finished episode
(e.g. building skills from its process) may start there, without waiting for `published`.
