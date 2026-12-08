"""Colors: extract a palette from an image or logo.

(Shade scales and contrast checks run instantly in the browser -
see frontend/src/lib/color.ts.)
"""
from __future__ import annotations

import numpy as np
from PIL import Image

from ...core.imaging import load_image


def _dist(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def extract_palette(data: bytes, count: int = 6, ignore_white_black: bool = False) -> list[dict]:
    """Most common colors of the visible (non-transparent) pixels.

    Returns [{"hex": "#1e40af", "rgb": [30, 64, 175], "percent": 41.2}, ...]
    sorted by how much of the image each color covers.
    """
    img = load_image(data, svg_size=400).image.convert("RGBA")
    img.thumbnail((200, 200))
    arr = np.asarray(img)
    visible = arr[arr[..., 3] >= 128][:, :3]
    if not len(visible):
        return []
    pixels = visible.tolist()
    strip = Image.fromarray(visible.reshape(1, -1, 3).astype(np.uint8), "RGB")
    # Ask for extra clusters, then merge near-duplicates.
    q = strip.quantize(colors=min(256, count * 3), method=Image.Quantize.MEDIANCUT)
    palette = q.getpalette() or []
    counts = sorted(q.getcolors() or [], reverse=True)
    total = len(pixels)
    found: list[dict] = []
    for n, idx in counts:
        rgb = tuple(palette[idx * 3 : idx * 3 + 3])
        if ignore_white_black and (min(rgb) > 240 or max(rgb) < 15):
            continue
        near = next((f for f in found if _dist(tuple(f["rgb"]), rgb) < 28), None)
        if near:
            near["percent"] += n / total * 100
            continue
        found.append({"hex": "#{:02x}{:02x}{:02x}".format(*rgb), "rgb": list(rgb), "percent": n / total * 100})
        if len(found) >= count:
            break
    for f in found:
        f["percent"] = round(f["percent"], 1)
    return sorted(found, key=lambda f: f["percent"], reverse=True)
