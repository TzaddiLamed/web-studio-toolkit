"""Responsive Set: one image -> several widths x formats + <picture> snippet.

Pure functions; see router.py for the HTTP side.
"""
from __future__ import annotations

import base64
import html
import re
from dataclasses import dataclass

from PIL import Image

from ...core.imaging import FORMATS, encode, load_image
from .schemas import ResponsiveSettings

MIME = {k: v["mime"] for k, v in FORMATS.items()}


@dataclass
class Variant:
    file_name: str
    format: str
    width: int
    height: int
    data: bytes


def slugify(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", name).strip("-").lower()
    return s or "image"


def effective_widths(requested: list[int], src_w: int) -> list[int]:
    """Never upscale: drop widths larger than the source. If any were dropped,
    include the source width itself so the largest size is still available."""
    widths = sorted({w for w in requested if w <= src_w})
    if len(widths) < len(set(requested)) and src_w not in widths:
        widths.append(src_w)
    return widths


def generate_variants(data: bytes, original_name: str, s: ResponsiveSettings) -> tuple[list[Variant], Image.Image]:
    loaded = load_image(data)
    img = loaded.image
    base = slugify(s.base_name or original_name.rsplit(".", 1)[0])
    variants: list[Variant] = []
    for w in effective_widths(s.widths, img.width):
        h = max(1, round(img.height * w / img.width))
        resized = img if w == img.width else img.resize((w, h), Image.Resampling.LANCZOS)
        for fmt in s.formats:
            out = encode(
                resized,
                fmt,
                s.quality.get(fmt, 80),
                exif=None if s.strip_metadata else loaded.exif,
                icc_profile=loaded.icc_profile,
            )
            variants.append(Variant(f"{base}-{w}w.{FORMATS[fmt]['ext']}", fmt, w, h, out))
    return variants, img


def lqip_data_uri(img: Image.Image, width: int = 24) -> str:
    """Tiny blurred-up placeholder as a base64 WebP data URI (~300-600 bytes)."""
    h = max(1, round(img.height * width / img.width))
    tiny = img.resize((width, h), Image.Resampling.BILINEAR)
    data = encode(tiny, "webp", 40)
    return "data:image/webp;base64," + base64.b64encode(data).decode()


def blurhash_string(img: Image.Image) -> str | None:
    try:
        import blurhash
    except ImportError:
        return None
    small = img.convert("RGB")
    small.thumbnail((64, 64))
    cx = 4 if small.width >= small.height else 3
    cy = 3 if small.width >= small.height else 4
    # The library wants rows of [r, g, b] lists.
    raw = small.tobytes()
    w = small.width
    rows = [
        [list(raw[(y * w + x) * 3 : (y * w + x) * 3 + 3]) for x in range(w)] for y in range(small.height)
    ]
    return blurhash.encode(rows, components_x=cx, components_y=cy)


def build_picture_snippet(variants: list[Variant], s: ResponsiveSettings, lqip: str | None = None) -> str:
    """HTML <picture> element. Formats are emitted in the order given; the last
    format is used for the <img> fallback."""
    if not variants:
        return ""
    prefix = s.url_prefix or ""
    by_fmt: dict[str, list[Variant]] = {}
    for v in variants:
        by_fmt.setdefault(v.format, []).append(v)
    fmts = [f for f in s.formats if f in by_fmt]
    fallback = fmts[-1]

    def srcset(vs: list[Variant]) -> str:
        return ", ".join(f"{prefix}{v.file_name} {v.width}w" for v in sorted(vs, key=lambda v: v.width))

    sizes = html.escape(s.sizes, quote=True)
    lines = ["<picture>"]
    for f in fmts[:-1]:
        lines.append(f'  <source type="{MIME[f]}" srcset="{srcset(by_fmt[f])}" sizes="{sizes}">')
    fb = sorted(by_fmt[fallback], key=lambda v: v.width)
    largest = fb[-1]
    default = next((v for v in fb if v.width >= 1200), largest)
    attrs = [
        f'src="{prefix}{default.file_name}"',
        f'srcset="{srcset(fb)}"',
        f'sizes="{sizes}"',
        f'width="{largest.width}"',
        f'height="{largest.height}"',
        f'alt="{html.escape(s.alt, quote=True)}"',
    ]
    if s.lazy:
        attrs += ['loading="lazy"', 'decoding="async"']
    if lqip:
        attrs.append(f'style="background-size:cover;background-image:url({lqip})"')
    lines.append("  <img " + "\n       ".join(attrs) + ">")
    lines.append("</picture>")
    return "\n".join(lines)
