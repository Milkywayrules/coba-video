# Pipeline (Python)

## Setup (CPU, Python 3.12; voxcpm needs < 3.13)

```bash
uv venv --python 3.12 .venv-tts
uv pip install --python .venv-tts/bin/python voxcpm faster-whisper soundfile pyyaml num2words
```

Model weights download from Hugging Face on first run (VoxCPM2 ≈ 5 GB, needs ~11 GB RAM; whisper small ≈ 0.5 GB).

## Steps

| Step | Command | Output |
|---|---|---|
| Narration | `python pipeline/voice.py series/road-bike/episodes/ep01-build-a-road-bike --lang en` | `out/<series>/<ep>/<lang>/beats/*.wav`, `manifest.json` |
| Re-do a beat | add `--only beat_id other_id` | replaces those beats |

`manifest.json` drives the render: each beat's `duration_s` sets its scene length, `words` drive the captions.
Beats with `flag: true` (ASR word error rate > 15 %) need a listen or a re-take.
