# studio/library/papercut/_contact/make_sheets.py
# Redraws one labelled contact sheet per library category (_contact/<category>.png) from catalog.json, pieces on a checkerboard so alpha shows.
# Run after adding pieces: python3 studio/library/papercut/_contact/make_sheets.py (needs Pillow).
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
LIB = Path(__file__).resolve().parent.parent; cat = json.loads((LIB / "catalog.json").read_text())["pieces"]
try: F = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 18)
except OSError: F = ImageFont.load_default()
CELL, LBL, COLS = 380, 44, 5
def checker(w, h, s=16):
    im = Image.new("RGBA", (w, h), (235, 231, 222, 255)); d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range((y // s % 2) * s, w, 2 * s): d.rectangle([x, y, x + s - 1, y + s - 1], fill=(222, 216, 204, 255))
    return im
for c in sorted({e["category"] for e in cat}):
    es = [e for e in cat if e["category"] == c]; rows = (len(es) + COLS - 1) // COLS
    sh = Image.new("RGBA", (COLS * CELL, rows * (CELL + LBL) + 50), (48, 46, 58, 255)); d = ImageDraw.Draw(sh)
    d.text((12, 14), f"papercut library / {c}  ({len(es)} pieces)", fill=(255, 255, 255), font=F)
    for i, e in enumerate(es):
        x, y = (i % COLS) * CELL, 50 + (i // COLS) * (CELL + LBL)
        im = Image.open(LIB / e["file"]).convert("RGBA"); s = min((CELL - 20) / im.width, (CELL - 20) / im.height); im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        cell = checker(CELL - 10, CELL - 10); cell.alpha_composite(im, ((cell.width - im.width) // 2, (cell.height - im.height) // 2)); sh.alpha_composite(cell, (x + 5, y))
        d.text((x + 8, y + CELL - 6), e["file"].split("/", 1)[1], fill=(255, 255, 255), font=F); d.text((x + 8, y + CELL + 16), f"{e['size'][0]}x{e['size'][1]}", fill=(180, 180, 190), font=F)
    sh.convert("RGB").save(LIB / "_contact" / f"{c}.png", optimize=True); print(c, len(es), sh.size)
