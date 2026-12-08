"""Shared test fixtures.

Test images are generated in code (no binary files in the repo), and the app
writes to a throwaway data folder so tests never touch your real data/.
"""
from __future__ import annotations

import io
import os
import tempfile
import time

# Must be set BEFORE the app is imported.
_TMP = tempfile.mkdtemp(prefix="studio-test-")
os.environ["STUDIO_DATA_DIR"] = _TMP

import pytest  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

# ----------------------------------------------------------------- image makers


def photo(w: int = 640, h: int = 480, fmt: str = "JPEG", **save_kwargs) -> bytes:
    """A noisy gradient: compresses like a real photo (not trivially small)."""
    base = Image.linear_gradient("L").resize((w, h)).convert("RGB")
    noise = Image.effect_noise((w, h), 60).convert("RGB")
    img = Image.blend(base, noise, 0.35)
    ImageDraw.Draw(img).ellipse((w * 0.3, h * 0.3, w * 0.6, h * 0.7), fill=(200, 40, 40))
    buf = io.BytesIO()
    if fmt == "PNG" and "transparent" in save_kwargs:
        save_kwargs.pop("transparent")
        img = img.convert("RGBA")
    img.save(buf, fmt, **save_kwargs)
    return buf.getvalue()


def transparent_png(w: int = 300, h: int = 200) -> bytes:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).rectangle((w // 4, h // 4, 3 * w // 4, 3 * h // 4), fill=(30, 90, 200, 255))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def jpeg_with_exif(w: int = 400, h: int = 200, orientation: int = 1) -> bytes:
    img = Image.open(io.BytesIO(photo(w, h)))
    exif = Image.Exif()
    exif[0x0112] = orientation  # Orientation
    exif[0x010F] = "TestCam"  # Make
    exif[0x8825] = {1: "N", 2: (51.0, 30.0, 0.0)}  # GPS IFD
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def busy_right_image(w: int = 1600, h: int = 600) -> bytes:
    """Flat on the left, lots of detail on the right (for smart-crop tests)."""
    img = Image.new("RGB", (w, h), (128, 128, 128))
    d = ImageDraw.Draw(img)
    for x in range(int(w * 0.7), w, 12):
        for y in range(0, h, 12):
            if (x // 12 + y // 12) % 2:
                d.rectangle((x, y, x + 11, y + 11), fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def logo_on_white(w: int = 400, h: int = 200, color=(220, 30, 30), white_inside: bool = False) -> bytes:
    """A flat logo on a white background (anti-aliased edges), like most client logos."""
    scale = 4  # draw big then downscale = anti-aliased edges
    img = Image.new("RGB", (w * scale, h * scale), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((w * scale // 4, h * scale // 4, 3 * w * scale // 4, 3 * h * scale // 4), 40, fill=color)
    if white_inside:  # white element enclosed by the colored shape (e.g. text on a badge)
        d.ellipse((w * scale // 2 - 60, h * scale // 2 - 60, w * scale // 2 + 60, h * scale // 2 + 60), fill=(255, 255, 255))
    img = img.resize((w, h), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def svg_logo(fill: str = "#ff0000", w: int = 200, h: int = 100, extra: str = "", pad: int = 20) -> bytes:
    """A simple SVG: a colored rect with empty space around it, plus an optional extra element."""
    return (
        f'<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" '
        f'width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n'
        f"  <!-- editor comment -->\n"
        f'  <metadata><foo>bar</foo></metadata>\n'
        f'  <rect x="{pad}" y="{pad}" width="{w - 2 * pad}" height="{h - 2 * pad}" fill="{fill}" inkscape:label="box"/>\n'
        f'  <circle cx="{w // 2}" cy="{h // 2}" r="10" style="fill:#00FF00;stroke:rgb(0,0,255);stroke-width:2.000000"/>\n'
        f"  {extra}\n"
        f"</svg>\n"
    ).encode()


def make_font(chars: str = "ABCabc0123 .,!?", family: str = "Test Sans", style: str = "Regular") -> bytes:
    """Build a small real TTF with a square glyph per character (fontTools FontBuilder)."""
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.ttGlyphPen import TTGlyphPen

    def square() -> object:
        pen = TTGlyphPen(None)
        pen.moveTo((100, 0))
        pen.lineTo((100, 700))
        pen.lineTo((500, 700))
        pen.lineTo((500, 0))
        pen.closePath()
        return pen.glyph()

    names = [".notdef"] + [f"uni{ord(c):04X}" for c in chars]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap({ord(c): f"uni{ord(c):04X}" for c in chars})
    fb.setupGlyf({n: square() for n in names})
    fb.setupHorizontalMetrics({n: (600, 100) for n in names})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": family, "styleName": style})
    fb.setupOS2(usWeightClass=700 if "Bold" in style else 400, fsSelection=0x01 if "Italic" in style else 0x40)
    fb.setupPost()
    buf = io.BytesIO()
    fb.font.save(buf)
    return buf.getvalue()


def open_bytes(data: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(data))
    img.load()
    return img


@pytest.fixture()
def make():
    """Access the image makers inside tests: make.photo(...), make.transparent_png()..."""

    class Makers:
        pass

    m = Makers()
    for fn in (photo, transparent_png, jpeg_with_exif, busy_right_image, open_bytes, logo_on_white, svg_logo, make_font):
        setattr(m, fn.__name__, staticmethod(fn))
    return m


# ------------------------------------------------------------------- API client


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def upload(client):
    """upload([(path, bytes), ...]) -> upload_id"""

    def _upload(files: list[tuple[str, bytes]], upload_id: str | None = None) -> str:
        multipart = [("files", (p.split("/")[-1], data, "application/octet-stream")) for p, data in files]
        form = {"paths": [p for p, _ in files]}
        if upload_id:
            form["upload_id"] = upload_id
        r = client.post("/api/uploads", files=multipart, data=form)
        assert r.status_code == 200, r.text
        return r.json()["upload_id"]

    return _upload


@pytest.fixture()
def wait_job(client):
    """Poll a job until it finishes; returns the final job JSON."""

    def _wait(job_id: str, timeout: float = 60) -> dict:
        end = time.time() + timeout
        while time.time() < end:
            data = client.get(f"/api/jobs/{job_id}").json()
            if data["status"] in ("done", "error"):
                return data
            time.sleep(0.05)
        raise TimeoutError(f"job {job_id} did not finish")

    return _wait
