"""Watermark service."""
from __future__ import annotations

import pytest
from PIL import Image, ImageChops
from pydantic import ValidationError

from app.core.imaging import load_image, sniff_format
from app.tools.watermark.schemas import WatermarkSettings
from app.tools.watermark.service import anchor_position, apply_watermark, process_file


def blank(w=800, h=600, color=(40, 40, 40)):
    return Image.new("RGB", (w, h), color)


def changed_bbox(a: Image.Image, b: Image.Image):
    return ImageChops.difference(a.convert("RGB"), b.convert("RGB")).getbbox()


@pytest.mark.parametrize(
    "pos,expected",
    [
        ("top-left", (10, 10)),
        ("top", (350, 10)),
        ("center", (350, 250)),
        ("bottom-right", (690, 490)),
        ("left", (10, 250)),
        ("right", (690, 250)),
        ("bottom", (350, 490)),
    ],
)
def test_anchor_position(pos, expected):
    assert anchor_position(pos, (800, 600), (100, 100), 10) == expected


def test_text_watermark_bottom_right():
    img = blank()
    out = apply_watermark(img, WatermarkSettings(text="PROOF", position="bottom-right", opacity=1, scale=0.3))
    bbox = changed_bbox(img, out)
    assert bbox is not None
    x0, y0, x1, y1 = bbox
    assert x0 > 400 and y0 > 300  # lands in the bottom-right quadrant
    assert (x1 - x0) == pytest.approx(240, abs=30)  # ~30% of 800px wide


def test_tiled_covers_whole_image():
    img = blank()
    out = apply_watermark(img, WatermarkSettings(position="tiled", opacity=1, scale=0.15))
    x0, y0, x1, y1 = changed_bbox(img, out)
    assert x0 < 80 and y0 < 80 and x1 > 720 and y1 > 520


def test_opacity_changes_strength():
    img = blank(color=(0, 0, 0))
    s = dict(text="X", position="center", scale=0.3, outline=False, color="#ffffff")
    faint = apply_watermark(img, WatermarkSettings(opacity=0.2, **s))
    strong = apply_watermark(img, WatermarkSettings(opacity=1.0, **s))
    assert max(faint.getchannel(0).getextrema()) < max(strong.getchannel(0).getextrema())
    assert max(faint.getchannel(0).getextrema()) == pytest.approx(255 * 0.2, abs=10)


def test_logo_watermark(make):
    logo = load_image(make.transparent_png(200, 100)).image
    img = blank()
    out = apply_watermark(img, WatermarkSettings(kind="logo", position="top-left", opacity=1, scale=0.5), logo)
    assert changed_bbox(img, out) is not None


def test_logo_kind_without_logo_errors():
    with pytest.raises(ValueError):
        apply_watermark(blank(), WatermarkSettings(kind="logo"))


def test_empty_text_rejected():
    with pytest.raises(ValidationError):
        WatermarkSettings(kind="text", text="   ")


def test_keeps_transparency(make):
    img = load_image(make.transparent_png()).image
    out = apply_watermark(img, WatermarkSettings(position="center", opacity=0.5))
    assert out.mode == "RGBA" and out.getpixel((0, 0))[3] == 0


def test_process_file_formats(make):
    res = process_file(make.photo(400, 300), "a/b.jpg", WatermarkSettings(format="webp"), None)
    assert res.output_path == "a/b.webp" and sniff_format(res.data) == "webp"
    res = process_file(make.photo(400, 300), "a/b.jpg", WatermarkSettings(), None)
    assert res.output_path == "a/b.jpg" and res.format == "jpeg"
