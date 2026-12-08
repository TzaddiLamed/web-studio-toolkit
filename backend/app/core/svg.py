"""SVG helpers: detection, rendering to pixels, and color find/replace.

Rendering uses resvg (Rust, via the `resvg-py` wheel), so it works on Windows
without installing Cairo or other system libraries.

Color editing works on the SVG *text*: it finds color values in color
attributes (fill="…", stroke="…", stop-color="…") and CSS declarations
(style="fill:…" and <style> blocks). Values are normalised to #rrggbb.
"""
from __future__ import annotations

import io
import re
from collections import Counter
from collections.abc import Callable

from PIL import Image

try:
    import resvg_py

    SVG_RENDER_SUPPORTED = True
except Exception:  # noqa: BLE001
    SVG_RENDER_SUPPORTED = False


class SvgError(ValueError):
    """Shown to the user when an SVG can't be read/rendered."""


def is_svg(data: bytes, filename: str | None = None) -> bool:
    if filename and filename.lower().endswith((".svg", ".svgz")):
        return True
    head = data[:2048].lstrip().lower()
    return head.startswith(b"<svg") or (head.startswith(b"<?xml") and b"<svg" in head) or b"<svg" in head[:600]


def decode(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def render(svg: str | bytes, max_size: int | None = None, background: str | None = None) -> Image.Image:
    """Render to an RGBA image. With max_size, the longer side is scaled to it
    (up or down); otherwise the SVG's own size is used."""
    if not SVG_RENDER_SUPPORTED:
        raise SvgError("SVG rendering isn't available (resvg-py is not installed).")
    text = svg if isinstance(svg, str) else decode(svg)
    try:
        kwargs = {"svg_string": text}
        if background:
            kwargs["background"] = background
        png = resvg_py.svg_to_bytes(**kwargs)
        img = Image.open(io.BytesIO(bytes(png)))
        if max_size and max(img.size) != max_size:
            if img.width >= img.height:
                png = resvg_py.svg_to_bytes(**kwargs, width=max_size)
            else:
                png = resvg_py.svg_to_bytes(**kwargs, height=max_size)
            img = Image.open(io.BytesIO(bytes(png)))
        img.load()
    except SvgError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise SvgError("This SVG couldn't be rendered (it may be invalid).") from exc
    return img.convert("RGBA")


# ------------------------------------------------------------------ colors

_NAMED = {
    "black": "#000000", "white": "#ffffff", "red": "#ff0000", "green": "#008000", "blue": "#0000ff",
    "yellow": "#ffff00", "orange": "#ffa500", "purple": "#800080", "gray": "#808080", "grey": "#808080",
    "silver": "#c0c0c0", "navy": "#000080", "teal": "#008080", "maroon": "#800000", "olive": "#808000",
    "lime": "#00ff00", "aqua": "#00ffff", "cyan": "#00ffff", "fuchsia": "#ff00ff", "magenta": "#ff00ff",
    "pink": "#ffc0cb", "brown": "#a52a2a", "gold": "#ffd700", "indigo": "#4b0082", "violet": "#ee82ee",
    "darkgray": "#a9a9a9", "darkgrey": "#a9a9a9", "lightgray": "#d3d3d3", "lightgrey": "#d3d3d3",
    "dimgray": "#696969", "whitesmoke": "#f5f5f5", "crimson": "#dc143c", "tomato": "#ff6347",
}
_PROPS = r"(?:fill|stroke|stop-color|flood-color|lighting-color|color)"
_ATTR = re.compile(rf"(\s{_PROPS}\s*=\s*)([\"'])([^\"']*)(\2)", re.IGNORECASE)
_CSS = re.compile(rf"((?<![\w-]){_PROPS}\s*:\s*)([^;\"'}}<>]+)", re.IGNORECASE)
_HEX = re.compile(r"^#([0-9a-f]{3}|[0-9a-f]{6})$", re.IGNORECASE)
_RGB = re.compile(r"^rgba?\(\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*(?:,\s*[\d.]+%?\s*)?\)$", re.IGNORECASE)


def normalize_color(value: str) -> str | None:
    """'#F00' / 'red' / 'rgb(255,0,0)' -> '#ff0000'. None for none/url()/currentColor/unknown."""
    v = value.strip().lower().replace("!important", "").strip()
    if _HEX.match(v):
        h = v[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return "#" + h
    m = _RGB.match(v)
    if m:
        parts = []
        for num, pct in ((m.group(1), m.group(2)), (m.group(3), m.group(4)), (m.group(5), m.group(6))):
            n = float(num) * 2.55 if pct else float(num)
            parts.append(max(0, min(255, round(n))))
        return "#{:02x}{:02x}{:02x}".format(*parts)
    return _NAMED.get(v)


def find_colors(svg_text: str) -> list[str]:
    """Distinct colors used in the SVG, most frequent first."""
    counts: Counter[str] = Counter()
    for m in _ATTR.finditer(svg_text):
        c = normalize_color(m.group(3))
        if c:
            counts[c] += 1
    for m in _CSS.finditer(svg_text):
        c = normalize_color(m.group(2))
        if c:
            counts[c] += 1
    if _uses_default_black(svg_text):
        counts["#000000"] += 1
    return [c for c, _ in counts.most_common()]


def map_colors(svg_text: str, fn: Callable[[str], str | None]) -> str:
    """Replace every recognised color value with fn(#rrggbb). fn returns the
    new value (any CSS color, e.g. 'currentColor') or None to keep it."""

    def sub_attr(m: re.Match) -> str:
        c = normalize_color(m.group(3))
        new = fn(c) if c else None
        return f"{m.group(1)}{m.group(2)}{new}{m.group(4)}" if new else m.group(0)

    def sub_css(m: re.Match) -> str:
        c = normalize_color(m.group(2))
        new = fn(c) if c else None
        return f"{m.group(1)}{new}" if new else m.group(0)

    return _CSS.sub(sub_css, _ATTR.sub(sub_attr, svg_text))


_ROOT = re.compile(r"<svg\b[^>]*>", re.IGNORECASE | re.DOTALL)


def _root_tag(svg_text: str) -> re.Match | None:
    return _ROOT.search(svg_text)


def _uses_default_black(svg_text: str) -> bool:
    """Shapes with no fill anywhere render black. We approximate: the root has no
    fill and at least one shape element lacks a fill attribute/style."""
    root = _root_tag(svg_text)
    if root is None or re.search(r"\sfill\s*=", root.group(0)):
        return False
    for m in re.finditer(r"<(path|rect|circle|ellipse|polygon|polyline|text)\b([^>]*)>", svg_text, re.IGNORECASE):
        attrs = m.group(2)
        if not re.search(r"(\sfill\s*=|fill\s*:)", attrs):
            return True
    return False


def set_root_attr(svg_text: str, name: str, value: str, overwrite: bool = True) -> str:
    """Set (or add) an attribute on the root <svg> element."""
    root = _root_tag(svg_text)
    if root is None:
        raise SvgError("No <svg> element found.")
    tag = root.group(0)
    pattern = re.compile(rf"(\s{re.escape(name)}\s*=\s*)([\"'])[^\"']*\2", re.IGNORECASE)
    if pattern.search(tag):
        if not overwrite:
            return svg_text
        new_tag = pattern.sub(lambda m: f'{m.group(1)}"{value}"', tag, count=1)
    else:
        end = -2 if tag.endswith("/>") else -1
        new_tag = f'{tag[:end]} {name}="{value}"{tag[end:]}'
    return svg_text[: root.start()] + new_tag + svg_text[root.end():]


def remove_root_attr(svg_text: str, name: str) -> str:
    root = _root_tag(svg_text)
    if root is None:
        return svg_text
    tag = re.sub(rf"\s{re.escape(name)}\s*=\s*([\"'])[^\"']*\1", "", root.group(0), flags=re.IGNORECASE)
    return svg_text[: root.start()] + tag + svg_text[root.end():]


def get_root_attr(svg_text: str, name: str) -> str | None:
    root = _root_tag(svg_text)
    if root is None:
        return None
    m = re.search(rf"\s{re.escape(name)}\s*=\s*([\"'])([^\"']*)\1", root.group(0), re.IGNORECASE)
    return m.group(2) if m else None


def recolor(svg_text: str, fn: Callable[[str], str | None]) -> str:
    """map_colors + also recolor shapes that rely on the default black fill."""
    out = map_colors(svg_text, fn)
    if _uses_default_black(svg_text):
        new = fn("#000000")
        if new:
            out = set_root_attr(out, "fill", new, overwrite=False)
    return out


def _num(v: str | None) -> float | None:
    if not v:
        return None
    m = re.match(r"^\s*([\d.]+)\s*(px)?\s*$", v)
    return float(m.group(1)) if m else None


def view_box(svg_text: str) -> tuple[float, float, float, float] | None:
    """(x, y, w, h) from viewBox, or from width/height when there's no viewBox."""
    vb = get_root_attr(svg_text, "viewBox")
    if vb:
        parts = re.split(r"[\s,]+", vb.strip())
        if len(parts) == 4:
            try:
                x, y, w, h = (float(p) for p in parts)
                if w > 0 and h > 0:
                    return x, y, w, h
            except ValueError:
                pass
    w, h = _num(get_root_attr(svg_text, "width")), _num(get_root_attr(svg_text, "height"))
    if w and h:
        return 0.0, 0.0, w, h
    return None


def ensure_view_box(svg_text: str) -> str:
    """Make sure there's a viewBox (so removing width/height keeps proportions)."""
    if get_root_attr(svg_text, "viewBox"):
        return svg_text
    vb = view_box(svg_text)
    if vb:
        return set_root_attr(svg_text, "viewBox", " ".join(_fmt(v) for v in vb))
    return svg_text


def _fmt(v: float) -> str:
    s = f"{v:.3f}".rstrip("0").rstrip(".")
    return s or "0"


def crop_view_box(svg_text: str, bbox_px: tuple[int, int, int, int], render_size: tuple[int, int]) -> str:
    """Tighten the viewBox to a pixel bbox measured on a render of render_size."""
    vb = view_box(svg_text)
    if not vb:
        return svg_text
    x, y, w, h = vb
    rw, rh = render_size
    sx, sy = w / rw, h / rh
    x0, y0, x1, y1 = bbox_px
    new = (x + x0 * sx, y + y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy)
    out = set_root_attr(svg_text, "viewBox", " ".join(_fmt(v) for v in new))
    out = remove_root_attr(out, "width")
    return remove_root_attr(out, "height")
