"""Watermark: stamp text or a logo onto images (for client proofs)."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import PurePosixPath

from PIL import Image, ImageDraw

from ...core.colors import parse_color
from ...core.fonts import load_font
from ...core.imaging import FORMATS, encode, load_image
from .schemas import WatermarkSettings

LANCZOS = Image.Resampling.LANCZOS


def make_text_mark(s: WatermarkSettings, target_width: int) -> Image.Image:
    """Render the text as an RGBA image roughly target_width pixels wide."""
    probe = 200
    font = load_font(s.font, probe, bold=True)
    draw = ImageDraw.Draw(Image.new("L", (1, 1)))
    stroke = max(1, probe // 40) if s.outline else 0
    l, t, r, b = draw.textbbox((0, 0), s.text, font=font, stroke_width=stroke)
    w, h = r - l, b - t
    size = max(6, round(probe * target_width / max(1, w)))
    font = load_font(s.font, size, bold=True)
    stroke = max(1, size // 40) if s.outline else 0
    l, t, r, b = draw.textbbox((0, 0), s.text, font=font, stroke_width=stroke)
    mark = Image.new("RGBA", (r - l + 2, b - t + 2), (0, 0, 0, 0))
    color = parse_color(s.color)
    ImageDraw.Draw(mark).text(
        (-l + 1, -t + 1), s.text, font=font, fill=color,
        stroke_width=stroke, stroke_fill=(0, 0, 0, 140) if stroke else None,
    )
    return mark


def make_logo_mark(logo: Image.Image, target_width: int) -> Image.Image:
    logo = logo.convert("RGBA")
    ratio = target_width / logo.width
    return logo.resize((max(1, target_width), max(1, round(logo.height * ratio))), LANCZOS)


def set_opacity(mark: Image.Image, opacity: float) -> Image.Image:
    alpha = mark.getchannel("A").point(lambda a: round(a * opacity))
    mark = mark.copy()
    mark.putalpha(alpha)
    return mark


def anchor_position(pos: str, img_size: tuple[int, int], mark_size: tuple[int, int], margin: int) -> tuple[int, int]:
    W, H = img_size
    w, h = mark_size
    col = 0 if pos.endswith("left") or pos == "left" else 2 if pos.endswith("right") or pos == "right" else 1
    row = 0 if pos.startswith("top") else 2 if pos.startswith("bottom") else 1
    x = [margin, (W - w) // 2, W - w - margin][col]
    y = [margin, (H - h) // 2, H - h - margin][row]
    return x, y


def apply_watermark(img: Image.Image, s: WatermarkSettings, logo: Image.Image | None = None) -> Image.Image:
    base = img.convert("RGBA")
    W, H = base.size
    target_w = max(4, round(W * s.scale))
    if s.kind == "logo":
        if logo is None:
            raise ValueError("Logo watermark selected but no logo was uploaded")
        mark = make_logo_mark(logo, target_w)
    else:
        mark = make_text_mark(s, target_w)
    mark = set_opacity(mark, s.opacity)
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))

    if s.position == "tiled":
        tile = mark.rotate(s.rotation, expand=True, resample=Image.Resampling.BICUBIC)
        step_x = max(8, round(tile.width * (1 + s.tile_gap)))
        step_y = max(8, round(tile.height * (1 + s.tile_gap)))
        for row, y in enumerate(range(-tile.height // 2, H + tile.height, step_y)):
            offset = (step_x // 2) if row % 2 else 0  # brick pattern
            for x in range(-tile.width // 2 - offset, W + tile.width, step_x):
                _paste(overlay, tile, x, y)
    else:
        margin = round(min(W, H) * s.margin)
        if mark.width > W or mark.height > H:
            mark.thumbnail((W, H), LANCZOS)
        x, y = anchor_position(s.position, base.size, mark.size, margin)
        _paste(overlay, mark, x, y)

    out = Image.alpha_composite(base, overlay)
    return out if img.mode == "RGBA" else out.convert("RGB")


def _paste(overlay: Image.Image, mark: Image.Image, x: int, y: int) -> None:
    """alpha_composite that tolerates marks hanging off the edge."""
    W, H = overlay.size
    sx0, sy0 = max(0, -x), max(0, -y)
    dx0, dy0 = max(0, x), max(0, y)
    w = min(mark.width - sx0, W - dx0)
    h = min(mark.height - sy0, H - dy0)
    if w <= 0 or h <= 0:
        return
    overlay.alpha_composite(mark, (dx0, dy0), (sx0, sy0, sx0 + w, sy0 + h))


@dataclass
class WatermarkResult:
    data: bytes
    output_path: str
    format: str
    width: int
    height: int


def process_file(data: bytes, rel_path: str, s: WatermarkSettings, logo: Image.Image | None) -> WatermarkResult:
    loaded = load_image(data)
    out = apply_watermark(loaded.image, s, logo)
    fmt = loaded.original_format_key() if s.format == "original" else s.format
    encoded = encode(out, fmt, s.quality, icc_profile=loaded.icc_profile)
    rel = str(PurePosixPath(rel_path).with_suffix("." + FORMATS[fmt]["ext"]))
    return WatermarkResult(encoded, rel, fmt, out.width, out.height)
