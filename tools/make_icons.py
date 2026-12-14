#!/usr/bin/env python3
"""Generate PNG icons for the PWA manifest (no external assets needed)."""
from pathlib import Path
from PIL import Image, ImageDraw

BG = (13, 15, 20)
ACCENT = (88, 166, 255)
OUT = Path(__file__).resolve().parent.parent / "assets"


def make(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(size * 0.22)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=BG)
    pad = int(size * 0.27)
    d.ellipse([pad, pad, size - pad, size - pad], outline=ACCENT, width=max(2, int(size * 0.035)))
    c = int(size * 0.095)
    d.ellipse([size // 2 - c, size // 2 - c, size // 2 + c, size // 2 + c], fill=ACCENT)
    return img


if __name__ == "__main__":
    for s in (180, 512):
        make(s).save(OUT / f"icon-{s}.png")
        print(OUT / f"icon-{s}.png")
