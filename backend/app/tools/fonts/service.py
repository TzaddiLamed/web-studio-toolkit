"""Fonts: convert to WOFF2/WOFF, subset to shrink, and write @font-face CSS."""
from __future__ import annotations

import io
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import PurePosixPath

from fontTools import subset as ftsubset
from fontTools.ttLib import TTFont, TTLibError

from .schemas import FontSettings

# Same ranges Google Fonts uses for its "latin" / "latin-ext" files.
LATIN = (
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,"
    "U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
)
LATIN_EXT = LATIN + ",U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
FONT_EXTS = (".ttf", ".otf", ".woff", ".woff2")
CSS_FORMAT = {"woff2": "woff2", "woff": "woff", "ttf": "truetype"}


class FontError(ValueError):
    pass


@dataclass
class FontInfo:
    family: str
    subfamily: str
    weight: str  # "400" or a range for variable fonts, e.g. "100 900"
    style: str  # "normal" | "italic"
    glyphs: int
    variable: bool


@dataclass
class FontResult:
    info: FontInfo
    outputs: dict[str, bytes] = field(default_factory=dict)  # rel path -> bytes
    glyphs_after: int = 0
    unicode_range: str | None = None


def load_font(data: bytes) -> TTFont:
    try:
        return TTFont(io.BytesIO(data))
    except (TTLibError, Exception) as exc:  # noqa: BLE001
        raise FontError("Not a readable font file (TTF, OTF, WOFF or WOFF2).") from exc


def _name(font: TTFont, *ids: int) -> str | None:
    table = font["name"] if "name" in font else None
    if table is None:
        return None
    for i in ids:
        rec = table.getDebugName(i)
        if rec:
            return rec
    return None


def font_info(font: TTFont) -> FontInfo:
    family = _name(font, 16, 1) or "Unknown"
    subfamily = _name(font, 17, 2) or "Regular"
    variable = "fvar" in font
    weight = "400"
    if "OS/2" in font:
        weight = str(font["OS/2"].usWeightClass)
    if variable:
        axis = next((a for a in font["fvar"].axes if a.axisTag == "wght"), None)
        if axis:
            weight = f"{int(axis.minValue)} {int(axis.maxValue)}"
    italic = "italic" in subfamily.lower() or "oblique" in subfamily.lower()
    if "OS/2" in font and font["OS/2"].fsSelection & 1:
        italic = True
    return FontInfo(family, subfamily, weight, "italic" if italic else "normal", len(font.getGlyphOrder()), variable)


def unicode_range_for(s: FontSettings) -> str | None:
    """The CSS unicode-range for the chosen subset (None = whole font)."""
    if s.subset == "latin":
        return LATIN
    if s.subset == "latin-ext":
        return LATIN_EXT
    return None


def subset_font(font: TTFont, s: FontSettings) -> None:
    """Keep only the chosen characters (in place). subset='none' keeps everything."""
    if s.subset == "none":
        return
    ranges = ",".join(r for r in (unicode_range_for(s) or "", s.custom_unicodes.strip()) if r)
    try:
        unicodes = ftsubset.parse_unicodes(ranges.replace("U+", "").replace("u+", "")) if ranges else []
    except ValueError as exc:
        raise FontError(f"Invalid unicode range: {exc}") from exc
    opts = ftsubset.Options()
    opts.layout_features = ["*"] if s.keep_features else []
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.notdef_outline = True
    opts.drop_tables += ["DSIG"]
    sub = ftsubset.Subsetter(opts)
    sub.populate(unicodes=unicodes, text=s.custom_text)
    sub.subset(font)


def process_font(data: bytes, rel_path: str, s: FontSettings) -> FontResult:
    font = load_font(data)
    info = font_info(font)
    subset_font(font, s)
    res = FontResult(info=info, glyphs_after=len(font.getGlyphOrder()), unicode_range=unicode_range_for(s))
    stem = PurePosixPath(rel_path).with_suffix("")
    for fmt in s.formats:
        font.flavor = None if fmt == "ttf" else fmt
        buf = io.BytesIO()
        font.save(buf)
        res.outputs[f"{stem}.{fmt}"] = buf.getvalue()
    return res


def font_face_css(entries: list[dict], s: FontSettings) -> str:
    """entries: [{family, weight, style, files: [rel paths], unicode_range}] -> CSS."""
    blocks = []
    order = {"woff2": 0, "woff": 1, "ttf": 2}
    for e in entries:
        family = (s.family_override or e["family"]).replace('"', "")
        files = sorted(e["files"], key=lambda f: order.get(f.rsplit(".", 1)[-1], 9))
        srcs = ",\n       ".join(
            f'url("{s.url_prefix}{f}") format("{CSS_FORMAT[f.rsplit(".", 1)[-1]]}")' for f in files
        )
        lines = [
            "@font-face {",
            f'  font-family: "{family}";',
            f"  src: {srcs};",
            f"  font-weight: {e['weight']};",
            f"  font-style: {e['style']};",
            f"  font-display: {s.font_display};",
        ]
        if e.get("unicode_range"):
            lines.append(f"  unicode-range: {e['unicode_range'].replace(',', ', ')};")
        lines.append("}")
        blocks.append("\n".join(lines))
    families = defaultdict(list)
    for e in entries:
        families[s.family_override or e["family"]].append(e)
    usage = "\n".join(f'/* Usage: font-family: "{f}", sans-serif; */' for f in families)
    return "\n\n".join(blocks) + ("\n\n" + usage if usage else "") + "\n"
