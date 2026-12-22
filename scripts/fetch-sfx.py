#!/usr/bin/env python3
"""CC0 sound effects from real recordings (bible `sfx`, human 2026-12-21/22: "self-generated or CC0").

    python3 scripts/fetch-sfx.py

Downloads the public preview of each CC0 recording listed in SOURCES, cuts one clean event out of it, fades it, peak-normalises
it to -0.9 dBFS and writes a 16-bit mono 48 kHz wav to public/sfx/. Deterministic for a given source file. The mix level is set in
the episode (under the voice), not here.

Licence rule (bible `sfx`): CC0 needs no credit. CC BY would need the author's name only (no site name). Anything NC or
Sampling+ is never used: the channel is monetised. Each source below was checked on its page ("Creative Commons 0",
creativecommons.org/publicdomain/zero/1.0) on 2026-12-21.
"""
import subprocess
import tempfile
import urllib.request
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT = Path(__file__).resolve().parent.parent / "public" / "sfx"

# out name: (freesound id, preview url, event onset s, length s, what it is)
SOURCES = {
    "chain_clunk": (
        435724,
        "https://cdn.freesound.org/previews/435/435724_706234-hq.mp3",
        6.29,
        0.45,
        "road bike front derailleur, big ring shift (CC0, LampEight): the chain seating on a cog; Ep03 cold open + beat break",
    ),
    "shift_click": (
        267915,
        "https://cdn.freesound.org/previews/267/267915_59530-hq.mp3",
        0.04,
        0.28,
        "bike gear shift click (CC0, ChemiCatz): one lever click + the chain moving one cog; Ep03 every other real shift",
    ),
}


def load(url: str) -> np.ndarray:
    with tempfile.TemporaryDirectory() as d:
        mp3 = Path(d) / "in.mp3"
        req = urllib.request.Request(url, headers={"User-Agent": "coba-video-sfx/1.0"})
        mp3.write_bytes(urllib.request.urlopen(req, timeout=60).read())
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(float) / 32768


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (_, url, onset, length, _) in SOURCES.items():
        x = load(url)
        a = int((onset - 0.03) * SR)
        c = x[a : a + int(length * SR)].copy()
        env = np.ones(len(c))
        env[:48] = np.linspace(0, 1, 48)  # 1 ms fade in: no click at the cut
        n = int(0.05 * SR)
        env[-n:] = np.linspace(1, 0, n)  # 50 ms fade out
        c *= env
        c *= 0.9 / np.max(np.abs(c))
        with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(c, -1, 1) * 32767).astype(np.int16).tobytes())
        print(f"{name}.wav  {len(c) / SR:.2f} s")


if __name__ == "__main__":
    main()
