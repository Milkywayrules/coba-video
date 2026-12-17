# coba-video

AI-made short-form explainer videos (YouTube Shorts, TikTok, Reels), 1–3 minutes, vertical 9:16.
A human picks the topics and approves the work. AI does the rest: script, voice, 3D animation, captions, assembly.

## Layout

```
coba-video/
├── series/                  one folder per series or title
│   └── road-bike/           "How a Road Bike Works"
│       ├── bible/           series identity: style, voice, canon, episode template
│       ├── episodes/        one folder per episode (episode.yaml = script + beats)
│       └── remotion/        series-specific 3D parts and scenes
├── shared/                  Remotion components reused by every series (captions, cards, camera, toon look)
└── pipeline/                Python tools: TTS → timing → captions → render → publish kit
```

A new series = a new folder under `series/` with its own `bible/`. Nothing in one series' bible applies to another.

## Pipeline (per episode, per language)

1. `episode.yaml` holds the beats: narration per language, what is on screen, on-screen cards.
2. TTS each beat → audio clips + exact beat durations (the timing manifest).
3. Forced alignment of the known script → word timestamps → captions.
4. Remotion renders the same visuals for every language; each beat stretches to its narration.
5. ffmpeg muxes voice + music; the publish kit (title, description, hashtags, AI disclosure) is written next to the video.

## Stack (all free / open source, commercial use allowed)

| Part | Tool |
|---|---|
| Visuals | Remotion 4.x + React Three Fiber (toon-shaded 3D, code-built parts) |
| Voice | VoxCPM2 (EN + ID), fallback Kokoro (EN) |
| Captions | WhisperX forced alignment |
| Music | ACE-Step (optional) |
| Assembly | ffmpeg |

Rendered videos are not committed (`out/` is gitignored).

## Visuals: run it

```
npm install
npm run bible        # series/<slug>/bible/series.yaml -> series/<slug>/remotion/bible.generated.json (commit the JSON)
npm run fonts        # only if public/fonts is missing: download the OFL fonts the bible names
npm run studio       # live preview
npm run still  -- RoadBike-GhostDemo out/ghost_f90.png --frame=90
npm run render -- RoadBike-GhostDemo out/ghost_demo.mp4   # REMOTION_CONCURRENCY=2 if the machine is busy
```

A series registers compositions by exporting `compositions` from `series/<slug>/remotion/index.tsx`;
`src/Root.tsx` picks every series up automatically. Shared building blocks (toon material + outlines, stage,
spec-tag cards, callouts, captions, gear/chain geometry, the Ghost/Focus/Highlight system) live in `shared/`.
`remotion.config.ts` uses the preinstalled Chromium when present and falls back to Remotion's own download.

### Reference bike + focus system

`series/road-bike/remotion/bike/` is a complete procedural road bike (real mm dimensions, one component per part,
stable part ids in `parts.ts`). Every scene reuses it and drives it from the frame:

```tsx
<Bike timeline={[{ frame: 0, states: { "*": "solid" } },
                 { frame: 30, states: { drivetrain: "solid", "*": "ghost" } },   // ids or groups, "*" = rest
                 { frame: 120, states: { drivetrain: "solid", "*": "hidden" } }]}
      highlight={[{ ids: ["chainring_big"], from: 75, to: 129 }]} />
```

Looks (ghost, highlight, rim light, min edge contrast, safe zones, materials) come from the bible; nothing is hard-coded.
Check edge contrast of dark parts: render a still and its id pass (`--props='{"idPass":true}'`), then
`npx tsx scripts/part-ids.ts --json > ids.json` and `python3 scripts/edge-contrast.py final.png idpass.png ids.json`.
