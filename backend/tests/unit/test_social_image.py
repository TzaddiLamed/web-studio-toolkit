"""Social / OG image service: crop math, smart crop, template layout."""
from __future__ import annotations

import pytest
from PIL import Image, ImageDraw

from app.core.fonts import list_families, load_font
from app.core.imaging import load_image, sniff_format
from app.tools.social_image.schemas import Box, CropSettings, TemplateSettings
from app.tools.social_image.service import (
    clamp_box,
    crop_to_size,
    default_box,
    fit_text,
    render_template,
    render_template_bytes,
    suggest_box,
    wrap_text,
)


# ------------------------------------------------------------------------ crop
@pytest.mark.parametrize("src", [(4000, 3000), (1000, 3000), (1200, 630), (300, 200)])
def test_default_box_has_output_ratio_and_fits(src):
    box = default_box(*src, 1200, 630)
    assert box.width / box.height == pytest.approx(1200 / 630, rel=1e-3)
    assert box.x >= 0 and box.y >= 0
    assert box.x + box.width <= src[0] + 1e-6 and box.y + box.height <= src[1] + 1e-6


@pytest.mark.parametrize("src", [(4000, 3000), (800, 2000), (2400, 1260), (200, 150)])
def test_crop_output_is_exact_size(make, src):
    res = crop_to_size(make.photo(*src), CropSettings())
    img = make.open_bytes(res.data)
    assert img.size == (1200, 630)


def test_crop_honors_box(make):
    # left half red, right half blue; crop the right side only
    img = Image.new("RGB", (2400, 630), (255, 0, 0))
    ImageDraw.Draw(img).rectangle((1200, 0, 2400, 630), fill=(0, 0, 255))
    import io

    buf = io.BytesIO()
    img.save(buf, "PNG")
    res = crop_to_size(buf.getvalue(), CropSettings(box=Box(x=1200, y=0, width=1200, height=630), format="png"))
    out = make.open_bytes(res.data).convert("RGB")
    assert out.getpixel((600, 300)) == (0, 0, 255)
    assert not res.upscaled


def test_small_image_is_flagged_upscaled(make):
    res = crop_to_size(make.photo(300, 200), CropSettings())
    assert res.upscaled


def test_custom_size_and_format(make):
    res = crop_to_size(make.photo(2000, 2000), CropSettings(width=1200, height=1200, format="webp"))
    assert sniff_format(res.data) == "webp"
    assert make.open_bytes(res.data).size == (1200, 1200)


def test_clamp_box_keeps_inside():
    b = clamp_box(Box(x=900, y=500, width=600, height=400), 1000, 800)
    assert b.x + b.width <= 1000 and b.y + b.height <= 800


def test_smart_crop_prefers_detail(make):
    img = load_image(make.busy_right_image(1600, 600)).image
    box = suggest_box(img, 600, 600)
    center = box.x + box.width / 2
    assert center > 1600 * 0.6, f"expected crop on busy right side, got center x={center}"


# -------------------------------------------------------------------- template
def _loader(size):
    return load_font(None, size, bold=True)


def test_wrap_text_respects_width():
    draw = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = _loader(40)
    lines = wrap_text(draw, "The quick brown fox jumps over the lazy dog " * 3, font, 400)
    assert len(lines) > 1
    assert all(draw.textlength(ln, font=font) <= 400 for ln in lines)


def test_wrap_breaks_long_words():
    draw = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = _loader(40)
    lines = wrap_text(draw, "Supercalifragilisticexpialidocious" * 3, font, 300)
    assert all(draw.textlength(ln, font=font) <= 300 for ln in lines)


@pytest.mark.parametrize("text", ["Short", "A much longer headline that will need to wrap across several lines " * 3])
def test_fit_text_fits_box(text):
    block = fit_text(text, _loader, 800, 300, 90)
    assert block.width <= 800
    assert block.height <= 300 or block.size == 14


def test_fit_text_shrinks_long_titles():
    short = fit_text("Hi", _loader, 800, 300, 90)
    long = fit_text("word " * 60, _loader, 800, 300, 90)
    assert short.size == 90 and long.size < 90


@pytest.mark.parametrize("layout", ["left", "centered", "split"])
@pytest.mark.parametrize("background", ["solid", "gradient", "image"])
def test_template_renders_without_overflow(make, layout, background):
    s = TemplateSettings(
        layout=layout,
        background=background,
        eyebrow="studio.dev",
        title="An unusually long headline that keeps going so we can be sure it wraps and shrinks nicely",
        subtitle="And a subtitle that adds context for the post",
    )
    img, layout_info = render_template(s, make.photo(800, 600), make.transparent_png(400, 120))
    assert img.size == (1200, 630)
    x0, y0, x1, y1 = layout_info.text_box
    ox, oy = layout_info.title_origin
    assert ox >= x0 and ox + layout_info.title.width <= x1 + 1
    assert oy >= y0 and oy + layout_info.title.height <= y1 + 1


def test_template_gradient_colors(make):
    s = TemplateSettings(background="gradient", color1="#ff0000", color2="#0000ff", gradient_direction="horizontal", title=" ")
    img, _ = render_template(s)
    left, right = img.getpixel((2, 600)), img.getpixel((1197, 600))
    assert left[0] > 200 and left[2] < 60
    assert right[2] > 200 and right[0] < 60


def test_template_bytes_formats(make):
    assert sniff_format(render_template_bytes(TemplateSettings(format="png"))) == "png"
    assert sniff_format(render_template_bytes(TemplateSettings(format="webp"))) == "webp"
    preview = make.open_bytes(render_template_bytes(TemplateSettings(), preview=True))
    assert preview.format == "JPEG" and max(preview.size) <= 800


def test_fonts_always_available():
    fams = list_families()
    assert fams and fams[-1].id == "builtin"
    assert load_font("does-not-exist", 20) is not None
    assert load_font("builtin", 20) is not None
