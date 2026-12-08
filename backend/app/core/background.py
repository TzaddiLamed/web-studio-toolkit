"""Background removal and trimming for logos.

Two methods:
  * color key - make one color (e.g. the white behind a logo) transparent.
    Fast, exact, perfect for flat logos. Edges are softened and "decontaminated"
    so there's no white halo when the logo goes on a dark background.
  * AI (rembg) - a neural network that finds the subject. For photos or busy
    backgrounds. The model (~170 MB) downloads automatically on first use.
"""
from __future__ import annotations

import importlib.util
import os
import threading
from collections import Counter

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

AI_AVAILABLE = importlib.util.find_spec("rembg") is not None
AI_MODEL = os.environ.get("STUDIO_REMBG_MODEL", "u2net")
_session = None
_session_lock = threading.Lock()


def detect_background(img: Image.Image, min_share: float = 0.5) -> tuple[int, int, int] | None:
    """The color around the edges, if one color covers at least min_share of the border."""
    rgba = img.convert("RGBA")
    small = rgba.copy()
    small.thumbnail((200, 200))
    w, h = small.size
    px = small.load()
    border = [px[x, y] for x in range(w) for y in (0, h - 1)] + [px[x, y] for y in range(h) for x in (0, w - 1)]
    opaque = [p for p in border if p[3] > 200]
    if len(opaque) < len(border) * min_share:
        return None  # edges are already mostly transparent
    # quantize to tolerate JPEG noise
    counts = Counter((r // 8, g // 8, b // 8) for r, g, b, _ in opaque)
    (key, n), = counts.most_common(1)
    if n < len(border) * min_share:
        return None
    matches = [p for p in opaque if (p[0] // 8, p[1] // 8, p[2] // 8) == key]
    return tuple(int(round(sum(p[i] for p in matches) / len(matches))) for i in range(3))  # type: ignore[return-value]


def color_key(
    img: Image.Image,
    color: tuple[int, int, int],
    tolerance: float = 12,
    softness: float = 35,
    edges_only: bool = False,
) -> Image.Image:
    """Make pixels close to `color` transparent.

    tolerance: 0-100, how different a pixel may be and still count as background.
    softness:  0-100, width of the soft edge beyond the tolerance.
    edges_only: only remove background connected to the image border (keeps
                e.g. white text inside a colored badge).
    """
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba).astype(np.float32)
    rgb, alpha = arr[..., :3], arr[..., 3]
    key = np.array(color, dtype=np.float32)
    dist = np.sqrt(((rgb - key) ** 2).sum(axis=-1)) / (np.sqrt(3) * 255) * 100  # 0..100

    bg = dist <= tolerance
    band = max(0.0, softness)
    if edges_only:
        bg = _connected_to_border(bg)
    new_alpha = np.full(dist.shape, 255.0, dtype=np.float32)
    new_alpha[bg] = 0
    if band > 0:
        near = np.asarray(
            Image.fromarray((bg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), dtype=bool
        )
        ramp = (~bg) & near & (dist < tolerance + band)
        new_alpha[ramp] = np.clip((dist[ramp] - tolerance) / band, 0, 1) * 255
        # Decontaminate: remove the background color mixed into soft edge pixels.
        a = (new_alpha[ramp] / 255.0)[:, None]
        safe = np.maximum(a, 0.05)
        rgb[ramp] = np.clip((rgb[ramp] - key * (1 - a)) / safe, 0, 255)
    out_alpha = np.minimum(alpha, new_alpha)
    out = np.dstack([rgb, out_alpha]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def _connected_to_border(mask: np.ndarray) -> np.ndarray:
    """Keep only True regions that touch the image edge (flood fill from outside)."""
    h, w = mask.shape
    m = Image.new("L", (w + 2, h + 2), 255)  # 1px frame of "background" around the image
    m.paste(Image.fromarray((mask * 255).astype(np.uint8)), (1, 1))
    ImageDraw.floodfill(m, (0, 0), 128, thresh=0)
    return (np.asarray(m)[1:-1, 1:-1] == 128)


def ai_remove(img: Image.Image) -> Image.Image:
    """Remove the background with rembg (downloads the model on first use)."""
    if not AI_AVAILABLE:
        raise RuntimeError("AI background removal isn't installed. Use 'Auto' or 'Pick color' instead.")
    global _session
    from rembg import new_session, remove

    with _session_lock:
        if _session is None:
            _session = new_session(AI_MODEL)
    return remove(img.convert("RGBA"), session=_session).convert("RGBA")


def content_bbox(img: Image.Image, threshold: int = 8) -> tuple[int, int, int, int] | None:
    """Bounding box of visible content: non-transparent pixels, or for opaque
    images, pixels that differ from the detected background."""
    rgba = img.convert("RGBA")
    a = rgba.getchannel("A")
    if a.getextrema()[0] < 255:
        return a.point(lambda v: 255 if v > threshold else 0).getbbox()
    bg = detect_background(rgba)
    if bg is None:
        return (0, 0, rgba.width, rgba.height)
    arr = np.asarray(rgba.convert("RGB")).astype(np.int16)
    diff = np.abs(arr - np.array(bg, dtype=np.int16)).max(axis=-1) > 24
    if not diff.any():
        return None
    ys, xs = np.where(diff)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def trim(img: Image.Image, padding: int = 0) -> Image.Image:
    """Crop to the content, then add `padding` transparent pixels on every side."""
    rgba = img.convert("RGBA")
    box = content_bbox(rgba)
    if box:
        rgba = rgba.crop(box)
    if padding > 0:
        canvas = Image.new("RGBA", (rgba.width + 2 * padding, rgba.height + 2 * padding), (0, 0, 0, 0))
        canvas.paste(rgba, (padding, padding))
        rgba = canvas
    return rgba


def ink_density(img: Image.Image) -> float:
    """Share of the (trimmed) box covered by visible pixels, 0-1. A solid square
    is 1.0; a thin wordmark might be 0.3."""
    a = np.asarray(img.convert("RGBA").getchannel("A"), dtype=np.float32) / 255
    return float(a.mean()) if a.size else 0.0
