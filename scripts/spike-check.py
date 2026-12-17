"""Per-second consecutive-frame difference check (docs/LESSONS.md): flag seconds whose mean frame-to-frame difference is > 2.5x both neighbours,
and single-frame pops (one frame pair far above the frames around it). Writes contact strips around every flag.
  python3 scripts/spike-check.py out/.../ep01_en_draft_v003.mp4 [--out out/review_r8] [--contact]
"""
import argparse, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--out", default="out/review_r8")
ap.add_argument("--contact", action="store_true", help="also write contact.jpg: one frame per second")
a = ap.parse_args()
out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
W, H = 135, 240
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-vf", f"scale={W}:{H}", "-pix_fmt", "gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
fps = float(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", a.video], capture_output=True, text=True).stdout.split("/")[0] or 30)
fps = int(round(fps))
d = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))  # d[i] = difference between frame i and i+1
secs = [d[s * fps:(s + 1) * fps].mean() for s in range(len(d) // fps)]
flags = []
for s_ in range(len(secs)):
    nb = [secs[k] for k in (s_ - 1, s_ + 1) if 0 <= k < len(secs)]
    if nb and secs[s_] > 2.5 * max(nb) and secs[s_] > 0.8:
        flags.append(("second", s_ + 0.5, secs[s_], max(nb)))
for i in range(3, len(d) - 3):
    ctx = np.r_[d[i - 3:i], d[i + 1:i + 4]]
    if d[i] > 1.6 * ctx.max() and d[i] > 6:  # one frame pair clearly above everything around it: a pop
        flags.append(("frame", i / fps, d[i], float(ctx.max())))
print(f"{len(fr)} frames, {len(fr)/fps:.1f} s; per-second mean diff: min {min(secs):.2f} median {np.median(secs):.2f} max {max(secs):.2f}")


def strip(t: float, name: str, n: int = 8, step: int = 1) -> None:
    """n frames, `step` apart, centred on t (a per-second flag uses a step that spans the second)."""
    f0 = max(0, int(round(t * fps)) - (n * step) // 2)
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.video, "-vf", f"select='between(n,{f0},{f0+n*step-1})*not(mod(n-{f0},{step}))',scale=270:480,tile={n}x1", "-frames:v", "1", str(out / name)], capture_output=True)
    if r.returncode:
        print(r.stderr.decode()[:200])


for kind, t, v, nb in flags:
    print(f"SPIKE {kind:6s} t={t:6.2f} s  value {v:5.2f}  neighbours {nb:5.2f}")
    strip(t, f"spike_{t:.1f}.jpg", step=4 if kind == "second" else 1)
if not flags:
    print("no spikes")
if a.contact:
    n = len(fr) // fps
    cols = 10; tw, th = 216, 384
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.video, "-vf", f"fps=1,scale={tw}:{th},tile={cols}x{(n + cols - 1) // cols}", "-frames:v", "1", str(out / "contact.jpg")], capture_output=True)
    print("wrote", out / "contact.jpg", r.stderr.decode()[:200])
