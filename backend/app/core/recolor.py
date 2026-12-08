"""Recoloring logos. Works on raster images (keeping transparency) and on SVG
text (rewriting fill/stroke colors so the result stays vector).

Modes:
  none      - unchanged
  grayscale - shades of gray
  tint      - like grayscale, but in shades of the chosen color ("goldscale").
              The logo's main tone becomes exactly the chosen color; darker
              parts become darker shades of it, lighter parts lighter tints.
              A one-color logo therefore comes out exactly in the chosen color.
  mono      - solid: every visible pixel becomes exactly the chosen color (flat)
  invert    - dark <-> light
"""
from __future__ import annotations

from collections.abc import Callable
from typing import Literal

import numpy as np
from PIL import Image, ImageOps

from . import svg as svgmod
from .colors import parse_color

RecolorMode = Literal["none", "grayscale", "tint", "mono", "invert"]

# Tint tuning: how far the darkest/lightest tones go, and how strongly a
# difference in brightness moves a tone away from the chosen color.
TINT_DARK_MIX = 0.6  # darkest shade = chosen color mixed 60% toward black
TINT_LIGHT_MIX = 0.75  # lightest tint = chosen color mixed 75% toward white
TINT_GAIN = 1.0  # a brightness difference of 50% moves all the way to the dark/light end


def _luma(r: float, g: float, b: float) -> float:
    """Same weights Pillow uses for grayscale ("L" mode), so raster and SVG match."""
    return r * 0.299 + g * 0.587 + b * 0.114


def luminance_gray(hex_color: str) -> str:
    r, g, b, _ = parse_color(hex_color)
    v = round(_luma(r, g, b))
    return f"#{v:02x}{v:02x}{v:02x}"


def invert_hex(hex_color: str) -> str:
    r, g, b, _ = parse_color(hex_color)
    return f"#{255 - r:02x}{255 - g:02x}{255 - b:02x}"


def tint_palette(color: str) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """(darkest, chosen, lightest) RGB as float arrays."""
    c = np.array(parse_color(color)[:3], dtype=np.float32)
    dark = c * (1 - TINT_DARK_MIX)
    light = c + (255 - c) * TINT_LIGHT_MIX
    return dark, c, light


def tint_values(luma: np.ndarray, median: float, color: str) -> np.ndarray:
    """Map brightness values (0..255) to RGB tones of `color`.

    t = 0.5 at the median brightness (exactly the chosen color), toward 0 for
    darker values (darker shades) and toward 1 for lighter values (tints)."""
    dark, mid, light = tint_palette(color)
    t = np.clip(0.5 + (luma - median) / 255.0 * TINT_GAIN, 0, 1)[..., None]
    lower = dark + (mid - dark) * (t * 2)
    upper = mid + (light - mid) * ((t - 0.5) * 2)
    return np.where(t < 0.5, lower, upper)


def tint_image(img: Image.Image, color: str) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba).astype(np.float32)
    luma = arr[..., 0] * 0.299 + arr[..., 1] * 0.587 + arr[..., 2] * 0.114
    visible = arr[..., 3] > 128
    median = float(np.median(luma[visible])) if visible.any() else 128.0
    rgb = tint_values(luma, median, color)
    out = np.dstack([np.clip(rgb, 0, 255), arr[..., 3]]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def tint_fn(svg_colors: list[str], color: str) -> Callable[[str], str]:
    """SVG version of tint: the median brightness of the colors used becomes
    exactly `color`."""
    lumas = [_luma(*parse_color(c)[:3]) for c in svg_colors] or [128.0]
    median = float(np.median(lumas))

    def fn(c: str) -> str:
        r, g, b, _ = parse_color(c)
        rgb = tint_values(np.array([_luma(r, g, b)], dtype=np.float32), median, color)[0]
        return "#{:02x}{:02x}{:02x}".format(*(int(round(v)) for v in rgb))

    return fn


def color_fn(mode: RecolorMode, color: str = "#000000", svg_colors: list[str] | None = None) -> Callable[[str], str | None]:
    """A hex -> hex mapping for SVG recoloring."""
    if mode == "grayscale":
        return luminance_gray
    if mode == "tint":
        return tint_fn(svg_colors or [], color)
    if mode == "mono":
        target = color.lower()
        return lambda _c: target
    if mode == "invert":
        return invert_hex
    return lambda _c: None


def recolor_image(img: Image.Image, mode: RecolorMode, color: str = "#000000") -> Image.Image:
    rgba = img.convert("RGBA")
    if mode == "none":
        return rgba
    alpha = rgba.getchannel("A")
    if mode == "grayscale":
        gray = rgba.convert("L")
        return Image.merge("RGBA", (gray, gray, gray, alpha))
    if mode == "tint":
        return tint_image(rgba, color)
    if mode == "mono":
        r, g, b, _ = parse_color(color)
        out = Image.new("RGBA", rgba.size, (r, g, b, 255))
        out.putalpha(alpha)
        return out
    if mode == "invert":
        out = ImageOps.invert(rgba.convert("RGB")).convert("RGBA")
        out.putalpha(alpha)
        return out
    raise ValueError(f"Unknown recolor mode {mode}")


def apply_opacity(img: Image.Image, opacity: float) -> Image.Image:
    if opacity >= 1:
        return img
    rgba = img.convert("RGBA")
    rgba.putalpha(rgba.getchannel("A").point(lambda a: round(a * opacity)))
    return rgba


def recolor_svg(svg_text: str, mode: RecolorMode, color: str = "#000000", opacity: float = 1.0) -> str:
    out = svg_text
    if mode != "none":
        colors = svgmod.find_colors(svg_text) if mode == "tint" else None
        out = svgmod.recolor(svg_text, color_fn(mode, color, colors))
    if opacity < 1:
        out = svgmod.set_root_attr(out, "opacity", f"{opacity:.3g}")
    return out


def transparent_share(img: Image.Image) -> float:
    """Fraction (0-1) of pixels that are (almost) fully transparent."""
    a = np.asarray(img.convert("RGBA").getchannel("A"))
    return float((a < 10).mean()) if a.size else 0.0
