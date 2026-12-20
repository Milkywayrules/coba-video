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

```mermaid
flowchart TD
    idea([You: topic idea]) --> isNew{New series?}
    isNew -- yes --> newSeries["/new-series<br/>folder + bible interview"]
    newSeries --> casting["/voice-casting<br/>pick the narrator"]
    casting --> newEp
    isNew -- no --> newEp["/new-episode<br/>script → episode.yaml<br/>checked against canon"]
    newEp --> ok1{You approve<br/>the script?}
    ok1 -- edits --> newEp
    ok1 -- yes --> narrate["/narrate<br/>voice per beat, 4 takes,<br/>Whisper check, voice conversion"]
    narrate --> render["/render<br/>scenes + full video"]
    render --> qa["/qa<br/>facts, safe zones, contrast,<br/>caption sync, audio"]
    qa -- fails --> render
    qa --> ok2{You approve<br/>the video?}
    ok2 -- changes --> render
    ok2 -- yes --> kit["/publish-kit<br/>title, description,<br/>hashtags, cover"]
    kit --> rel["/release<br/>draft GitHub release"]
    rel --> post([You post on YT Shorts / TT / IG])
    post --> learn([Views + comments]) --> idea

    render -. delegates .-> pm[[parts-modeler agent<br/>new 3D parts]]
    render -. delegates .-> sb[[scene-builder agent<br/>beats → scenes]]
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
