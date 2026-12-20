# Lays out the tiles rendered by scripts/model-sheet.ts into out/.../sheet_<group>.jpg (called by that script; arg = JSON spec).
import json, re, sys, os
from PIL import Image, ImageDraw, ImageFont

spec = json.loads(sys.argv[1])
out = spec["outDir"]
TILE0, LABEL_W, HEAD_H, GAP = 430, 230, 44, 4
cols = spec["cols"]
def font(sz):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()
f_lab, f_head = font(17), font(18)
for group, rows in spec["groups"].items():
    cols = spec.get("colsByGroup", {}).get(group, spec["cols"])
    TILE = min(TILE0, (2400 - LABEL_W) // len(cols) - GAP)  # keep the sheet at most ~2400 px wide
    W = LABEL_W + len(cols) * (TILE + GAP)
    H = HEAD_H + len(rows) * (TILE + GAP)
    img = Image.new("RGB", (W, H), (14, 16, 24))
    d = ImageDraw.Draw(img)
    d.text((10, 12), group, fill=(255, 180, 90), font=f_head)
    for ci, (_, title) in enumerate(cols):
        d.text((LABEL_W + ci * (TILE + GAP) + 8, 12), title, fill=(220, 225, 235), font=f_head)
    for ri, label in enumerate(rows):
        y = HEAD_H + ri * (TILE + GAP)
        words = re.sub(r"(_)", r"\1 ", label).split(" ")
        line, ly = "", y + 10
        for w in words:
            if len(line + w) > 16:
                d.text((10, ly), line, fill=(220, 225, 235), font=f_lab); ly += 22; line = w
            else: line += w
        d.text((10, ly), line, fill=(220, 225, 235), font=f_lab)
        for ci, (col, _) in enumerate(cols):
            p = os.path.join(out, "tiles", f"{group}__{re.sub('[^a-z0-9_]+', '_', label, flags=re.I)}__{col}.png")
            if os.path.exists(p):
                t = Image.open(p).convert("RGB").resize((TILE, TILE), Image.LANCZOS)
                img.paste(t, (LABEL_W + ci * (TILE + GAP), y))
    path = os.path.join(out, f"sheet_{group}.jpg")
    img.save(path, quality=88)
    print(path, img.size)
