"""Responsive Set service: widths, formats, snippet, placeholders."""
from __future__ import annotations

import re

import pytest
from pydantic import ValidationError

from app.core.imaging import sniff_format
from app.tools.responsive_set.schemas import ResponsiveSettings
from app.tools.responsive_set.service import (
    blurhash_string,
    build_picture_snippet,
    effective_widths,
    generate_variants,
    lqip_data_uri,
    slugify,
)


def test_effective_widths_never_upscale():
    assert effective_widths([400, 800, 1200], 2000) == [400, 800, 1200]
    assert effective_widths([400, 800, 1600, 2400], 1000) == [400, 800, 1000]
    assert effective_widths([3000], 500) == [500]


def test_slugify():
    assert slugify("My Hero Image (final)") == "my-hero-image-final"
    assert slugify("***") == "image"


def test_settings_dedupe_and_sort():
    s = ResponsiveSettings(widths=[800, 400, 800], formats=["webp", "webp", "jpeg"])
    assert s.widths == [400, 800]
    assert s.formats == ["webp", "jpeg"]


@pytest.mark.parametrize("bad", [dict(widths=[]), dict(widths=[5]), dict(formats=[]), dict(quality={"webp": 0})])
def test_settings_validation(bad):
    with pytest.raises(ValidationError):
        ResponsiveSettings(**bad)


def test_generate_variants(make):
    s = ResponsiveSettings(widths=[200, 400, 800], formats=["avif", "webp", "jpeg"])
    variants, img = generate_variants(make.photo(600, 300), "Hero Shot.jpg", s)
    # 800 > 600 source -> replaced by 600
    assert sorted({v.width for v in variants}) == [200, 400, 600]
    assert len(variants) == 9
    for v in variants:
        assert sniff_format(v.data) == v.format
        assert v.height == round(300 * v.width / 600)
        assert v.file_name.startswith("hero-shot-")
    assert img.size == (600, 300)


def test_snippet_structure(make):
    s = ResponsiveSettings(widths=[200, 400], formats=["avif", "webp", "jpeg"], url_prefix="/img/", alt='A "quoted" alt')
    variants, img = generate_variants(make.photo(600, 300), "hero.jpg", s)
    html = build_picture_snippet(variants, s, lqip_data_uri(img))
    assert html.startswith("<picture>") and html.endswith("</picture>")
    sources = re.findall(r'<source type="([^"]+)"', html)
    assert sources == ["image/avif", "image/webp"]  # last format is the <img> fallback
    assert 'src="/img/hero-400w.jpg"' in html
    assert "/img/hero-200w.jpg 200w, /img/hero-400w.jpg 400w" in html
    assert 'width="400"' in html and 'height="200"' in html
    assert "&quot;quoted&quot;" in html
    assert 'loading="lazy"' in html
    assert "data:image/webp;base64," in html


def test_lqip_is_tiny(make):
    _, img = generate_variants(make.photo(600, 300), "a.jpg", ResponsiveSettings(widths=[100], formats=["webp"]))
    uri = lqip_data_uri(img)
    assert uri.startswith("data:image/webp;base64,") and len(uri) < 2000


def test_blurhash(make):
    pytest.importorskip("blurhash")
    _, img = generate_variants(make.photo(600, 300), "a.jpg", ResponsiveSettings(widths=[100], formats=["webp"]))
    h = blurhash_string(img)
    assert h and 6 <= len(h) <= 40
