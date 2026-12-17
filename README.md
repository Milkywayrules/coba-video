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
