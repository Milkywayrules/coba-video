#!/usr/bin/env python3
"""Measure silhouette edge contrast of dark parts against the backdrop (bible look.min_edge_contrast).

  npx tsx scripts/part-ids.ts --json > ids.json
  npm run still -- RoadBike-GhostDemo out/ghost_f30.png --frame=30
  npm run still -- RoadBike-GhostDemo out/ghost_id_f30.png --frame=30 --props='{"idPass":true}'
  python3 scripts/edge-contrast.py out/ghost_f30.png out/ghost_id_f30.png ids.json [part ...]

The id pass (flat color per part, no outlines) gives each part's exact silhouette. For every silhouette pixel that touches the
backdrop (not another part) we take the brightest pixel of the final render within 4 px outward (the rim/outline line the
viewer sees; the id pass has no outlines, so this band covers the body's own fresnel rim light just inside the silhouette
and the outline hull just outside) and the local backdrop luminance 9-14 px outward, and compute the WCAG-style ratio
(L_edge+0.05)/(L_bg+0.05). Edge band = 3 px inside .. 4 px outside the silhouette; the brightest pixel of the band is used
(the contour line the eye follows). "p10" = the weakest 10% of silhouette samples, "min" = the single worst sample.
Default parts = those made of dark materials; pass part names (or --all) to measure others.
"""
import json
import sys

import numpy as np
from PIL import Image

DARK = ["tire_front", "tire_rear", "rim_front", "rim_rear", "saddle", "chainring_big", "chainring_small", "crank_right", "crank_left",
        "pedal_right", "pedal_left", "handlebar", "stem", "brake_lever_left", "brake_lever_right"]
args = [a for a in sys.argv[1:] if not a.startswith("--")]
final_path, id_path, ids_path, *only = args
if not only and "--all" not in sys.argv:
    only = DARK
final = np.asarray(Image.open(final_path).convert("RGB"), dtype=np.float64) / 255.0
idimg = np.asarray(Image.open(id_path).convert("RGB")).astype(np.int16)
ids = json.load(open(ids_path))


def lum(rgb):
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return lin @ np.array([0.2126, 0.7152, 0.0722])


L = lum(final)
LID = lum(idimg.astype(np.float64) / 255.0)
H, W = L.shape
masks = {k: (np.abs(idimg - np.array(v, dtype=np.int16)).max(axis=2) <= 3) for k, v in ids.items()}
anypart = np.zeros((H, W), bool)
for m in masks.values():
    anypart |= m
bg = ~anypart
# "strict" backdrop: at least 2 px from any part, so anti-aliased seams between two parts never count as backdrop
near = anypart.copy()
for _dy, _dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
    _s = np.zeros_like(anypart)
    _s[max(_dy, 0) : H + min(_dy, 0), max(_dx, 0) : W + min(_dx, 0)] = anypart[max(-_dy, 0) : H + min(-_dy, 0), max(-_dx, 0) : W + min(-_dx, 0)]
    near |= _s
bgstrict = ~near

SHIFTS = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]


def shift(a, dy, dx, fill):
    out = np.full_like(a, fill)
    ys, yd = (slice(max(dy, 0), H + min(dy, 0)), slice(max(-dy, 0), H + min(-dy, 0)))
    xs, xd = (slice(max(dx, 0), W + min(dx, 0)), slice(max(-dx, 0), W + min(-dx, 0)))
    out[ys, xs] = a[yd, xd]
    return out


def dilate(a, r):
    """Chebyshev dilation by r px (3x3 steps)."""
    out = a.copy()
    for _ in range(r):
        grown = out.copy()
        for dy, dx in SHIFTS:
            grown |= shift(out, dy, dx, False)
        out = grown
    return out


def boxsum(a, r):
    """Sum over (2r+1)^2 windows via an integral image."""
    c = np.pad(a, ((r + 1, r), (r + 1, r))).cumsum(0).cumsum(1)
    return c[2 * r + 1 :, 2 * r + 1 :] - c[: -2 * r - 1, 2 * r + 1 :] - c[2 * r + 1 :, : -2 * r - 1] + c[: -2 * r - 1, : -2 * r - 1]


def measure(mask):
    ys, xs = np.nonzero(mask)
    if len(ys) == 0:
        return None
    # silhouette samples: part pixels with a strict-backdrop pixel within 2 px (so seams between two parts never count)
    boundary = mask & dilate(bgstrict, 2)
    by, bx = np.nonzero(boundary)
    if len(by) == 0:
        return None
    # edge band = 3 px inside .. 4 px outside the silhouette, never other parts
    outside = dilate(mask, 4) & ~anypart
    inside = mask & dilate(~mask, 3)
    band = outside | inside
    Lband = np.where(band, L, 0.0)
    # brightest band pixel within 2 px of each sample (the contour line the eye follows; smooths staircase aliasing)
    edge_img = Lband.copy()
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            edge_img = np.maximum(edge_img, shift(Lband, dy, dx, 0.0))
    edge = edge_img[by, bx]
    # backdrop luminance around each sample: id pass (no outlines) restricted to strict-backdrop pixels, 41x41 window
    wsum = boxsum(bgstrict.astype(np.float64), 20)
    lsum = boxsum(np.where(bgstrict, LID, 0.0), 20)
    bgl_i = (lsum / np.maximum(wsum, 1))[by, bx]
    bgl_i = np.where(wsum[by, bx] > 20, bgl_i, np.nan)
    ok = ~np.isnan(bgl_i)
    if ok.sum() == 0:
        return None
    ratio = (edge[ok] + 0.05) / (bgl_i[ok] + 0.05)
    return ok.sum(), ratio, (by[ok], bx[ok]), float(np.median(bgl_i[ok]))


dump_path = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--dump=")), None)
dump = (final * 255).astype(np.uint8).copy() if dump_path else None
print(f"{'part':18} {'samples':>7} {'mean':>6} {'p10':>6} {'min':>6} {'>=3:1':>6} {'L_bg':>6}")
allr = []
for k in ids:
    if only and k not in only:
        continue
    res = measure(masks[k])
    if res is None:
        continue
    n, r, pts, bgl = res
    if dump is not None:
        for (yy, xx), rr in zip(zip(*pts), r):
            dump[yy, xx] = (255, 0, 0) if rr < 3 else (0, 255, 0)
    if n < 30:
        continue
    allr.append(r)
    print(f"{k:18} {n:7d} {r.mean():6.2f} {np.percentile(r, 10):6.2f} {r.min():6.2f} {100 * (r >= 3).mean():5.0f}% {bgl:6.3f}")
if dump is not None:
    Image.fromarray(dump).save(dump_path)
if allr:
    r = np.concatenate(allr)
    print(f"{'ALL LISTED':18} {len(r):7d} {r.mean():6.2f} {np.percentile(r, 10):6.2f} {r.min():6.2f} {100 * (r >= 3).mean():5.0f}%")
