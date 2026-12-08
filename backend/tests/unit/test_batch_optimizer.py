"""Batch Optimizer service: resize math, formats, naming, metadata."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.core.imaging import sniff_format
from app.tools.batch_optimizer.schemas import BatchSettings, ResizeOptions
from app.tools.batch_optimizer.service import plan_resize, process_image, render_name


def opts(**kw) -> ResizeOptions:
    return ResizeOptions(**kw)


# ------------------------------------------------------------------ resize plan
@pytest.mark.parametrize(
    "src,kw,expected_out",
    [
        ((4000, 3000), dict(mode="none"), (4000, 3000)),
        ((4000, 3000), dict(mode="fit", width=1600), (1600, 1200)),
        ((4000, 3000), dict(mode="fit", height=600), (800, 600)),
        ((4000, 3000), dict(mode="fit", width=1000, height=1000), (1000, 750)),
        ((800, 600), dict(mode="fit", width=1600), (800, 600)),  # no upscaling
        ((800, 600), dict(mode="fit", width=1600, allow_upscale=True), (1600, 1200)),
        ((4000, 3000), dict(mode="cover", width=1200, height=1200), (1200, 1200)),
        ((4000, 3000), dict(mode="contain", width=1200, height=1200), (1200, 1200)),
        ((4000, 3000), dict(mode="exact", width=500, height=500), (500, 500)),
        ((4000, 3000), dict(mode="percent", percent=25), (1000, 750)),
        ((400, 300), dict(mode="percent", percent=200), (400, 300)),  # no upscaling
        ((400, 300), dict(mode="percent", percent=200, allow_upscale=True), (800, 600)),
    ],
)
def test_plan_resize_output_size(src, kw, expected_out):
    plan = plan_resize(*src, opts(**kw))
    assert (plan.canvas_w, plan.canvas_h) == expected_out


def test_cover_crops_centered():
    plan = plan_resize(4000, 2000, opts(mode="cover", width=1000, height=1000))
    assert plan.crop
    assert (plan.scaled_w, plan.scaled_h) == (2000, 1000)
    assert plan.offset_x == 500 and plan.offset_y == 0


def test_cover_without_upscale_keeps_aspect_ratio():
    # 800x600 source, 1600x900 box: can't fill without enlarging -> 16:9 crop at native size
    plan = plan_resize(800, 600, opts(mode="cover", width=1600, height=900))
    assert plan.canvas_w / plan.canvas_h == pytest.approx(16 / 9, rel=0.01)
    assert plan.canvas_w <= 800 and plan.canvas_h <= 600


def test_contain_pads_centered():
    plan = plan_resize(2000, 1000, opts(mode="contain", width=1000, height=1000))
    assert (plan.scaled_w, plan.scaled_h) == (1000, 500)
    assert plan.offset_y == 250 and not plan.crop


@pytest.mark.parametrize(
    "kw",
    [dict(mode="fit"), dict(mode="cover", width=100), dict(mode="contain", height=100), dict(mode="exact")],
)
def test_resize_options_validation(kw):
    with pytest.raises(ValidationError):
        ResizeOptions(**kw)


def test_invalid_background_rejected():
    with pytest.raises(ValidationError):
        ResizeOptions(mode="contain", width=10, height=10, background="blue")


# ---------------------------------------------------------------------- naming
def test_render_name_tokens():
    assert render_name("{name}-{width}w", name="hero", index=3, width=1600, height=900, fmt="webp") == "hero-1600w"
    assert render_name("{index}_{name}_{format}", name="a", index=7, width=1, height=1, fmt="avif") == "7_a_avif"
    assert render_name("bad/name:{name}", name="x", index=1, width=1, height=1, fmt="png") == "bad_name_x"
    assert render_name("", name="fallback", index=1, width=1, height=1, fmt="png") == "fallback"


# --------------------------------------------------------------- process_image
@pytest.mark.parametrize("fmt", ["jpeg", "png", "webp", "avif"])
def test_convert_to_each_format(make, fmt):
    res = process_image(make.photo(300, 200), "in/photo.jpg", BatchSettings(format=fmt))
    assert sniff_format(res.data) == fmt
    assert res.output_path == f"in/photo.{'jpg' if fmt == 'jpeg' else fmt}"
    assert (res.width, res.height) == (300, 200)


def test_original_format_kept(make):
    res = process_image(make.transparent_png(), "logo.png", BatchSettings())
    assert res.format == "png" and res.output_path == "logo.png"


def test_resize_applied(make):
    s = BatchSettings(resize=ResizeOptions(mode="fit", width=320), format="webp")
    res = process_image(make.photo(1280, 960), "a.jpg", s)
    img = make.open_bytes(res.data)
    assert img.size == (320, 240)


def test_contain_transparent_padding_to_png(make):
    s = BatchSettings(resize=ResizeOptions(mode="contain", width=400, height=400, background="transparent"), format="png")
    img = make.open_bytes(process_image(make.photo(400, 200), "a.jpg", s).data).convert("RGBA")
    assert img.size == (400, 400)
    assert img.getpixel((200, 5))[3] == 0  # padding is transparent
    assert img.getpixel((200, 200))[3] == 255


def test_jpeg_from_transparent_warns(make):
    res = process_image(make.transparent_png(), "a.png", BatchSettings(format="jpeg"))
    assert any("Transparency" in w for w in res.warnings)


def test_strip_metadata(make):
    src = make.jpeg_with_exif()
    stripped = make.open_bytes(process_image(src, "a.jpg", BatchSettings(strip_metadata=True)).data)
    kept = make.open_bytes(process_image(src, "a.jpg", BatchSettings(strip_metadata=False)).data)
    assert len(stripped.getexif()) == 0
    assert kept.getexif().get(0x010F) == "TestCam"


def test_target_size(make):
    s = BatchSettings(format="jpeg", target_kb=120, quality=95)
    res = process_image(make.photo(1200, 900), "a.jpg", s)
    assert len(res.data) <= 120 * 1024 and res.target_met


def test_target_size_unreachable_warns(make):
    res = process_image(make.photo(1200, 900), "a.jpg", BatchSettings(format="jpeg", target_kb=1))
    assert not res.target_met and res.warnings


def test_quality_affects_size(make):
    src = make.photo(800, 600)
    low = process_image(src, "a.jpg", BatchSettings(format="webp", quality=30))
    high = process_image(src, "a.jpg", BatchSettings(format="webp", quality=95))
    assert len(low.data) < len(high.data)


def test_rename_pattern(make):
    s = BatchSettings(format="webp", rename_pattern="{name}-{width}w", resize=ResizeOptions(mode="fit", width=100))
    res = process_image(make.photo(400, 200), "folder/My Photo.jpg", s)
    assert res.output_path == "folder/My Photo-100w.webp"


def test_heic_input(make):
    pytest.importorskip("pillow_heif")
    from PIL import Image
    import io

    buf = io.BytesIO()
    Image.open(io.BytesIO(make.photo(200, 100))).save(buf, "HEIF")
    res = process_image(buf.getvalue(), "IMG_0001.HEIC", BatchSettings())
    assert res.format == "jpeg" and res.output_path == "IMG_0001.jpg"
