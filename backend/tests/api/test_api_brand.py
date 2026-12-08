"""API tests for the Phase 3 brand tools."""
from __future__ import annotations

import io
import json
import zipfile

from PIL import Image

from app.core.imaging import sniff_format
from tests.conftest import logo_on_white, make_font, photo, svg_logo, transparent_png


def _zip(client, job) -> dict[str, bytes]:
    r = client.get(job["download_url"])
    assert r.status_code == 200
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        return {n: zf.read(n) for n in zf.namelist()}


def test_upload_preview_renders_svg(client, upload):
    uid = upload([("logo.svg", svg_logo())])
    r = client.get(f"/api/uploads/{uid}/preview/0?size=300")
    assert r.status_code == 200 and Image.open(io.BytesIO(r.content)).size == (300, 150)


# ---------------------------------------------------------------- Logo Prep
def test_logo_prep_job(client, upload, wait_job):
    uid = upload([("logos/acme.png", logo_on_white()), ("logos/brand.svg", svg_logo()), ("bad.png", b"nope")])
    r = client.post("/api/tools/logo-prep", json={"upload_id": uid, "settings": {"recolor": "grayscale"}})
    assert r.status_code == 202
    job = wait_job(r.json()["id"])
    assert job["succeeded"] == 2 and job["failed"] == 1
    files = _zip(client, job)
    assert set(files) == {"logos/acme.png", "logos/brand.svg"}
    assert Image.open(io.BytesIO(files["logos/acme.png"])).mode == "RGBA"
    assert sniff_format(files["logos/brand.svg"]) == "svg"


def test_logo_prep_preview(client):
    r = client.post(
        "/api/tools/logo-prep/preview",
        files={"file": ("a.png", logo_on_white())},
        data={"settings": json.dumps({"recolor": "mono", "color": "#ffffff"})},
    )
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert Image.open(io.BytesIO(r.content)).getpixel((0, 0))[3] == 0


def test_logo_prep_preview_warnings_header(client):
    r = client.post(
        "/api/tools/logo-prep/preview",
        files={"file": ("a.jpg", photo(200, 100))},
        data={"settings": json.dumps({"background": "auto"})},
    )
    assert r.status_code == 200 and "single background color" in json.loads(r.headers["x-studio-warning"])[0]


def test_logo_prep_validation(client, upload):
    uid = upload([("a.png", logo_on_white())])
    assert client.post("/api/tools/logo-prep", json={"upload_id": uid, "settings": {"tolerance": 101}}).status_code == 422
    bad = client.post("/api/tools/logo-prep/preview", files={"file": ("a.png", b"xx")})
    assert bad.status_code == 415


# --------------------------------------------------------------- Logo Cloud
def test_logo_cloud_job(client, upload, wait_job):
    uid = upload([("wide.png", logo_on_white(800, 200)), ("square.png", logo_on_white(300, 300)), ("vector.svg", svg_logo())])
    settings = {"base_size": 40, "max_width": 200, "max_height": 60, "url_prefix": "/logos/"}
    job = wait_job(client.post("/api/tools/logo-cloud", json={"upload_id": uid, "settings": settings}).json()["id"])
    assert job["status"] == "done" and job["succeeded"] == 3, job
    for r in job["results"]:
        assert r["display_width"] <= 200 and r["display_height"] <= 60
    snippets = job["extra"]["snippets"]
    assert snippets["html"].count("<img") == 3 and 'src="/logos/wide.png"' in snippets["html"]
    files = _zip(client, job)
    assert {"wide.png", "square.png", "vector.svg", "logo-cloud.html", "logo-cloud.tailwind.html"} == set(files)
    wide = next(r for r in job["results"] if r["input_path"] == "wide.png")
    assert Image.open(io.BytesIO(files["wide.png"])).size == (wide["display_width"] * 2, wide["display_height"] * 2)


# ----------------------------------------------------------------- Favicons
def test_favicons_job(client, upload, wait_job):
    uid = upload([("logo.svg", svg_logo())])
    job = wait_job(client.post("/api/tools/favicons", json={"upload_id": uid, "settings": {"app_name": "Acme"}}).json()["id"])
    assert job["status"] == "done", job
    assert "<link rel=\"manifest\"" in job["extra"]["head"]
    assert json.loads(job["extra"]["manifest"])["name"] == "Acme"
    files = _zip(client, job)
    assert {"favicon.ico", "icon.svg", "apple-touch-icon.png", "site.webmanifest", "head.html"} <= set(files)
    ico = client.get(f"/api/jobs/{job['id']}/files/favicon.ico")
    assert ico.status_code == 200 and ico.content[:4] == b"\x00\x00\x01\x00"


def test_favicons_validation(client, upload):
    uid = upload([("logo.png", transparent_png())])
    r = client.post("/api/tools/favicons", json={"upload_id": uid, "settings": {"theme_color": "nope"}})
    assert r.status_code == 422


# ------------------------------------------------------------------- Colors
def test_colors_extract(client):
    r = client.post("/api/tools/colors/extract", files={"file": ("a.png", transparent_png())}, data={"count": "3"})
    assert r.status_code == 200
    colors = r.json()["colors"]
    assert colors[0]["hex"] == "#1e5ac8" and set(colors[0]) == {"hex", "rgb", "percent"}
    assert client.post("/api/tools/colors/extract", files={"file": ("a.png", b"x")}).status_code == 415
    assert client.post("/api/tools/colors/extract", files={"file": ("a.png", transparent_png())}, data={"count": "99"}).status_code == 422


# ---------------------------------------------------------------- SVG Tools
def test_svg_analyze(client):
    r = client.post("/api/tools/svg-tools/analyze", files={"file": ("a.svg", svg_logo("#ff0000"))})
    assert r.status_code == 200
    body = r.json()
    assert "#ff0000" in body["colors"] and body["viewBox"] == "0.0 0.0 200.0 100.0"
    assert client.post("/api/tools/svg-tools/analyze", files={"file": ("a.png", photo(10, 10))}).status_code == 415
    assert client.post("/api/tools/svg-tools/analyze", files={"file": ("a.svg", b"<svg><x")}).status_code == 415


def test_svg_tools_job(client, upload, wait_job):
    uid = upload([("icons/arrow-left.svg", svg_logo()), ("icons/broken.svg", b"<svg><oops")])
    settings = {"outputs": ["svg", "tsx"], "current_color": True, "component_suffix": "Icon"}
    job = wait_job(client.post("/api/tools/svg-tools", json={"upload_id": uid, "settings": settings}).json()["id"])
    assert job["succeeded"] == 1 and job["failed"] == 1
    ok = next(r for r in job["results"] if r["status"] == "ok")
    assert ok["component_name"] == "ArrowLeftIcon"
    paths = {o["path"] for o in ok["outputs"]}
    assert paths == {"icons/arrow-left.svg", "icons/ArrowLeftIcon.tsx"}
    tsx = next(o for o in ok["outputs"] if o["path"].endswith(".tsx"))["code"]
    assert "currentColor" in tsx and "{...props}" in tsx


def test_svg_tools_bad_color_map(client, upload):
    uid = upload([("a.svg", svg_logo())])
    r = client.post("/api/tools/svg-tools", json={"upload_id": uid, "settings": {"color_map": {"#f00": "notacolor"}}})
    assert r.status_code == 422


# -------------------------------------------------------------------- Fonts
def test_fonts_job(client, upload, wait_job):
    uid = upload([
        ("fonts/Test-Regular.ttf", make_font()),
        ("fonts/Test-Bold.ttf", make_font(style="Bold")),
        ("fonts/notafont.ttf", b"nope"),
    ])
    settings = {"formats": ["woff2", "woff"], "subset": "latin", "url_prefix": "/f/"}
    job = wait_job(client.post("/api/tools/fonts", json={"upload_id": uid, "settings": settings}).json()["id"])
    assert job["succeeded"] == 2 and job["failed"] == 1
    css = job["extra"]["css"]
    assert css.count("@font-face") == 2 and 'url("/f/Test-Bold.woff2")' in css and "font-weight: 700" in css
    files = _zip(client, job)
    assert {"Test-Regular.woff2", "Test-Regular.woff", "Test-Bold.woff2", "Test-Bold.woff", "fonts.css"} == set(files)
    font_file = client.get(f"/api/jobs/{job['id']}/files/Test-Regular.woff2")
    assert font_file.status_code == 200 and font_file.content[:4] == b"wOF2"


def test_fonts_validation(client, upload):
    uid = upload([("a.ttf", make_font())])
    assert client.post("/api/tools/fonts", json={"upload_id": uid, "settings": {"subset": "custom"}}).status_code == 422
    assert client.post("/api/tools/fonts", json={"upload_id": uid, "settings": {"formats": []}}).status_code == 422


def test_logo_prep_preview_reports_transparency(client):
    r = client.post("/api/tools/logo-prep/preview", files={"file": ("a.png", logo_on_white())})
    assert 0.5 < float(r.headers["x-studio-transparent"]) < 0.95
    kept = client.post(
        "/api/tools/logo-prep/preview", files={"file": ("a.png", logo_on_white())},
        data={"settings": json.dumps({"background": "keep", "trim": False})},
    )
    assert float(kept.headers["x-studio-transparent"]) == 0


def test_logo_cloud_live_preview(client, upload):
    uid = upload([("wide.png", logo_on_white(800, 200)), ("vector.svg", svg_logo()), ("bad.png", b"nope")])
    body = {"upload_id": uid, "settings": {"base_size": 40, "max_width": 200, "max_height": 60, "recolor": "tint", "color": "#c9a227"}}
    r = client.post("/api/tools/logo-cloud/preview", json=body)
    assert r.status_code == 200
    data = r.json()
    assert len(data["logos"]) == 2 and data["errors"][0]["input_path"] == "bad.png"
    srcs = {lg["input_path"]: lg["src"] for lg in data["logos"]}
    assert srcs["wide.png"].startswith("data:image/png;base64,")
    assert srcs["vector.svg"].startswith("data:image/svg+xml;base64,")
    assert data["snippets"]["html"].count("<img") == 2
    # changing only sizing updates sizes instantly (uses the cache)
    bigger = client.post("/api/tools/logo-cloud/preview", json={**body, "settings": {**body["settings"], "base_size": 56}}).json()
    w1 = next(lg for lg in data["logos"] if lg["input_path"] == "wide.png")["display_width"]
    w2 = next(lg for lg in bigger["logos"] if lg["input_path"] == "wide.png")["display_width"]
    assert w2 > w1


def test_logo_cloud_cache_reuses_prepared_logos(client, upload, monkeypatch):
    from app.tools.logo_cloud import service

    calls = []
    real = service.measure_logo
    monkeypatch.setattr(service, "measure_logo", lambda *a, **k: calls.append(1) or real(*a, **k))
    uid = upload([("a.png", logo_on_white())])
    body = {"upload_id": uid, "settings": {"base_size": 40}}
    client.post("/api/tools/logo-cloud/preview", json=body)
    client.post("/api/tools/logo-cloud/preview", json={**body, "settings": {"base_size": 60, "gap": 10}})
    assert len(calls) == 1  # sizing-only change: no re-processing
    client.post("/api/tools/logo-cloud/preview", json={**body, "settings": {"recolor": "invert"}})
    assert len(calls) == 2  # look change: processed again
