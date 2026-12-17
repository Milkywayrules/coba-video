#!/usr/bin/env python3
"""Self-generated sound effects (numpy synthesis, no samples, no downloads: our own work, free for commercial use).

    python3 scripts/make-sfx.py

Writes public/sfx/freehub_tick.wav and public/sfx/closer_land.wav (a soft UI "tock" for each closer element landing: a short low pitch-dropped tone + a tiny wood-like click, ~0.16 s).

freehub_tick.wav: one soft mechanical tick of a freewheel pawl on a ratchet (about 40 ms:
a short filtered-noise burst, a quiet high "ping" of the little metal part and a small low thump), 16-bit mono 48 kHz.
Deterministic (fixed seed). The mix level is set in Ep01.tsx (`tickVolume`), low under the voice.
"""
import wave
from pathlib import Path

import numpy as np

SR = 48000
rng = np.random.default_rng(7)
n = int(SR * 0.060)
t = np.arange(n) / SR

# 1. noise burst (the contact), band-limited by a simple moving-average high-pass
noise = rng.standard_normal(n)
noise = noise - np.convolve(noise, np.ones(24) / 24, mode="same")
click = noise * np.exp(-t / 0.0035)

# 2. a short metal ping (two inharmonic partials)
ping = (np.sin(2 * np.pi * 3150 * t) + 0.5 * np.sin(2 * np.pi * 5230 * t)) * np.exp(-t / 0.007)

# 3. a small body thump
thump = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.012)

x = 0.55 * click + 0.22 * ping + 0.35 * thump
x *= np.minimum(1.0, t / 0.0004)  # 0.4 ms attack ramp, no digital click
x /= np.max(np.abs(x))
x *= 0.8


def write(name: str, y: np.ndarray) -> None:
    out = Path(__file__).resolve().parent.parent / "public" / "sfx" / name
    out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767).astype("<i2").tobytes())
    print("wrote", out, f"{len(y) / SR * 1000:.0f} ms")


write("freehub_tick.wav", x)

# closer_land.wav: a soft "tock" (one per element landing)
n2 = int(SR * 0.16)
t2 = np.arange(n2) / SR
f_inst = 260 * np.exp(-t2 / 0.03) + 150  # pitch drops from ~410 Hz to 150 Hz
tone = np.sin(2 * np.pi * np.cumsum(f_inst) / SR) * np.exp(-t2 / 0.045)
tap = rng.standard_normal(n2)
tap = tap - np.convolve(tap, np.ones(16) / 16, mode="same")
tap *= np.exp(-t2 / 0.0025)
y = 0.8 * tone + 0.25 * tap / np.max(np.abs(tap))
y *= np.minimum(1.0, t2 / 0.002)  # 2 ms attack
y *= np.minimum(1.0, (n2 - np.arange(n2)) / (0.02 * SR))  # 20 ms fade-out
y = y / np.max(np.abs(y)) * 0.8
write("closer_land.wav", y)
