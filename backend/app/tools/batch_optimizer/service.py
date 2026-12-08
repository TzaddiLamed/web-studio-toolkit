"""Batch Optimizer logic - pure functions, no web/HTTP code (easy to test).

process_image() takes the bytes of one image plus settings and returns the new
bytes and some stats. The router runs it over every uploaded file.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import PurePosixPath

from PIL import Image

from ...core.colors import parse_color
from ...core.imaging import FORMATS, encode, encode_to_target, load_image
from .schemas import BatchSettings, ResizeOptions

LANCZOS = Image.Resampling.LANCZOS


@dataclass(frozen=True)
class ResizePlan:
    """How to get from the source size to the output.

    1. scale the image to (scaled_w, scaled_h)
    2. if crop: crop (crop_x, crop_y, +canvas_w, +canvas_h) out of the scaled image
       else: paste it at (offset_x, offset_y) on a canvas_w x canvas_h canvas
    """

    scaled_w: int
    scaled_h: int
    canvas_w: int
    canvas_h: int
    offset_x: int = 0
    offset_y: int = 0
    crop: bool = False


def plan_resize(src_w: int, src_h: int, opts: ResizeOptions) -> ResizePlan:
    mode = opts.mode
    W, H = opts.width, opts.height
    up = opts.allow_upscale

    def same(w: int, h: int) -> ResizePlan:
        return ResizePlan(w, h, w, h)

    if mode == "none":
        return same(src_w, src_h)

    if mode == "percent":
        s = opts.percent / 100
        if not up:
            s = min(s, 1.0)
        return same(max(1, round(src_w * s)), max(1, round(src_h * s)))

    if mode == "exact":
        assert W and H
        if not up and (W > src_w or H > src_h):
            # Don't enlarge: shrink the target box proportionally to fit the source.
            s = min(src_w / W, src_h / H, 1.0)
            W, H = max(1, round(W * s)), max(1, round(H * s))
        return same(W, H)

    if mode == "fit":
        scales = [x for x in ((W / src_w) if W else None, (H / src_h) if H else None) if x]
        s = min(scales)
        if not up:
            s = min(s, 1.0)
        return same(max(1, round(src_w * s)), max(1, round(src_h * s)))

    assert W and H
    if mode == "cover":
        s = max(W / src_w, H / src_h)
        if not up and s > 1:
            # Can't fill the box without enlarging: crop the source to the target
            # aspect ratio at the largest size that fits instead.
            s_box = min(src_w / W, src_h / H)
            W, H = max(1, round(W * s_box)), max(1, round(H * s_box))
            s = max(W / src_w, H / src_h)
        sw, sh = max(W, round(src_w * s)), max(H, round(src_h * s))
        return ResizePlan(sw, sh, W, H, (sw - W) // 2, (sh - H) // 2, crop=True)

    if mode == "contain":
        s = min(W / src_w, H / src_h)
        if not up:
            s = min(s, 1.0)
        sw, sh = max(1, round(src_w * s)), max(1, round(src_h * s))
        return ResizePlan(sw, sh, W, H, (W - sw) // 2, (H - sh) // 2, crop=False)

    raise ValueError(f"Unknown resize mode {mode}")


def apply_resize(img: Image.Image, opts: ResizeOptions) -> Image.Image:
    plan = plan_resize(img.width, img.height, opts)
    if (plan.scaled_w, plan.scaled_h) != img.size:
        img = img.resize((plan.scaled_w, plan.scaled_h), LANCZOS)
    if plan.crop:
        x, y = plan.offset_x, plan.offset_y
        img = img.crop((x, y, x + plan.canvas_w, y + plan.canvas_h))
    elif (plan.canvas_w, plan.canvas_h) != img.size:
        color = parse_color(opts.background)
        mode = "RGBA" if (color[3] < 255 or img.mode == "RGBA") else "RGB"
        canvas = Image.new(mode, (plan.canvas_w, plan.canvas_h), color if mode == "RGBA" else color[:3])
        canvas.paste(img, (plan.offset_x, plan.offset_y), img if img.mode == "RGBA" else None)
        img = canvas
    return img


_TOKEN = re.compile(r"\{(name|index|width|height|format)\}")
_BAD_NAME = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def render_name(pattern: str, *, name: str, index: int, width: int, height: int, fmt: str) -> str:
    values = {"name": name, "index": str(index), "width": str(width), "height": str(height), "format": fmt}
    out = _TOKEN.sub(lambda m: values[m.group(1)], pattern or "{name}")
    out = _BAD_NAME.sub("_", out).strip(" .")
    return out or name


@dataclass
class ProcessResult:
    data: bytes
    output_path: str
    width: int
    height: int
    format: str
    quality: int | None
    target_met: bool = True
    warnings: list[str] = field(default_factory=list)


def process_image(data: bytes, rel_path: str, settings: BatchSettings, index: int = 1) -> ProcessResult:
    loaded = load_image(data)
    img = apply_resize(loaded.image, settings.resize)
    fmt = loaded.original_format_key() if settings.format == "original" else settings.format
    warnings: list[str] = []
    if img.mode == "RGBA" and not FORMATS[fmt]["alpha"]:
        warnings.append(f"Transparency was filled with {settings.flatten_color} (JPEG has no transparency).")

    kwargs = {
        "exif": None if settings.strip_metadata else loaded.exif,
        "icc_profile": loaded.icc_profile if settings.keep_color_profile else None,
        "background": settings.flatten_color,
    }
    quality: int | None = settings.quality if FORMATS[fmt]["lossy"] else None
    target_met = True
    if settings.target_kb:
        res = encode_to_target(img, fmt, settings.target_kb * 1024, max_quality=settings.quality, **kwargs)
        out, quality, target_met = res.data, res.quality, res.target_met
        if not target_met:
            warnings.append(f"Couldn't reach {settings.target_kb} KB; saved the smallest version possible.")
    else:
        out = encode(img, fmt, settings.quality, png_colors=settings.png_colors if fmt == "png" else None, **kwargs)

    p = PurePosixPath(rel_path)
    new_name = render_name(
        settings.rename_pattern, name=p.stem, index=index, width=img.width, height=img.height, fmt=fmt
    )
    out_rel = str(p.with_name(f"{new_name}.{FORMATS[fmt]['ext']}"))
    return ProcessResult(out, out_rel, img.width, img.height, fmt, quality, target_met, warnings)
