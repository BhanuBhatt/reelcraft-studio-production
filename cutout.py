"""Convert white-background AI illustrations into transparent cutout PNGs."""

from __future__ import annotations

import argparse
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

HINT_TEXT = r"""
================================================================================
  CUTOUT.PY — WHITE BACKGROUND TO TRANSPARENT PNG (QUICK CHEAT SHEET)
================================================================================

  COMMAND                                      KYA KARTA HAI
  -------------------------------------------  ---------------------------------
  python cutout.py photo.jpg                   White bg hata kar assets\photo.png banata hai
  python cutout.py photo.jpg -o assets\a.png   Custom naam se PNG save karta hai
  python cutout.py folder_path                 Poore folder ki saari JPG/WEBP -> PNG
  python cutout.py img.jpg --interior          Andar ka white bhi hatata hai (lens/ring)
  python cutout.py img.jpg --sticker 8         Chaaron taraf 8px paper-cut border lagata hai
  python cutout.py img.jpg -t 45               Tolerance badhata hai (kinare white bache toh)
  python cutout.py -hint                       Ye saari commands aur options dikhata hai

================================================================================
"""


def is_near_white(r: int, g: int, b: int, tolerance: int) -> bool:
    return (255 - r) <= tolerance and (255 - g) <= tolerance and (255 - b) <= tolerance


def build_background_mask(
    img: Image.Image, tolerance: int, remove_interior_white: bool
) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    bg = [[False] * w for _ in range(h)]
    queue: deque[tuple[int, int]] = deque()

    def try_enqueue(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not bg[y][x]:
            r, g, b, a = px[x, y]
            if a == 0 or is_near_white(r, g, b, tolerance):
                bg[y][x] = True
                queue.append((x, y))

    for x in range(w):
        try_enqueue(x, 0)
        try_enqueue(x, h - 1)
    for y in range(h):
        try_enqueue(0, y)
        try_enqueue(w - 1, y)

    while queue:
        cx, cy = queue.popleft()
        try_enqueue(cx + 1, cy)
        try_enqueue(cx - 1, cy)
        try_enqueue(cx, cy + 1)
        try_enqueue(cx, cy - 1)

    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0 or bg[y][x]:
                mpx[x, y] = 0
            elif remove_interior_white and is_near_white(r, g, b, max(8, tolerance // 2)):
                mpx[x, y] = 0

    eroded = mask.filter(ImageFilter.MinFilter(3))
    feathered = eroded.filter(ImageFilter.GaussianBlur(0.8))
    return ImageChops.darker(mask, feathered)


def add_sticker_border(rgba: Image.Image, border_px: int) -> Image.Image:
    if border_px <= 0:
        return rgba
    pad = border_px + 4
    w, h = rgba.size
    canvas = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    canvas.paste(rgba, (pad, pad))
    alpha = canvas.getchannel("A")
    expanded = alpha.filter(ImageFilter.MaxFilter(border_px * 2 + 1))
    expanded = expanded.filter(ImageFilter.GaussianBlur(0.6))
    paper_layer = Image.new("RGBA", canvas.size, (248, 243, 232, 255))
    paper_layer.putalpha(expanded)
    return Image.alpha_composite(paper_layer, canvas)


def convert_to_cutout(
    src: Path,
    dst: Path,
    tolerance: int = 30,
    remove_interior_white: bool = False,
    sticker_border: int = 0,
    max_size: int = 1200,
) -> Path:
    with Image.open(src) as img:
        rgba = img.convert("RGBA")
        mask = build_background_mask(rgba, tolerance, remove_interior_white)
        final_alpha = ImageChops.darker(rgba.getchannel("A"), mask)
        rgba.putalpha(final_alpha)
        bbox = rgba.getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        if sticker_border > 0:
            rgba = add_sticker_border(rgba, sticker_border)
        if max(rgba.size) > max_size:
            rgba.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        rgba.save(dst, format="PNG")
    return dst


def main() -> None:
    hint_flags = {"-hint", "--hint", "-h", "--help", "/?"}
    if len(sys.argv) == 1 or any(arg.lower() in hint_flags for arg in sys.argv[1:]):
        print(HINT_TEXT.strip("\n"))
        return

    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("input")
    parser.add_argument("-o", "--output", default="assets")
    parser.add_argument("-t", "--tolerance", type=int, default=30)
    parser.add_argument("--interior", action="store_true")
    parser.add_argument("--sticker", type=int, default=0)
    args = parser.parse_args()

    in_path = Path(args.input)
    out_path = Path(args.output)

    if in_path.is_file():
        clean_name = in_path.stem.removesuffix("_raw") + ".png"
        dst = out_path if out_path.suffix.lower() == ".png" else out_path / clean_name
        print(f"Saved cutout: {convert_to_cutout(in_path, dst, args.tolerance, args.interior, args.sticker)}")
        return

    if not in_path.exists():
        raise SystemExit(f"Input path does not exist: {in_path}")

    exts = {".jpg", ".jpeg", ".webp"}
    files = [p for p in sorted(in_path.iterdir()) if p.suffix.lower() in exts]
    if not files:
        print(f"No JPG/WEBP images found in {in_path}")
        return

    for f in files:
        clean_name = f.stem.removesuffix("_raw") + ".png"
        print(f"Saved cutout: {convert_to_cutout(f, out_path / clean_name, args.tolerance, args.interior, args.sticker)}")


if __name__ == "__main__":
    main()
