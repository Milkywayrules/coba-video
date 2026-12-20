#!/usr/bin/env python3
"""Compare two folders of PNG stills (regression gate, scripts/regress-stills.ts). Run with `python3 -I` (needs numpy + Pillow).

  python3 -I scripts/image-diff.py --base out/regress/<ep>/baseline --cur out/regress/<ep>/current --diff out/regress/<ep>/diff

Every PNG in --base must exist in --cur with the same size. Per image: `frac` = share of pixels where any RGB channel differs by more than --tol (/255),
`mae` = mean absolute error over all channels (0..255 scale). An image passes when frac <= --max-frac and mae <= --max-mae. A failing image gets an
amplified abs-diff PNG (x8, clipped) in --diff. Exit 0 when all pass, 1 otherwise. --names a.png,b.png limits the check to those files.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.int16)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--cur", required=True)
    ap.add_argument("--diff", required=True)
    ap.add_argument("--tol", type=int, default=8, help="channel difference (of 255) above which a pixel counts as different")
    ap.add_argument("--max-frac", type=float, default=0.0002, help="allowed share of different pixels (0.0002 = 0.02 %%)")
    ap.add_argument("--max-mae", type=float, default=0.05)
    ap.add_argument("--names", default="")
    a = ap.parse_args()

    names = [n for n in a.names.split(",") if n] or sorted(f for f in os.listdir(a.base) if f.endswith(".png"))
    if not names:
        print(f"no PNGs in {a.base}")
        return 1
    os.makedirs(a.diff, exist_ok=True)
    for old in os.listdir(a.diff):
        if old.endswith(".png"):
            os.remove(os.path.join(a.diff, old))
    failed = 0
    worst = (0.0, 0.0)
    for n in names:
        pb, pc = os.path.join(a.base, n), os.path.join(a.cur, n)
        if not os.path.exists(pc):
            print(f"FAIL {n}: missing in {a.cur}")
            failed += 1
            continue
        b, c = load(pb), load(pc)
        if b.shape != c.shape:
            print(f"FAIL {n}: size {b.shape[1]}x{b.shape[0]} vs {c.shape[1]}x{c.shape[0]}")
            failed += 1
            continue
        d = np.abs(b - c)
        frac = float((d.max(axis=2) > a.tol).mean())
        mae = float(d.mean())
        worst = (max(worst[0], frac), max(worst[1], mae))
        if frac > a.max_frac or mae > a.max_mae:
            failed += 1
            Image.fromarray(np.clip(d * 8, 0, 255).astype(np.uint8)).save(os.path.join(a.diff, n))
            print(f"FAIL {n}: {frac * 100:.4f} % of pixels differ by > {a.tol}/255 (max {a.max_frac * 100:.4f} %), MAE {mae:.4f} (max {a.max_mae})  -> {os.path.join(a.diff, n)}")
    print(f"{len(names) - failed}/{len(names)} images pass (worst: {worst[0] * 100:.4f} % pixels, MAE {worst[1]:.4f})")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
