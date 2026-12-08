"""Phase 3 tool services: Logo Prep, Logo Cloud, Favicons, Colors, SVG Tools, Fonts."""
from __future__ import annotations

import io
import json
import xml.etree.ElementTree as ET

import pytest
from fontTools.ttLib import TTFont
from PIL import Image
from pydantic import ValidationError

from app.core import svg as svgmod
from app.core.imaging import sniff_format
from app.tools.colors.service import extract_palette
from app.tools.favicons.schemas import FaviconSettings
from app.tools.favicons.service import generate, square_icon
from app.tools.fonts.schemas import FontSettings
from app.tools.fonts.service import FontError, font_face_css, process_font
from app.tools.logo_cloud.schemas import LogoCloudSettings
from app.tools.logo_cloud.service import alt_from_path, build_snippets, measure_logo, normalize_sizes, render_output
from app.tools.logo_prep.schemas import LogoPrepSettings
from app.tools.logo_prep.service import preview_png, process_logo
from app.tools.svg_tools.schemas import SvgToolSettings
from app.tools.svg_tools.service import component_name, jsx_attr_name, process_file, style_to_object, to_component


# ================================================================ Logo Prep
def test_logo_prep_white_background_to_transparent_png(make):
    res = process_logo(make.logo_on_white(400, 200), "client/acme.jpg", LogoPrepSettings())
    img = make.open_bytes(res.data).convert("RGBA")
    assert res.format == "png" and res.output_path == "client/acme.png"
    assert img.getpixel((0, 0))[3] == 0  # transparent
    assert img.width < 260  # trimmed (logo is 200 wide + soft edge)


@pytest.mark.parametrize("mode,check", [
    ("grayscale", lambda p: p[0] == p[1] == p[2]),
    ("mono", lambda p: p[:3] == (255, 255, 255)),
])
def test_logo_prep_recolor(make, mode, check):
    s = LogoPrepSettings(recolor=mode, color="#ffffff")
    img = make.open_bytes(process_logo(make.logo_on_white(), "a.png", s).data).convert("RGBA")
    center = img.getpixel((img.width // 2, img.height // 2))
    assert center[3] == 255 and check(center)


def test_logo_prep_keep_background_and_padding(make):
    s = LogoPrepSettings(background="keep", trim=False, padding=10)
    img = make.open_bytes(process_logo(make.logo_on_white(100, 50), "a.png", s).data)
    assert img.size == (120, 70)


def test_logo_prep_mono_without_transparency_warns(make):
    res = process_logo(make.photo(200, 100), "a.jpg", LogoPrepSettings(background="keep", recolor="mono"))
    assert any("still has its background" in w for w in res.warnings)


def test_logo_prep_auto_without_clear_background_warns(make):
    res = process_logo(make.photo(200, 100), "a.jpg", LogoPrepSettings(background="auto"))
    assert any("single background color" in w for w in res.warnings)


def test_logo_prep_svg_stays_vector_and_is_recolored(make):
    res = process_logo(make.svg_logo("#ff0000", 200, 100, pad=20), "brand/logo.svg", LogoPrepSettings(recolor="mono", color="#ffffff"))
    assert res.format == "svg" and res.output_path == "brand/logo.svg"
    text = res.data.decode()
    assert set(svgmod.find_colors(text)) == {"#ffffff"}
    vb = svgmod.view_box(text)
    assert vb[2] == pytest.approx(160, abs=3)  # trimmed to the rect
    ET.fromstring(text)


def test_logo_prep_svg_to_png(make):
    res = process_logo(make.svg_logo(), "logo.svg", LogoPrepSettings(format="png", svg_raster_size=500, trim=False))
    assert res.format == "png" and make.open_bytes(res.data).size == (500, 250)


def test_logo_prep_raster_to_svg_falls_back(make):
    res = process_logo(make.logo_on_white(), "a.png", LogoPrepSettings(format="svg"))
    assert res.format == "png" and any("can't be turned into an SVG" in w for w in res.warnings)


def test_logo_prep_preview(make):
    data, _, transparent = preview_png(make.logo_on_white(2000, 1000), "a.png", LogoPrepSettings())
    img = make.open_bytes(data)
    assert img.format == "PNG" and max(img.size) <= 800
    assert 0.5 < transparent < 0.9  # white around the logo is now transparent
    _, _, kept = preview_png(make.logo_on_white(400, 200), "a.png", LogoPrepSettings(background="keep", trim=False))
    assert kept == 0


def test_logo_prep_validation():
    with pytest.raises(ValidationError):
        LogoPrepSettings(color="blue")
    with pytest.raises(ValidationError):
        LogoPrepSettings(tolerance=200)


# =============================================================== Logo Cloud
def test_normalize_sizes_equal_visual_area():
    sizes = normalize_sizes([(100, 100, 0.5), (400, 100, 0.5), (100, 300, 0.5)], base=48, max_w=1000, max_h=1000, compensate=False)
    areas = [w * h for w, h in sizes]
    assert all(a == pytest.approx(48 * 48, rel=0.06) for a in areas)
    assert sizes[0] == (48, 48)
    assert sizes[1][0] / sizes[1][1] == pytest.approx(4, rel=0.05)  # aspect ratio kept


def test_normalize_sizes_respects_max():
    sizes = normalize_sizes([(1000, 50, 0.5), (50, 1000, 0.5)], base=48, max_w=120, max_h=40, compensate=False)
    assert sizes[0][0] <= 120 and sizes[1][1] <= 40


def test_density_compensation_enlarges_light_logos():
    plain = normalize_sizes([(100, 100, 1.0), (100, 100, 0.25)], 48, 999, 999, compensate=False)
    comp = normalize_sizes([(100, 100, 1.0), (100, 100, 0.25)], 48, 999, 999, compensate=True)
    assert plain[0] == plain[1]
    assert comp[1][0] > comp[0][0]


def test_measure_and_render_raster_logo(make):
    s = LogoCloudSettings(retina=2)
    m = measure_logo(make.logo_on_white(400, 200), "Acme-logo.png", s)
    assert m.image is not None and 0 < m.density <= 1
    data, rel, fmt = render_output(m, (100, 50), "Acme-logo.png", s)
    assert fmt == "png" and rel == "Acme-logo.png"
    assert make.open_bytes(data).size == (200, 100)  # retina 2x


def test_measure_and_render_svg_logo(make):
    s = LogoCloudSettings()
    m = measure_logo(make.svg_logo("#ff0000"), "b.svg", s)
    data, rel, fmt = render_output(m, (90, 34), "b.svg", s)
    text = data.decode()
    assert fmt == "svg" and svgmod.get_root_attr(text, "width") == "90"
    assert all(c[1:3] == c[3:5] == c[5:7] for c in svgmod.find_colors(text))  # grayscale default


def test_alt_text_and_snippets():
    assert alt_from_path("logos/acme-corp_logo_black.png") == "Acme Corp"
    entries = [{"output_path": "acme.png", "display_width": 120, "display_height": 40, "alt": 'A"B'}]
    snip = build_snippets(entries, LogoCloudSettings(url_prefix="/l/", gap=32))
    assert '<img src="/l/acme.png" alt="A&quot;B" width="120" height="40"' in snip["html"]
    assert "gap:32px" in snip["html"] and "gap-[32px]" in snip["tailwind"]


# ================================================================= Favicons
def test_square_icon_centers_and_pads(make):
    logo = make.open_bytes(make.transparent_png(300, 100)).convert("RGBA")
    icon = square_icon(logo, 100, 0.1, "#ff0000")
    assert icon.size == (100, 100)
    assert icon.getpixel((2, 50))[:3] == (255, 0, 0)  # padding shows background


def test_favicon_set_from_png(make):
    res = generate(make.transparent_png(600, 600), "logo.png", FaviconSettings(app_name="Acme", theme_color="#123456"))
    files = res.files
    assert {"favicon.ico", "apple-touch-icon.png", "android-chrome-192x192.png", "android-chrome-512x512.png",
            "maskable-icon-512x512.png", "site.webmanifest", "head.html"} <= set(files)
    assert "icon.svg" not in files
    ico = Image.open(io.BytesIO(files["favicon.ico"]))
    assert {(16, 16), (32, 32), (48, 48)} <= set(ico.info["sizes"])
    assert Image.open(io.BytesIO(files["apple-touch-icon.png"])).size == (180, 180)
    apple = Image.open(io.BytesIO(files["apple-touch-icon.png"])).convert("RGBA")
    assert apple.getpixel((0, 0))[3] == 255  # no transparency on iOS icon
    assert Image.open(io.BytesIO(files["android-chrome-512x512.png"])).size == (512, 512)
    manifest = json.loads(files["site.webmanifest"])
    assert manifest["name"] == "Acme" and manifest["theme_color"] == "#123456"
    assert any(i.get("purpose") == "maskable" for i in manifest["icons"])
    assert '<meta name="theme-color" content="#123456">' in res.head


def test_favicon_set_from_svg_includes_svg_icon(make):
    res = generate(make.svg_logo(), "logo.svg", FaviconSettings(path_prefix="/icons"))
    assert "icon.svg" in res.files
    assert 'href="/icons/icon.svg" type="image/svg+xml"' in res.head
    assert '"/icons/android-chrome-192x192.png"' in res.files["site.webmanifest"].decode()


def test_favicon_small_source_warns(make):
    res = generate(make.transparent_png(64, 64), "tiny.png", FaviconSettings())
    assert res.warnings


# =================================================================== Colors
def test_extract_palette_finds_main_colors():
    img = Image.new("RGB", (100, 100), (30, 64, 175))
    img.paste((220, 38, 38), (0, 0, 100, 30))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    colors = extract_palette(buf.getvalue(), count=4)
    assert colors[0]["hex"] == "#1e40af" and colors[0]["percent"] == pytest.approx(70, abs=3)
    assert any(c["hex"] == "#dc2626" for c in colors)
    assert sum(c["percent"] for c in colors) == pytest.approx(100, abs=1)


def test_extract_palette_ignores_transparency_and_white(make):
    colors = extract_palette(make.transparent_png(), count=3)
    assert colors[0]["hex"] == "#1e5ac8" and colors[0]["percent"] > 95
    on_white = extract_palette(make.logo_on_white(), count=3, ignore_white_black=True)
    assert all(c["hex"] != "#ffffff" for c in on_white)


# ================================================================ SVG Tools
def test_svg_optimize_smaller_and_valid(make):
    src = make.svg_logo()
    res = process_file(src, "icons/box.svg", SvgToolSettings())
    out = res.outputs["icons/box.svg"]
    assert res.svg_bytes < len(src)
    ET.fromstring(out)
    assert "metadata" not in out and "inkscape" not in out and "<!--" not in out


def test_svg_color_map(make):
    res = process_file(make.svg_logo("#ff0000"), "a.svg", SvgToolSettings(color_map={"#F00": "#111827"}, optimize=False))
    after = res.colors_after
    assert "#111827" in after and "#ff0000" not in after
    assert "#00ff00" in after  # unmapped colors untouched


def test_svg_current_color(make):
    res = process_file(make.svg_logo(), "a.svg", SvgToolSettings(current_color=True))
    text = res.outputs["a.svg"]
    assert res.colors_after == [] and "currentColor" in text


def test_svg_remove_dimensions(make):
    text = process_file(make.svg_logo(w=24, h=24), "a.svg", SvgToolSettings(remove_dimensions=True)).outputs["a.svg"]
    assert svgmod.get_root_attr(text, "width") is None and svgmod.get_root_attr(text, "viewBox")


def test_svg_invalid_file():
    with pytest.raises(svgmod.SvgError):
        process_file(b"<svg><broken", "x.svg", SvgToolSettings())
    with pytest.raises(svgmod.SvgError):
        process_file(b"hello", "x.txt", SvgToolSettings())


def test_component_name():
    assert component_name("arrow-right_24") == "ArrowRight24"
    assert component_name("logo", "Icon") == "LogoIcon"
    assert component_name("24-hours") == "Svg24Hours"
    assert component_name("search icon", "Icon") == "SearchIcon"


def test_jsx_attr_names():
    assert jsx_attr_name("stroke-width") == "strokeWidth"
    assert jsx_attr_name("class") == "className"
    assert jsx_attr_name("data-id") == "data-id"
    assert jsx_attr_name("{http://www.w3.org/1999/xlink}href") == "xlinkHref"
    assert jsx_attr_name("{http://www.inkscape.org/namespaces/inkscape}label") is None
    assert style_to_object("fill: red; stroke-width: 2") == "{ fill: \"red\", strokeWidth: 2 }"


def test_react_component_output(make):
    res = process_file(make.svg_logo(), "brand/arrow-up.svg", SvgToolSettings(outputs=["svg", "tsx", "jsx"], component_suffix="Icon", remove_dimensions=True))
    tsx = res.outputs["brand/ArrowUpIcon.tsx"]
    jsx = res.outputs["brand/ArrowUpIcon.jsx"]
    assert "export default function ArrowUpIcon(props: SVGProps<SVGSVGElement>)" in tsx
    assert "import type { SVGProps } from 'react'" in tsx
    assert "export default function ArrowUpIcon(props) {" in jsx
    assert "{...props}" in tsx and "strokeWidth" in tsx and "stroke-width" not in tsx
    assert ' width="' not in tsx.split("<rect")[0]  # root dimensions removed
    assert tsx.count("<svg") == 1 and "</svg>" in tsx


def test_to_component_keeps_text_and_escapes():
    svg = '<svg xmlns="http://www.w3.org/2000/svg"><text class="t">{a} &amp; b</text></svg>'
    code = to_component(svg, "T")
    assert 'className="t"' in code and '{"{a} & b"}' in code


# ==================================================================== Fonts
def _reopen(data: bytes) -> TTFont:
    return TTFont(io.BytesIO(data))


def test_font_convert_to_woff2_and_woff(make):
    src = make.make_font()
    res = process_font(src, "TestSans-Regular.ttf", FontSettings(formats=["woff2", "woff"], subset="none"))
    assert set(res.outputs) == {"TestSans-Regular.woff2", "TestSans-Regular.woff"}
    w2 = res.outputs["TestSans-Regular.woff2"]
    assert w2[:4] == b"wOF2" and res.outputs["TestSans-Regular.woff"][:4] == b"wOFF"
    assert len(w2) < len(src)
    assert _reopen(w2).flavor == "woff2"
    assert res.info.family == "Test Sans" and res.info.weight == "400" and res.info.style == "normal"


def test_font_custom_subset_removes_glyphs(make):
    src = make.make_font("ABCDEFGHIJabcdefghij")
    res = process_font(src, "f.ttf", FontSettings(subset="custom", custom_text="Ab"))
    font = _reopen(res.outputs["f.woff2"])
    cmap = font.getBestCmap()
    assert ord("A") in cmap and ord("b") in cmap and ord("C") not in cmap
    assert res.glyphs_after < res.info.glyphs


def test_font_latin_subset_keeps_latin(make):
    src = make.make_font("AaЖ中")  # A, a, Cyrillic Zhe, CJK
    res = process_font(src, "f.ttf", FontSettings(subset="latin"))
    cmap = _reopen(res.outputs["f.woff2"]).getBestCmap()
    assert ord("A") in cmap and 0x0416 not in cmap and 0x4E2D not in cmap
    assert res.unicode_range and res.unicode_range.startswith("U+0000-00FF")


def test_font_bold_italic_detected(make):
    res = process_font(make.make_font(style="Bold Italic"), "f.ttf", FontSettings())
    assert res.info.weight == "700" and res.info.style == "italic"


def test_font_invalid():
    with pytest.raises(FontError):
        process_font(b"not a font", "x.ttf", FontSettings())


def test_font_settings_validation():
    with pytest.raises(ValidationError):
        FontSettings(subset="custom")
    assert FontSettings(formats=["woff2", "woff2", "woff"]).formats == ["woff2", "woff"]


def test_font_face_css():
    entries = [
        {"family": "Inter", "weight": "400", "style": "normal", "files": ["Inter.woff", "Inter.woff2"], "unicode_range": "U+0000-00FF,U+0131"},
        {"family": "Inter", "weight": "100 900", "style": "italic", "files": ["InterVar.woff2"], "unicode_range": None},
    ]
    css = font_face_css(entries, FontSettings(url_prefix="/assets/fonts/", font_display="optional"))
    assert css.count("@font-face") == 2
    first = css.split("}")[0]
    assert first.index("woff2") < first.index('format("woff")')  # woff2 listed first
    assert 'url("/assets/fonts/Inter.woff2") format("woff2")' in css
    assert "font-weight: 100 900;" in css and "font-style: italic;" in css
    assert "font-display: optional;" in css and "unicode-range: U+0000-00FF, U+0131;" in css
    assert css.count('font-family: "Inter";') == 2
