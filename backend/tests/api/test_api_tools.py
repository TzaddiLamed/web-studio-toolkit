"""End-to-end API tests for the Phase 2 image tools."""
from __future__ import annotations

import io
import json
import zipfile

from PIL import Image

from app.core.imaging import sniff_format
from tests.conftest import busy_right_image, photo, transparent_png


def _zip_names(client, job) -> list[str]:
    r = client.get(job["download_url"])
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        return sorted(zf.namelist())


# ------------------------------------------------------------- batch optimizer
def test_batch_folder_to_webp(client, upload, wait_job):
    uid = upload(
        [
            ("shoot/a.jpg", photo(1600, 1200)),
            ("shoot/sub/b.png", transparent_png()),
            ("shoot/broken.jpg", b"not an image"),
        ]
    )
    settings = {"format": "webp", "quality": 75, "resize": {"mode": "fit", "width": 800}}
    r = client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "settings": settings})
    assert r.status_code == 202
    job = wait_job(r.json()["id"])
    assert job["status"] == "done"
    assert job["total"] == 3 and job["succeeded"] == 2 and job["failed"] == 1
    by_path = {res["input_path"]: res for res in job["results"]}
    assert by_path["shoot/broken.jpg"]["status"] == "error"
    a = by_path["shoot/a.jpg"]
    assert a["output_path"] == "shoot/a.webp" and a["width"] == 800 and a["height"] == 600
    assert a["output_bytes"] < a["input_bytes"]
    assert job["summary"]["saved_percent"] > 0
    assert _zip_names(client, job) == ["shoot/a.webp", "shoot/sub/b.webp"]

    single = client.get(f"/api/jobs/{job['id']}/files/shoot/a.webp")
    assert single.status_code == 200 and sniff_format(single.content) == "webp"


def test_batch_same_name_collision(client, upload, wait_job):
    uid = upload([("x.png", transparent_png()), ("x.jpg", photo(100, 100))])
    job = wait_job(client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "settings": {"format": "webp"}}).json()["id"])
    outs = sorted(r["output_path"] for r in job["results"])
    assert outs == ["x-1.webp", "x.webp"]


def test_batch_rerun_same_upload(client, upload, wait_job):
    uid = upload([("a.jpg", photo(400, 300))])
    j1 = wait_job(client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "settings": {"format": "avif"}}).json()["id"])
    j2 = wait_job(client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "settings": {"format": "png"}}).json()["id"])
    assert j1["results"][0]["format"] == "avif" and j2["results"][0]["format"] == "png"


def test_batch_validation_errors(client, upload):
    uid = upload([("a.jpg", photo(40, 40))])
    bad = client.post(
        "/api/tools/batch-optimizer", json={"upload_id": uid, "settings": {"resize": {"mode": "cover", "width": 10}}}
    )
    assert bad.status_code == 422
    assert client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "settings": {"quality": 0}}).status_code == 422
    assert client.post("/api/tools/batch-optimizer", json={"upload_id": "000000000000"}).status_code == 404


# -------------------------------------------------------------- responsive set
def test_responsive_set(client, upload, wait_job):
    uid = upload([("Hero.jpg", photo(1000, 500))])
    settings = {"widths": [400, 800, 1600], "formats": ["webp", "jpeg"], "url_prefix": "/assets/"}
    job = wait_job(client.post("/api/tools/responsive-set", json={"upload_id": uid, "settings": settings}).json()["id"])
    assert job["status"] == "done", job
    res = job["results"][0]
    assert sorted({o["width"] for o in res["outputs"]}) == [400, 800, 1000]
    assert "<picture>" in res["snippet"] and "/assets/hero-400w.webp 400w" in res["snippet"]
    assert res["lqip"].startswith("data:image/webp")
    names = _zip_names(client, job)
    assert "picture.html" in names and "hero-1000w.jpg" in names and len(names) == 7


def test_responsive_multiple_files_get_folders(client, upload, wait_job):
    uid = upload([("one.jpg", photo(500, 250)), ("two.jpg", photo(500, 250))])
    job = wait_job(
        client.post(
            "/api/tools/responsive-set", json={"upload_id": uid, "settings": {"widths": [200], "formats": ["webp"]}}
        ).json()["id"]
    )
    assert _zip_names(client, job) == ["one/one-200w.webp", "one/picture.html", "two/picture.html", "two/two-200w.webp"]


# ---------------------------------------------------------------- social image
def test_social_suggest_crop(client):
    r = client.post(
        "/api/tools/social-image/suggest-crop",
        files={"file": ("a.png", busy_right_image(1600, 600))},
        data={"width": "600", "height": "600"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == {"width": 1600, "height": 600}
    assert body["box"]["width"] == body["box"]["height"] == 600
    assert body["box"]["x"] > 500


def test_social_crop_download(client):
    settings = {"box": {"x": 0, "y": 0, "width": 1200, "height": 630}, "format": "png"}
    r = client.post(
        "/api/tools/social-image/crop",
        files={"file": ("a.jpg", photo(2400, 1600))},
        data={"settings": json.dumps(settings)},
    )
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert "social-1200x630.png" in r.headers["content-disposition"]
    assert Image.open(io.BytesIO(r.content)).size == (1200, 630)
    assert "x-studio-warning" not in r.headers


def test_social_crop_small_image_warns(client):
    r = client.post("/api/tools/social-image/crop", files={"file": ("a.jpg", photo(300, 200))})
    assert r.status_code == 200 and "x-studio-warning" in r.headers


def test_social_crop_bad_inputs(client):
    assert client.post("/api/tools/social-image/crop", files={"file": ("a.jpg", b"nope")}).status_code == 415
    r = client.post(
        "/api/tools/social-image/crop", files={"file": ("a.jpg", photo(100, 100))}, data={"settings": "{bad json"}
    )
    assert r.status_code == 422


def test_social_crop_job_is_a_real_job(client, wait_job):
    """Creating the image is a job: it shows in the Jobs list (per project), history, and has a result + ZIP."""
    proj = client.post("/api/projects", json={"name": "Social Client"}).json()["id"]
    settings = {"width": 1200, "height": 630, "format": "webp"}
    r = client.post(
        "/api/tools/social-image/crop-job",
        files={"file": ("hero.jpg", photo(2400, 1600))},
        data={"settings": json.dumps(settings), "project_id": str(proj)},
    )
    assert r.status_code == 202 and r.json()["tool"] == "social-image" and r.json()["project_id"] == proj
    job = wait_job(r.json()["id"])
    assert job["status"] == "done" and job["succeeded"] == 1
    res = job["results"][0]
    assert res["output_path"] == "social-1200x630.webp" and res["input_path"] == "hero.jpg"
    assert (res["width"], res["height"], res["format"]) == (1200, 630, "webp") and res["warnings"] == []
    out = client.get(f"/api/jobs/{job['id']}/files/{res['output_path']}")
    assert sniff_format(out.content) == "webp" and Image.open(io.BytesIO(out.content)).size == (1200, 630)
    assert res["output_bytes"] == len(out.content)
    assert job["download_url"] and client.get(job["download_url"]).content[:2] == b"PK"
    # counted where the UI looks: this project's jobs and history
    assert job["id"] in [j["id"] for j in client.get(f"/api/jobs?project={proj}").json()]
    assert job["id"] in [h["id"] for h in client.get(f"/api/jobs/history?limit=200&project={proj}").json()]
    assert job["id"] not in [j["id"] for j in client.get("/api/jobs?project=none").json()]


def test_social_crop_job_reports_upscaling_as_a_warning(client, wait_job):
    r = client.post("/api/tools/social-image/crop-job", files={"file": ("small.jpg", photo(300, 200))})
    job = wait_job(r.json()["id"])
    assert job["status"] == "done" and job["project_id"] is None
    assert "enlarged" in job["results"][0]["warnings"][0]


def test_social_template_job(client, wait_job):
    settings = {"title": "Launch day", "format": "png", "width": 1080, "height": 1080}
    r = client.post(
        "/api/tools/social-image/template-job",
        data={"settings": json.dumps(settings)},
        files={"logo": ("logo.png", transparent_png())},
    )
    assert r.status_code == 202
    job = wait_job(r.json()["id"])
    res = job["results"][0]
    assert job["status"] == "done" and res["output_path"] == "social-card-1080x1080.png"
    assert res["input_path"] == "Template: Launch day"
    out = client.get(f"/api/jobs/{job['id']}/files/{res['output_path']}").content
    assert sniff_format(out) == "png" and Image.open(io.BytesIO(out)).size == (1080, 1080)


def test_social_jobs_reject_bad_input_up_front(client):
    assert client.post("/api/tools/social-image/crop-job", files={"file": ("a.jpg", b"nope")}).status_code == 415
    r = client.post("/api/tools/social-image/template-job", files={"logo": ("logo.png", b"nope")})
    assert r.status_code == 415 and "logo" in r.json()["detail"]
    assert client.post("/api/tools/social-image/template-job", data={"settings": "{bad"}).status_code == 422


def test_social_template(client):
    settings = {"title": "Hello world", "background": "image", "format": "jpeg"}
    r = client.post(
        "/api/tools/social-image/template",
        data={"settings": json.dumps(settings)},
        files={"background": ("bg.jpg", photo(800, 600)), "logo": ("logo.png", transparent_png())},
    )
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert Image.open(io.BytesIO(r.content)).size == (1200, 630)


def test_social_template_preview_and_validation(client):
    r = client.post("/api/tools/social-image/template", data={"preview": "true"})
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    bad = client.post("/api/tools/social-image/template", data={"settings": json.dumps({"color1": "red"})})
    assert bad.status_code == 422


# ------------------------------------------------------------------- watermark
def test_watermark_job(client, upload, wait_job):
    uid = upload([("p/a.jpg", photo(600, 400)), ("p/b.png", transparent_png())])
    job = wait_job(
        client.post("/api/tools/watermark", json={"upload_id": uid, "settings": {"text": "DRAFT", "position": "tiled"}}).json()["id"]
    )
    assert job["status"] == "done" and job["succeeded"] == 2
    assert _zip_names(client, job) == ["p/a.jpg", "p/b.png"]


def test_watermark_logo(client, upload, wait_job):
    uid = upload([("a.jpg", photo(600, 400))])
    logo_id = upload([("logo.png", transparent_png())])
    r = client.post(
        "/api/tools/watermark",
        json={"upload_id": uid, "logo_upload_id": logo_id, "settings": {"kind": "logo"}},
    )
    assert r.status_code == 202
    assert wait_job(r.json()["id"])["succeeded"] == 1


def test_watermark_logo_missing(client, upload):
    uid = upload([("a.jpg", photo(60, 40))])
    r = client.post("/api/tools/watermark", json={"upload_id": uid, "settings": {"kind": "logo"}})
    assert r.status_code == 400


def test_watermark_preview(client):
    r = client.post(
        "/api/tools/watermark/preview",
        files={"file": ("a.jpg", photo(2000, 1500))},
        data={"settings": json.dumps({"text": "PROOF"})},
    )
    assert r.status_code == 200
    assert max(Image.open(io.BytesIO(r.content)).size) <= 900
