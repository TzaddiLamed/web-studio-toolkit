"""Shared brand helpers: SVG parsing/recolor/render, background removal, recolor."""
from __future__ import annotations

import xml.etree.ElementTree as ET

import pytest
from PIL import Image

from app.core import background as bg
from app.core import svg as svgmod
from app.core.imaging import load_image, sniff_format
from app.core.recolor import apply_opacity, invert_hex, luminance_gray, recolor_image, recolor_svg


# ------------------------------------------------------------------ SVG
def test_is_svg(make):
    assert svgmod.is_svg(make.svg_logo())
    assert svgmod.is_svg(b"<svg xmlns='http://www.w3.org/2000/svg'/>")
    assert svgmod.is_svg(b"anything", "logo.SVG")
    assert not svgmod.is_svg(make.photo(10, 10))
    assert sniff_format(make.svg_logo()) == "svg"


@pytest.mark.parametrize(
    "value,expected",
    [("#F00", "#ff0000"), ("#00ff00", "#00ff00"), ("red", "#ff0000"), ("rgb(0, 0, 255)", "#0000ff"),
     ("rgba(255,255,255,0.5)", "#ffffff"), ("rgb(100%,0%,0%)", "#ff0000"), ("none", None), ("url(#g)", None),
     ("currentColor", None), ("#abc !important", "#aabbcc")],
)
def test_normalize_color(value, expected):
    assert svgmod.normalize_color(value) == expected


def test_find_colors_in_attrs_and_styles(make):
    text = svgmod.decode(make.svg_logo("#FF0000", extra='<style>.a{fill: #123456}</style><stop stop-color="navy"/>'))
    assert set(svgmod.find_colors(text)) >= {"#ff0000", "#00ff00", "#0000ff", "#123456", "#000080"}


def test_default_black_detected():
    text = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>'
    assert svgmod.find_colors(text) == ["#000000"]
    out = recolor_svg(text, "mono", "#ffffff")
    assert 'fill="#ffffff"' in out and svgmod.find_colors(out) == ["#ffffff"]


def test_map_colors_replaces_everywhere(make):
    text = svgmod.decode(make.svg_logo("#ff0000"))
    out = svgmod.map_colors(text, lambda c: "#111111")
    assert set(svgmod.find_colors(out)) == {"#111111"}
    ET.fromstring(out)  # still valid XML


def test_root_attr_helpers():
    t = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect/></svg>'
    t2 = svgmod.set_root_attr(t, "width", "40")
    assert svgmod.get_root_attr(t2, "width") == "40"
    t3 = svgmod.remove_root_attr(t2, "height")
    assert svgmod.get_root_attr(t3, "height") is None
    assert svgmod.view_box(t) == (0, 0, 20, 10)
    assert svgmod.get_root_attr(svgmod.ensure_view_box(t), "viewBox") == "0 0 20 10"


def test_render_svg(make):
    img = svgmod.render(make.svg_logo(w=200, h=100))
    assert img.size == (200, 100) and img.mode == "RGBA"
    big = svgmod.render(make.svg_logo(w=200, h=100), max_size=800)
    assert big.size == (800, 400)
    assert img.getpixel((5, 5))[3] == 0  # transparent margin
    assert img.getpixel((30, 30))[:3] == (255, 0, 0)


def test_render_invalid_svg():
    with pytest.raises(svgmod.SvgError):
        svgmod.render(b"<svg><not closed")


def test_load_image_accepts_svg(make):
    loaded = load_image(make.svg_logo(w=100, h=50), svg_size=400)
    assert loaded.image.size == (400, 200) and loaded.original_format_key() == "png"


def test_crop_view_box(make):
    text = svgmod.decode(make.svg_logo(w=200, h=100, pad=20))
    render = svgmod.render(text, 400)
    box = bg.content_bbox(render)
    cropped = svgmod.crop_view_box(text, box, render.size)
    x, y, w, h = svgmod.view_box(cropped)
    assert x == pytest.approx(20, abs=1.5) and y == pytest.approx(20, abs=1.5)
    assert w == pytest.approx(160, abs=3) and h == pytest.approx(60, abs=3)
    assert svgmod.get_root_attr(cropped, "width") is None


# ------------------------------------------------------- background removal
def test_detect_background(make):
    img = make.open_bytes(make.logo_on_white())
    assert bg.detect_background(img) == (255, 255, 255)
    assert bg.detect_background(make.open_bytes(make.transparent_png())) is None


def test_color_key_removes_white_and_keeps_logo(make):
    img = make.open_bytes(make.logo_on_white(400, 200))
    out = bg.color_key(img, (255, 255, 255), tolerance=10, softness=35)
    assert out.getpixel((5, 5))[3] == 0  # background gone
    r, g, b, a = out.getpixel((200, 100))
    assert a == 255 and r > 200 and g < 60  # logo intact


def test_color_key_has_no_white_halo(make):
    """Soft edge pixels are 'decontaminated': they keep the logo color, not a white-ish blend."""
    img = make.open_bytes(make.logo_on_white(400, 200, color=(0, 0, 0)))
    out = bg.color_key(img, (255, 255, 255), tolerance=8, softness=60)
    partial = [p for p in out.getdata() if 0 < p[3] < 255]
    assert partial, "expected anti-aliased edge pixels"
    avg_brightness = sum(sum(p[:3]) / 3 for p in partial) / len(partial)
    assert avg_brightness < 80  # dark edges, not light-grey fringe


def test_edges_only_keeps_enclosed_white(make):
    img = make.open_bytes(make.logo_on_white(400, 200, white_inside=True))
    everywhere = bg.color_key(img, (255, 255, 255), 10, 0, edges_only=False)
    edges = bg.color_key(img, (255, 255, 255), 10, 0, edges_only=True)
    assert everywhere.getpixel((200, 100))[3] == 0  # inner white removed
    assert edges.getpixel((200, 100))[3] == 255  # inner white kept
    assert edges.getpixel((5, 5))[3] == 0


def test_trim_and_padding(make):
    img = make.open_bytes(make.transparent_png(300, 200))  # rect drawn at 75..225 x 50..150 (inclusive)
    t = bg.trim(img)
    assert t.size == (151, 101)
    assert bg.trim(img, padding=10).size == (171, 121)


def test_trim_opaque_image_uses_background(make):
    img = make.open_bytes(make.logo_on_white(400, 200))
    t = bg.trim(img)
    assert t.width < 260 and t.height < 140


def test_ink_density(make):
    solid = Image.new("RGBA", (10, 10), (0, 0, 0, 255))
    half = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    half.paste((0, 0, 0, 255), (0, 0, 10, 5))
    assert bg.ink_density(solid) == pytest.approx(1.0)
    assert bg.ink_density(half) == pytest.approx(0.5)


@pytest.mark.slow
def test_ai_background_removal(make):
    """Downloads the rembg model (~170 MB) on first run. Run with: pytest -m slow"""
    if not bg.AI_AVAILABLE:
        pytest.skip("rembg not installed")
    out = bg.ai_remove(make.open_bytes(make.logo_on_white()))
    assert out.mode == "RGBA" and out.getchannel("A").getextrema()[0] < 255


# ---------------------------------------------------------------- recolor
def test_recolor_modes(make):
    img = make.open_bytes(make.transparent_png()).convert("RGBA")
    gray = recolor_image(img, "grayscale")
    r, g, b, a = gray.getpixel((150, 100))
    assert r == g == b and a == 255
    assert gray.getpixel((0, 0))[3] == 0  # alpha kept
    mono = recolor_image(img, "mono", "#ff8800")
    assert mono.getpixel((150, 100)) == (255, 136, 0, 255)
    inv = recolor_image(img, "invert")
    assert inv.getpixel((150, 100))[:3] == (255 - 30, 255 - 90, 255 - 200)


def test_opacity(make):
    img = make.open_bytes(make.transparent_png()).convert("RGBA")
    assert apply_opacity(img, 0.5).getpixel((150, 100))[3] in (127, 128)


def test_svg_color_functions_match_raster():
    assert luminance_gray("#ff0000") == "#4c4c4c"  # 255 * 0.299
    assert invert_hex("#102030") == "#efdfcf"


def test_recolor_svg_grayscale_and_opacity(make):
    out = recolor_svg(svgmod.decode(make.svg_logo("#ff0000")), "grayscale", opacity=0.5)
    for c in svgmod.find_colors(out):
        assert c[1:3] == c[3:5] == c[5:7]  # every color is a gray
    assert svgmod.get_root_attr(out, "opacity") == "0.5"


# ------------------------------------------------------------- tint ("goldscale")
GOLD = "#c9a227"


def _hue(rgb) -> float:
    import colorsys
    return colorsys.rgb_to_hsv(*(v / 255 for v in rgb[:3]))[0]


def test_tint_flat_logo_becomes_exactly_the_color(make):
    img = make.open_bytes(make.transparent_png()).convert("RGBA")  # one flat blue shape
    out = recolor_image(img, "tint", GOLD)
    assert out.getpixel((150, 100))[:3] == (0xC9, 0xA2, 0x27)
    assert out.getpixel((0, 0))[3] == 0  # transparency kept


def test_tint_keeps_shading_like_grayscale(make):
    """Two-tone logo: the darker part becomes a darker gold, the lighter part a lighter gold."""
    img = Image.new("RGBA", (100, 50), (0, 0, 0, 0))
    img.paste((40, 40, 120, 255), (0, 0, 60, 50))  # dark navy (main tone, 60%)
    img.paste((250, 200, 60, 255), (60, 0, 100, 50))  # light yellow (40%)
    out = recolor_image(img, "tint", GOLD)
    dark, light = out.getpixel((10, 10)), out.getpixel((90, 10))
    assert dark[:3] == (0xC9, 0xA2, 0x27)  # the main (median) tone = chosen color
    assert sum(light[:3]) > sum(dark[:3])  # lighter area -> lighter tint
    assert abs(_hue(light) - _hue((0xC9, 0xA2, 0x27))) < 0.02  # same gold hue
    gray = recolor_image(img, "grayscale")
    assert (gray.getpixel((90, 10))[0] > gray.getpixel((10, 10))[0]) == (sum(light[:3]) > sum(dark[:3]))


def test_tint_svg_single_and_multi_color(make):
    single = recolor_svg(svgmod.decode(make.svg_logo("#123456")).replace("#00FF00", "#123456").replace("rgb(0,0,255)", "#123456"), "tint", GOLD)
    assert svgmod.find_colors(single) == ["#c9a227"]
    multi = recolor_svg(svgmod.decode(make.svg_logo("#ff0000")), "tint", GOLD)
    colors = svgmod.find_colors(multi)
    assert len(colors) > 1 and "#c9a227" in colors
    for c in colors:  # every color is a shade of gold
        rgb = svgmod.parse_rgb(c) if hasattr(svgmod, "parse_rgb") else tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
        assert abs(_hue(rgb) - _hue((0xC9, 0xA2, 0x27))) < 0.03


def test_mono_is_flat(make):
    img = Image.new("RGBA", (20, 10), (0, 0, 0, 0))
    img.paste((40, 40, 120, 255), (0, 0, 10, 10))
    img.paste((250, 200, 60, 255), (10, 0, 20, 10))
    out = recolor_image(img, "mono", GOLD)
    assert out.getpixel((2, 2))[:3] == out.getpixel((15, 2))[:3] == (0xC9, 0xA2, 0x27)


def test_transparent_share(make):
    from app.core.recolor import transparent_share
    assert transparent_share(Image.new("RGBA", (10, 10), (0, 0, 0, 0))) == 1.0
    assert transparent_share(Image.new("RGB", (10, 10))) == 0.0
