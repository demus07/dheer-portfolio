"""Cuts the landing's six cards from the project renders, one object to a card.

    pip install pillow
    python scripts/prepare-landing.py

Run scripts/prepare-assets.py first: the cards are cut from what it wrote to public/work/.
Writes to public/landing/ and src/content/landing.json.
"""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
OUT = PUBLIC / "landing"
TALL = 1100

# The render, the object's centre as a share of the picture, the crop's height as a share
# of it, and the card's shape, width over height. The projects take turns along the row.
CARDS = [
    ("maatik", "vessel", 0.40, 0.52, 0.80, 0.8, "The vessel in the court"),
    ("light-of-bharat", "dining", 0.70, 0.32, 0.62, 1.0, "Woven pendants over the dining room"),
    ("shararat", "booths", 0.88, 0.62, 0.72, 0.8, "A table lamp in the jazz lounge"),
    ("maatik", "library", 0.50, 0.40, 0.85, 1.0, "The library and its paper lantern"),
    ("light-of-bharat", "chess", 0.46, 0.55, 0.85, 0.8, "Chess tables in the afternoon light"),
    ("shararat", "table", 0.43, 0.40, 0.80, 1.0, "Pendants over the long table"),
]

OUT.mkdir(parents=True, exist_ok=True)
cards = []
for slug, name, cx, cy, share, shape, alt in CARDS:
    im = Image.open(PUBLIC / "work" / slug / f"{name}.webp").convert("RGB")
    w, h = im.size
    ch = h * share
    cw = ch * shape
    x = min(max(cx * w - cw / 2, 0), w - cw)
    y = min(max(cy * h - ch / 2, 0), h - ch)
    card = im.crop((round(x), round(y), round(x + cw), round(y + ch)))
    if card.height > TALL:
        card = card.resize((round(card.width * TALL / card.height), TALL), Image.LANCZOS)
    file = f"{slug}-{name}.webp"
    card.save(OUT / file, quality=82, method=6)
    cards.append({"slug": slug, "src": f"/landing/{file}", "width": card.width, "height": card.height, "alt": alt})
    print(file, card.size)

(ROOT / "src" / "content" / "landing.json").write_text(json.dumps(cards, indent=2) + "\n")
