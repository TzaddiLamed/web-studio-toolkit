"""Favicons & app icons from one logo.

Produces the small, modern set most sites need (see
https://evilmartians.com/chronicles/how-to-favicon-in-2021-six-files-that-fit-most-needs):
favicon.ico, icon.svg (if the source is SVG), apple-touch-icon.png,
192/512 Android icons, a maskable icon, site.webmanifest and the <head> tags.
"""
from __future__ import annotations

import io
import json
from dataclasses import dataclass

from PIL import Image

from ...core import background as bgmod
from ...core import svg as svgmod
from ...core.colors import parse_color
from ...core.imaging import encode, load_image
from .schemas import FaviconSettings

LANCZOS = Image.Resampling.LANCZOS
ICO_SIZES = [16, 32, 48]


def square_icon(logo: Image.Image, size: int, padding: float, background: str) -> Image.Image:
    """Fit the logo inside a size x size square with `padding` (fraction) on each side."""
    color = parse_color(background)
    canvas = Image.new("RGBA", (size, size), color)
    inner = max(1, round(size * (1 - 2 * padding)))
    art = logo.copy()
    art.thumbnail((inner, inner), LANCZOS)
    if max(art.size) < inner:  # small sources: scale up to fill
        scale = inner / max(art.size)
        art = logo.resize((max(1, round(logo.width * scale)), max(1, round(logo.height * scale))), LANCZOS)
    canvas.alpha_composite(art.convert("RGBA"), ((size - art.width) // 2, (size - art.height) // 2))
    return canvas


def make_ico(logo: Image.Image, s: FaviconSettings) -> bytes:
    frames = [square_icon(logo, n, s.padding, s.background) for n in ICO_SIZES]
    buf = io.BytesIO()
    frames[-1].save(buf, "ICO", sizes=[(n, n) for n in ICO_SIZES], append_images=frames[:-1])
    return buf.getvalue()


def build_manifest(s: FaviconSettings) -> dict:
    p = s.path_prefix
    return {
        "name": s.app_name,
        "short_name": s.short_name,
        "icons": [
            {"src": f"{p}android-chrome-192x192.png", "sizes": "192x192", "type": "image/png"},
            {"src": f"{p}android-chrome-512x512.png", "sizes": "512x512", "type": "image/png"},
            {"src": f"{p}maskable-icon-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
        "theme_color": s.theme_color if s.theme_color != "transparent" else "#ffffff",
        "background_color": s.background_color if s.background_color != "transparent" else "#ffffff",
        "display": "standalone",
    }


def build_head(s: FaviconSettings, has_svg: bool) -> str:
    p = s.path_prefix
    lines = [f'<link rel="icon" href="{p}favicon.ico" sizes="32x32">']
    if has_svg:
        lines.append(f'<link rel="icon" href="{p}icon.svg" type="image/svg+xml">')
    lines += [
        f'<link rel="apple-touch-icon" href="{p}apple-touch-icon.png">',
        f'<link rel="manifest" href="{p}site.webmanifest">',
    ]
    if s.theme_color != "transparent":
        lines.append(f'<meta name="theme-color" content="{s.theme_color}">')
    return "\n".join(lines)


@dataclass
class FaviconSet:
    files: dict[str, bytes]  # file name -> bytes
    head: str
    manifest: dict
    warnings: list[str]


def generate(data: bytes, filename: str, s: FaviconSettings) -> FaviconSet:
    warnings: list[str] = []
    is_svg = svgmod.is_svg(data, filename)
    logo = load_image(data, svg_size=1024 if is_svg else None).image.convert("RGBA")
    logo = bgmod.trim(logo) if logo.getchannel("A").getextrema()[0] < 255 else logo
    if not is_svg and max(logo.size) < 512:
        warnings.append(f"The source is only {logo.width}×{logo.height}px; the 512px icons will look soft. An SVG or a 512px+ PNG is best.")

    files: dict[str, bytes] = {
        "favicon.ico": make_ico(logo, s),
        "apple-touch-icon.png": encode(square_icon(logo, 180, max(s.padding, 0.08), s.apple_background), "png"),
        "android-chrome-192x192.png": encode(square_icon(logo, 192, s.padding, s.background), "png"),
        "android-chrome-512x512.png": encode(square_icon(logo, 512, s.padding, s.background), "png"),
        # Maskable icons get cropped to circles/squircles: keep the art in the inner 80% "safe zone".
        "maskable-icon-512x512.png": encode(square_icon(logo, 512, max(s.padding, 0.1) + 0.1, s.maskable_background), "png"),
    }
    if is_svg:
        files["icon.svg"] = data
    manifest = build_manifest(s)
    files["site.webmanifest"] = json.dumps(manifest, indent=2).encode()
    head = build_head(s, is_svg)
    files["head.html"] = head.encode()
    return FaviconSet(files, head, manifest, warnings)
