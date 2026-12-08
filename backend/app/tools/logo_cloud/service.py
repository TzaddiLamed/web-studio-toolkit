"""Logo Cloud: make a set of logos look balanced next to each other.

Why not just give every logo the same height? A wide wordmark at 48px tall is
huge next to a square icon at 48px. Instead we give every logo the same
*visual area* (width x height), optionally nudged by ink density (how much of
its box is actually filled), then clamp to max width/height.
"""
from __future__ import annotations

import base64
import html
import json
import math
import re
import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import PurePosixPath

from PIL import Image

from ...core import background as bgmod
from ...core import storage
from ...core import svg as svgmod
from ...core.imaging import FORMATS, encode, load_image
from ...core.recolor import recolor_svg
from ..logo_prep.service import prepare_raster
from .schemas import LogoCloudSettings


@dataclass
class Measured:
    """A prepared logo before sizing."""

    width: float  # intrinsic content size (any unit - only the ratio matters)
    height: float
    density: float
    image: Image.Image | None = None  # trimmed raster (raster logos)
    svg_text: str | None = None  # trimmed, recolored SVG (vector logos)
    warnings: list[str] = field(default_factory=list)


def normalize_sizes(
    items: list[tuple[float, float, float]],
    base: float,
    max_w: float,
    max_h: float,
    compensate: bool = True,
    strength: float = 0.5,
) -> list[tuple[int, int]]:
    """items: (width, height, density). Returns display (width, height) per logo.

    Every logo gets area base**2 (what a square logo of height `base` has).
    With compensation, a logo half as dense as average gets 2**strength more area.
    """
    densities = [d for _, _, d in items if d > 0]
    mean_d = sum(densities) / len(densities) if densities else 1.0
    out: list[tuple[int, int]] = []
    for w, h, d in items:
        if w <= 0 or h <= 0:
            out.append((1, 1))
            continue
        area = base * base
        if compensate and d > 0:
            area *= (mean_d / d) ** strength
        s = math.sqrt(area / (w * h))
        s = min(s, max_w / w, max_h / h)
        out.append((max(1, round(w * s)), max(1, round(h * s))))
    return out


def measure_logo(data: bytes, rel_path: str, s: LogoCloudSettings) -> Measured:
    warnings: list[str] = []
    if svgmod.is_svg(data, rel_path) and s.format in ("auto", "svg"):
        text = recolor_svg(svgmod.decode(data), s.recolor, s.color, s.opacity)
        render = svgmod.render(text, 512)
        box = bgmod.content_bbox(render)
        if box:
            text = svgmod.crop_view_box(text, box, render.size)
            render = render.crop(box)
        return Measured(render.width, render.height, bgmod.ink_density(render), None, text, warnings)
    img = load_image(data, svg_size=1024).image
    prepared = bgmod.trim(prepare_raster(img, s, warnings))
    return Measured(prepared.width, prepared.height, bgmod.ink_density(prepared), prepared, None, warnings)


def render_output(m: Measured, display: tuple[int, int], rel_path: str, s: LogoCloudSettings) -> tuple[bytes, str, str]:
    """Returns (data, output relative path, format)."""
    p = PurePosixPath(rel_path)
    dw, dh = display
    if m.svg_text is not None:
        text = svgmod.set_root_attr(m.svg_text, "width", str(dw))
        text = svgmod.set_root_attr(text, "height", str(dh))
        return text.encode("utf-8"), str(p.with_suffix(".svg")), "svg"
    fmt = "png" if s.format in ("auto", "svg") else s.format
    assert m.image is not None
    px = (max(1, dw * s.retina), max(1, dh * s.retina))
    img = m.image.resize(px, Image.Resampling.LANCZOS)
    return encode(img, fmt), str(p.with_suffix("." + FORMATS[fmt]["ext"])), fmt


# ----------------------------------------------------------------- caching
# Preparing a logo (background removal, recolor, trim) is the slow part.
# Results are cached per (file, look settings), so changing only the sizing
# settings - or re-exporting - is instant. Errors are cached too.
_CACHE: OrderedDict[tuple[str, int, str], Measured | str] = OrderedDict()
_CACHE_LOCK = threading.Lock()
_CACHE_MAX = 400
LOOK_FIELDS = {"background", "key_color", "tolerance", "softness", "edges_only", "recolor", "color", "opacity", "format"}


def look_key(s: LogoCloudSettings) -> str:
    return json.dumps(s.model_dump(include=LOOK_FIELDS), sort_keys=True)


def measure_cached(upload_id: str, index: int, path: str, read: Callable[[], bytes], s: LogoCloudSettings) -> Measured:
    """measure_logo with caching. Raises ValueError with the (cached) error message."""
    key = (upload_id, index, look_key(s))
    with _CACHE_LOCK:
        hit = _CACHE.get(key)
        if hit is not None:
            _CACHE.move_to_end(key)
    if hit is None:
        try:
            hit = measure_logo(read(), path, s)
        except Exception as exc:  # noqa: BLE001 - shown per logo in the UI
            hit = str(exc) or exc.__class__.__name__
        with _CACHE_LOCK:
            _CACHE[key] = hit
            while len(_CACHE) > _CACHE_MAX:
                _CACHE.popitem(last=False)
    if isinstance(hit, str):
        raise ValueError(hit)
    return hit


def output_name(m: Measured, rel_path: str, s: LogoCloudSettings) -> tuple[str, str]:
    """(file name, format) the exported logo will get."""
    p = PurePosixPath(PurePosixPath(rel_path).name)
    if m.svg_text is not None:
        return str(p.with_suffix(".svg")), "svg"
    fmt = "png" if s.format in ("auto", "svg") else s.format
    return str(p.with_suffix("." + FORMATS[fmt]["ext"])), fmt


@dataclass
class PlannedLogo:
    index: int
    input_path: str
    measured: Measured
    display_width: int
    display_height: int
    output_path: str
    format: str
    alt: str


def plan_cloud(measured: list[tuple[int, str, Measured]], s: LogoCloudSettings) -> list[PlannedLogo]:
    """Balance sizes across the set and decide output names (shared by preview and export)."""
    sizes = normalize_sizes([(m.width, m.height, m.density) for _, _, m in measured], s.base_size, s.max_width, s.max_height, s.density_compensation)
    taken: set[str] = set()
    plan = []
    for (index, path, m), (dw, dh) in zip(measured, sizes):
        name, fmt = output_name(m, path, s)
        plan.append(PlannedLogo(index, path, m, dw, dh, storage.unique_relpath(name, taken), fmt, alt_from_path(path)))
    return plan


def preview_data_uri(p: PlannedLogo, s: LogoCloudSettings) -> str:
    """Small inline version of a planned logo for the live preview (2x for sharpness)."""
    m = p.measured
    if m.svg_text is not None:
        text = svgmod.set_root_attr(m.svg_text, "width", str(p.display_width))
        text = svgmod.set_root_attr(text, "height", str(p.display_height))
        return "data:image/svg+xml;base64," + base64.b64encode(text.encode()).decode()
    assert m.image is not None
    img = m.image.resize((max(1, p.display_width * 2), max(1, p.display_height * 2)), Image.Resampling.LANCZOS)
    return "data:image/png;base64," + base64.b64encode(encode(img, "png")).decode()


def alt_from_path(rel_path: str) -> str:
    stem = PurePosixPath(rel_path).stem
    stem = re.sub(r"[-_]+", " ", stem)
    stem = re.sub(r"\b(logo|logotype|wordmark|color|colour|black|white|dark|light|final|\d+x?)\b", "", stem, flags=re.I)
    return re.sub(r"\s+", " ", stem).strip().title() or "Logo"


def build_snippets(entries: list[dict], s: LogoCloudSettings) -> dict[str, str]:
    """entries: [{output_path, display_width, display_height, alt}] -> {'html': ..., 'tailwind': ...}"""

    def img(e: dict, cls: str = "") -> str:
        src = html.escape(s.url_prefix + e["output_path"], quote=True)
        alt = html.escape(e["alt"], quote=True)
        c = f' class="{cls}"' if cls else ""
        return f'<img src="{src}" alt="{alt}" width="{e["display_width"]}" height="{e["display_height"]}"{c} loading="lazy" decoding="async">'

    plain = [
        f'<ul class="logo-cloud" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:{s.gap}px;list-style:none;margin:0;padding:0">'
    ]
    plain += [f"  <li>{img(e)}</li>" for e in entries]
    plain.append("</ul>")
    gap_cls = f"gap-[{s.gap}px]"
    tw = [f'<ul class="flex flex-wrap items-center justify-center {gap_cls}">']
    tw += [f"  <li>{img(e)}</li>" for e in entries]
    tw.append("</ul>")
    return {"html": "\n".join(plain), "tailwind": "\n".join(tw)}
