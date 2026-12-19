#!/usr/bin/env python3
"""Self-generated sound effects (numpy synthesis, no samples, no downloads: our own work, free for commercial use).

    python3 scripts/make-sfx.py

Writes public/sfx/freehub_tick.wav, public/sfx/closer_land.wav and public/sfx/buzz_loop.wav (a soft UI "tock" for each closer element landing: a short low pitch-dropped tone + a tiny wood-like click, ~0.16 s).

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

# buzz_loop.wav (Ep02 `buzz` / `loud`): a soft freehub buzz, a seamless 1.25 s loop. 120 tiny ticks per loop = 96 per second (the ~95 clicks a second of the
# script), each one a miniature of freehub_tick (noise burst + metal ping + low thump) with a slightly different level, over a faint low body (the hub shell).
# Everything is periodic over the loop (the ticks sit on an exact 500-sample grid, tails wrap around): it loops with no seam. Level is set in Ep02.tsx (`buzzVolume`).
SRL = SR
n3 = int(SRL * 1.25)
period = 500  # samples at 48 kHz = 96 Hz
rng3 = np.random.default_rng(11)
tk = np.arange(int(SRL * 0.012)) / SRL
mini_noise = rng3.standard_normal(len(tk))
mini_noise = mini_noise - np.convolve(mini_noise, np.ones(12) / 12, mode="same")
mini = 0.6 * mini_noise * np.exp(-tk / 0.0012) + 0.25 * np.sin(2 * np.pi * 3150 * tk) * np.exp(-tk / 0.0022) + 0.4 * np.sin(2 * np.pi * 190 * tk) * np.exp(-tk / 0.004)
buzz = np.zeros(n3)
for k in range(n3 // period):
    gain = 0.75 + 0.25 * rng3.random()
    i0 = k * period
    seg = mini * gain
    end = i0 + len(seg)
    if end <= n3:
        buzz[i0:end] += seg
    else:  # wrap the tail around the loop point
        buzz[i0:] += seg[: n3 - i0]
        buzz[: end - n3] += seg[n3 - i0 :]
tl = np.arange(n3) / SRL
buzz += 0.12 * np.sin(2 * np.pi * 96 * tl) + 0.06 * np.sin(2 * np.pi * 192 * tl)  # the 96 Hz tone of the ticks (whole cycles per loop: 120)
buzz *= 1.0 + 0.12 * np.sin(2 * np.pi * tl / 1.25)  # one slow swell per loop
# soften the top a little (circular moving average), then normalise
buzz = (np.roll(buzz, 1) + 2 * buzz + np.roll(buzz, -1)) / 4
buzz = buzz / np.max(np.abs(buzz)) * 0.8
write("buzz_loop.wav", buzz)

# freehub_tick_close.wav (Ep02 hook cold open): the same tick as freehub_tick, "close-miked": a fuller body (longer ring of the metal, a longer thump and a
# little ring of the hub shell), so a stream of ~6 clicks a second can reach about -20 LUFS in the cold open without clipping (the plain tick is peaky and
# only reaches about -25 LUFS at that rate). Used for the whole hook (cold open loud, under the voice low, Ep02.tsx); the coast / backpedal beats keep
# freehub_tick. 140 ms, 16-bit mono 48 kHz, deterministic.
rng4 = np.random.default_rng(23)
n4 = int(SR * 0.140)
t4 = np.arange(n4) / SR
nz = rng4.standard_normal(n4)
nz = nz - np.convolve(nz, np.ones(24) / 24, mode="same")
click4 = nz * np.exp(-t4 / 0.008)
ping4 = (np.sin(2 * np.pi * 3150 * t4) + 0.5 * np.sin(2 * np.pi * 5230 * t4) + 0.3 * np.sin(2 * np.pi * 7410 * t4)) * np.exp(-t4 / 0.030)
thump4 = np.sin(2 * np.pi * 190 * t4) * np.exp(-t4 / 0.040)
shell4 = np.sin(2 * np.pi * 820 * t4) * np.exp(-t4 / 0.040)
x4 = 0.35 * click4 + 0.30 * ping4 + 0.50 * thump4 + 0.40 * shell4
x4 *= np.minimum(1.0, t4 / 0.0004)
x4 *= np.minimum(1.0, (n4 - np.arange(n4)) / (0.020 * SR))
x4 = x4 / np.max(np.abs(x4)) * 0.8
write("freehub_tick_close.wav", x4)

# ======================================================================================================================================================
# EP02 ("The Click") HUB SOUNDS: the "1crisp" freehub tick (picked by the human) and everything built from it. Every hub sound of Ep02 comes from these
# files (freehub_crisp_<n>.wav single ticks, buzz_crisp_loop.wav); Ep01 keeps freehub_tick.wav / buzz_loop.wav above, untouched (these older files and
# freehub_tick_close.wav are no longer used by Ep02). The crisp tick is peaky (a ~2 ms noise snap + high pings), so each file gets a gentle soft limiter
# (tanh, no added body or low thump) to raise its loudness at the same peak. Deterministic: fixed seeds.
# ======================================================================================================================================================
hp = lambda x, k: x - np.convolve(x, np.ones(k) / k, mode="same")


def crisp_tick(rng, dur=0.045, noise_tau=0.0018, noise_k=8, pings=((4300, 1), (6900, 0.6), (9100, 0.3)), ping_tau=0.005, thump_f=210, thump_tau=0.006,
               mix=(1.0, 0.35, 0.25), jitter=0.10):
    """One crisp freehub tick (48 kHz): high-passed noise snap + 3 metal pings + a small thump; the per-call jitter moves the decay and the ping pitch a little."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    j = 1 + jitter * (rng.random() - 0.5)
    nz = hp(rng.standard_normal(n), noise_k) * np.exp(-t / (noise_tau * j))
    pg = sum(a * np.sin(2 * np.pi * f * j * t + rng.random() * 6.28) for f, a in pings) * np.exp(-t / (ping_tau * j))
    th = np.sin(2 * np.pi * thump_f * t) * np.exp(-t / thump_tau)
    y = mix[0] * nz / (np.max(np.abs(nz)) + 1e-9) + mix[1] * pg + mix[2] * th
    y *= np.minimum(1.0, t / 0.0002)
    y *= np.minimum(1.0, (n - np.arange(n)) / (0.006 * SR))
    return y / np.max(np.abs(y))


def _resample(y: np.ndarray, factor: int, up: bool) -> np.ndarray:
    """FFT resample by an integer factor (band-limited)."""
    n = len(y)
    X = np.fft.rfft(y)
    if up:
        return np.fft.irfft(np.concatenate([X, np.zeros(len(X) * (factor - 1))]), n * factor) * factor
    return np.fft.irfft(X[: n // (2 * factor) + 1], n // factor) / factor


def soft_limit(y: np.ndarray, drive: float = 2.0, peak: float = 0.95) -> np.ndarray:
    """Gentle TRUE-peak limiter: tanh soft clip at 4x oversampling (so no inter-sample overshoot is created), back to 48 kHz, then scaled so the 4x-oversampled
    (true) peak equals `peak`. Raises the average level of a peaky click at the same true peak; adds no body (the spectrum shifts only slightly)."""
    z = _resample(np.tanh(drive * _resample(y, 4, True)), 4, False)
    tp = np.max(np.abs(_resample(z, 4, True)))
    return z / tp * peak


CRISP_DRIVE = 4.0
CRISP_PEAK = 0.92  # TRUE peak: x1.15 (cold open) x ~0.71 (Remotion mix) = about -2.5 dBFS true peak in the render, clear of the -1.5 dBTP of the draft loudnorm
# 6 single-tick variants (different seeds): Ep02 cycles through them by click index so repeated clicks are never identical
for i in range(6):
    write(f"freehub_crisp_{i + 1}.wav", soft_limit(crisp_tick(np.random.default_rng(300 + i)), CRISP_DRIVE, CRISP_PEAK))

# buzz_crisp_loop.wav: seamless 1.25 s loop, 120 crisp ticks = 96 clicks per second, each on the exact 500-sample grid (tails wrap around the loop point),
# each with its own noise / jitter / level (0.75..1.0). Same construction as buzz_loop.wav, but no extra low tone (the sound is the crisp tick only).
n5 = int(SR * 1.25)
rng5 = np.random.default_rng(41)
bz = np.zeros(n5)
for k in range(n5 // 500):
    seg = crisp_tick(rng5) * (0.75 + 0.25 * rng5.random())
    i0 = k * 500
    end = i0 + len(seg)
    if end <= n5:
        bz[i0:end] += seg
    else:
        bz[i0:] += seg[: n5 - i0]
        bz[: end - n5] += seg[n5 - i0 :]
bz = bz / np.max(np.abs(bz))
write("buzz_crisp_loop.wav", soft_limit(bz, 1.2, 0.8))
