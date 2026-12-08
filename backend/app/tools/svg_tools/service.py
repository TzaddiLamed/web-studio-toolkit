"""SVG Tools: optimize, recolor, and convert SVGs to React components."""
from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import PurePosixPath

from ...core import svg as svgmod
from .schemas import SvgToolSettings

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
XML_NS = "http://www.w3.org/XML/1998/namespace"
EDITOR_NS = ("inkscape", "sodipodi", "adobe", "sketch", "figma", "serif", "illustrator")


def analyze(svg_text: str) -> dict:
    vb = svgmod.view_box(svg_text)
    return {
        "colors": svgmod.find_colors(svg_text),
        "width": svgmod.get_root_attr(svg_text, "width"),
        "height": svgmod.get_root_attr(svg_text, "height"),
        "viewBox": " ".join(str(v) for v in vb) if vb else None,
        "bytes": len(svg_text.encode("utf-8")),
    }


def optimize(svg_text: str, precision: int = 3) -> str:
    from scour import scour

    o = scour.sanitizeOptions()
    o.digits = precision
    o.cdigits = -1
    o.strip_comments = True
    o.strip_xml_prolog = True
    o.remove_metadata = True
    o.remove_descriptive_elements = False  # keep <title>/<desc> for accessibility
    o.enable_viewboxing = False
    o.strip_ids = True
    o.shorten_ids = True
    o.simple_colors = True
    o.style_to_xml = True
    o.group_collapse = True
    o.indent_type = "none"
    o.newlines = False
    o.quiet = True
    return scour.scourString(svg_text, o)


def apply_colors(svg_text: str, s: SvgToolSettings) -> str:
    if s.current_color:
        return svgmod.recolor(svg_text, lambda _c: "currentColor")
    if s.color_map:
        return svgmod.recolor(svg_text, lambda c: s.color_map.get(c))
    return svgmod.map_colors(svg_text, lambda _c: None)


def remove_dimensions(svg_text: str) -> str:
    out = svgmod.ensure_view_box(svg_text)
    return svgmod.remove_root_attr(svgmod.remove_root_attr(out, "width"), "height")


def process_svg_text(svg_text: str, s: SvgToolSettings) -> str:
    """The SVG output: colors -> optimize -> dimensions."""
    out = apply_colors(svg_text, s)
    if s.optimize:
        out = optimize(out, s.precision)
    if s.remove_dimensions:
        out = remove_dimensions(out)
    validate_xml(out)
    return out


def validate_xml(svg_text: str) -> ET.Element:
    try:
        root = ET.fromstring(svg_text)
    except ET.ParseError as exc:
        raise svgmod.SvgError(f"Not a valid SVG file ({exc}).") from exc
    if _local(root.tag) != "svg":
        raise svgmod.SvgError("The file's root element isn't <svg>.")
    return root


# ------------------------------------------------------------------ React


def component_name(file_stem: str, suffix: str = "") -> str:
    """'arrow-right_24' -> 'ArrowRight24' (+ suffix). Always a valid identifier."""
    parts = re.split(r"[^a-zA-Z0-9]+", file_stem)
    name = "".join(p[:1].upper() + p[1:] for p in parts if p)
    suffix = re.sub(r"[^a-zA-Z0-9]", "", suffix)
    if suffix and not name.endswith(suffix):
        name += suffix
    if not name or name[0].isdigit():
        name = "Svg" + name
    return name


def _local(tag: str) -> str:
    return tag.split("}", 1)[1] if tag.startswith("{") else tag


_SPECIAL = {"class": "className", "for": "htmlFor", "tabindex": "tabIndex"}


def jsx_attr_name(name: str) -> str | None:
    """SVG/XML attribute name -> React prop name (None = drop it)."""
    if name.startswith("{"):
        ns, local = name[1:].split("}", 1)
        if ns == XLINK_NS:
            return "xlink" + local[:1].upper() + local[1:]
        if ns == XML_NS:
            return "xml" + local[:1].upper() + local[1:]
        return None  # editor namespaces (inkscape, sodipodi…)
    if name.startswith(("data-", "aria-")):
        return name
    if name in _SPECIAL:
        return _SPECIAL[name]
    if ":" in name:
        prefix = name.split(":", 1)[0]
        if prefix == "xmlns" or prefix in EDITOR_NS:
            return None
    return re.sub(r"[-:]([a-z])", lambda m: m.group(1).upper(), name)


def style_to_object(style: str) -> str:
    """'fill:red; stroke-width:2' -> "{ fill: 'red', strokeWidth: 2 }" (JS object literal)."""
    props = []
    for decl in style.split(";"):
        if ":" not in decl:
            continue
        k, v = decl.split(":", 1)
        k, v = k.strip(), v.strip()
        if not k:
            continue
        key = re.sub(r"-([a-z])", lambda m: m.group(1).upper(), k) if not k.startswith("--") else json.dumps(k)
        val = v if re.fullmatch(r"-?\d+(\.\d+)?", v) else json.dumps(v)
        props.append(f"{key}: {val}")
    return "{ " + ", ".join(props) + " }"


def _jsx_element(el: ET.Element, indent: int, is_root: bool, remove_dims: bool) -> list[str]:
    tag = _local(el.tag)
    if el.tag.startswith("{") and not el.tag.startswith("{" + SVG_NS):
        return []  # drop editor-namespace elements (sodipodi:namedview…)
    if tag in ("metadata",):
        return []
    pad = "  " * indent
    attrs: list[str] = []
    for k, v in el.attrib.items():
        name = jsx_attr_name(k)
        if not name or (is_root and remove_dims and name in ("width", "height")):
            continue
        if name == "style":
            attrs.append(f"style={{{style_to_object(v)}}}")
        else:
            attrs.append(f"{name}={json.dumps(v)}")
    if is_root:
        attrs.append("{...props}")
    children: list[str] = []
    text = (el.text or "").strip()
    if text:
        children.append(f"{pad}  {{{json.dumps(text)}}}")
    for child in el:
        children += _jsx_element(child, indent + 1, False, remove_dims)
        tail = (child.tail or "").strip()
        if tail:
            children.append(f"{pad}  {{{json.dumps(tail)}}}")
    open_tag = f"<{tag}" + ("" if not attrs else " " + " ".join(attrs))
    if not children:
        return [f"{pad}{open_tag} />"]
    return [f"{pad}{open_tag}>", *children, f"{pad}</{tag}>"]


def to_component(svg_text: str, name: str, typescript: bool = True, remove_dims: bool = False) -> str:
    root = validate_xml(svg_text)
    body = "\n".join(_jsx_element(root, 2, True, remove_dims))
    if typescript:
        head = "import type { SVGProps } from 'react'\n\n"
        sig = f"export default function {name}(props: SVGProps<SVGSVGElement>) {{"
    else:
        head = ""
        sig = f"export default function {name}(props) {{"
    return f"{head}{sig}\n  return (\n{body}\n  )\n}}\n"


@dataclass
class SvgResult:
    outputs: dict[str, str] = field(default_factory=dict)  # relative path -> text
    input_bytes: int = 0
    svg_bytes: int = 0
    colors_before: list[str] = field(default_factory=list)
    colors_after: list[str] = field(default_factory=list)
    component_name: str | None = None


def process_file(data: bytes, rel_path: str, s: SvgToolSettings) -> SvgResult:
    if not svgmod.is_svg(data, rel_path):
        raise svgmod.SvgError("Not an SVG file.")
    text = svgmod.decode(data)
    validate_xml(text)
    out = process_svg_text(text, s)
    p = PurePosixPath(rel_path)
    res = SvgResult(input_bytes=len(data), svg_bytes=len(out.encode("utf-8")), colors_before=svgmod.find_colors(text), colors_after=svgmod.find_colors(out))
    if "svg" in s.outputs:
        res.outputs[str(p.with_suffix(".svg"))] = out
    if "jsx" in s.outputs or "tsx" in s.outputs:
        name = component_name(p.stem, s.component_suffix)
        res.component_name = name
        for ext in ("tsx", "jsx"):
            if ext in s.outputs:
                code = to_component(out, name, typescript=ext == "tsx", remove_dims=s.remove_dimensions)
                res.outputs[str(p.with_name(f"{name}.{ext}"))] = code
    return res
