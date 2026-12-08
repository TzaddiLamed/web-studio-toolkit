"""Logo Prep: remove backgrounds, recolor, trim. SVGs stay vector when possible."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import PurePosixPath

from PIL import Image

from ...core import background as bgmod
from ...core import svg as svgmod
from ...core.colors import parse_color
from ...core.imaging import FORMATS, encode, load_image
from ...core.recolor import apply_opacity, recolor_image, recolor_svg, transparent_share
from .schemas import LogoLook, LogoPrepSettings


def remove_background(img: Image.Image, look: LogoLook, warnings: list[str] | None = None) -> Image.Image:
    warnings = warnings if warnings is not None else []
    if look.background == "keep":
        return img.convert("RGBA")
    if look.background == "ai":
        return bgmod.ai_remove(img)
    if look.background == "auto":
        key = bgmod.detect_background(img)
        if key is None:
            if img.convert("RGBA").getchannel("A").getextrema()[0] == 255:
                warnings.append("Couldn't find a single background color around the edges, so the background was kept. Try 'Pick color' or 'AI'.")
            return img.convert("RGBA")
    else:
        key = parse_color(look.key_color)[:3]
    return bgmod.color_key(img, key, look.tolerance, look.softness, look.edges_only)


def prepare_raster(img: Image.Image, look: LogoLook, warnings: list[str]) -> Image.Image:
    """Background removal -> recolor -> opacity (no trimming)."""
    out = remove_background(img, look, warnings)
    if look.recolor in ("mono", "tint") and out.getchannel("A").getextrema()[0] == 255:
        what = "a solid color fills the whole rectangle" if look.recolor == "mono" else "the background gets tinted too"
        warnings.append(f"The image still has its background, so {what}. Remove the background as well.")
    out = recolor_image(out, look.recolor, look.color)
    return apply_opacity(out, look.opacity)


@dataclass
class LogoResult:
    data: bytes
    output_path: str
    format: str
    width: int
    height: int
    warnings: list[str] = field(default_factory=list)
    # Share of the image (before trimming) that is transparent: confirms the
    # background really was removed / is transparent in the export.
    transparent: float = 0.0


def process_logo(data: bytes, rel_path: str, s: LogoPrepSettings) -> LogoResult:
    warnings: list[str] = []
    p = PurePosixPath(rel_path)
    is_svg = svgmod.is_svg(data, rel_path)

    # Vector path: SVG in, SVG out.
    if is_svg and s.format in ("auto", "svg"):
        if s.background in ("color", "ai"):
            warnings.append("Background removal doesn't apply to SVGs (they're usually transparent already). Choose PNG output to use it.")
        text = recolor_svg(svgmod.decode(data), s.recolor, s.color, s.opacity)
        render = svgmod.render(text, 512)
        transparent = transparent_share(render)
        if s.trim:
            box = bgmod.content_bbox(render)
            if box:
                text = svgmod.crop_view_box(text, box, render.size)
        vb = svgmod.view_box(text) or (0, 0, render.width, render.height)
        return LogoResult(text.encode("utf-8"), str(p.with_suffix(".svg")), "svg", round(vb[2]), round(vb[3]), warnings, transparent)

    if s.format == "svg":
        warnings.append("A pixel image can't be turned into an SVG, so it was saved as PNG.")
    fmt = "png" if s.format in ("auto", "svg") else s.format
    img = load_image(data, svg_size=s.svg_raster_size if is_svg else None).image
    out = prepare_raster(img, s, warnings)
    transparent = transparent_share(out)
    if s.trim or s.padding:
        out = bgmod.trim(out, s.padding) if s.trim else _pad(out, s.padding)
    return LogoResult(encode(out, fmt), str(p.with_suffix("." + FORMATS[fmt]["ext"])), fmt, out.width, out.height, warnings, transparent)


def _pad(img: Image.Image, padding: int) -> Image.Image:
    canvas = Image.new("RGBA", (img.width + 2 * padding, img.height + 2 * padding), (0, 0, 0, 0))
    canvas.paste(img, (padding, padding))
    return canvas


def preview_png(data: bytes, rel_path: str, s: LogoPrepSettings, max_size: int = 800) -> tuple[bytes, list[str], float]:
    """Downscaled PNG of the result (SVG results are rendered) for the live preview.
    Also returns the share of transparent pixels, so the UI can confirm the
    exported file really has a transparent background."""
    small_settings = s.model_copy(update={"svg_raster_size": min(s.svg_raster_size, max_size)})
    res = process_logo(data, rel_path, small_settings)
    if res.format == "svg":
        img = svgmod.render(res.data, max_size)
    else:
        img = load_image(res.data).image.convert("RGBA")
        img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    return encode(img, "png"), res.warnings, res.transparent
