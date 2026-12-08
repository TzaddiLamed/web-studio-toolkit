"""System, uploads, jobs, projects and presets endpoints."""
from __future__ import annotations

from tests.conftest import photo


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert set(body["features"]) == {"webp", "avif", "heic", "svg", "ai_background"}
    assert body["features"]["svg"] is True


def test_fonts(client):
    fonts = client.get("/api/fonts").json()
    assert any(f["id"] == "builtin" for f in fonts)


def test_unknown_api_route_is_404(client):
    assert client.get("/api/nope").status_code == 404


# --------------------------------------------------------------------- uploads
def test_upload_keeps_paths_and_chunks(client, upload):
    uid = upload([("shoot/a.jpg", photo(50, 50)), ("shoot/sub/b.jpg", photo(50, 50))])
    uid2 = upload([("c.jpg", photo(50, 50))], upload_id=uid)
    assert uid2 == uid
    files = client.get(f"/api/uploads/{uid}").json()["files"]
    assert [f["path"] for f in files] == ["shoot/a.jpg", "shoot/sub/b.jpg", "c.jpg"]


def test_upload_rejects_mismatched_paths(client):
    r = client.post(
        "/api/uploads",
        files=[("files", ("a.jpg", b"x")), ("files", ("b.jpg", b"y"))],
        data={"paths": ["only-one.jpg"]},
    )
    assert r.status_code == 400


def test_upload_unknown_id(client):
    r = client.post("/api/uploads", files=[("files", ("a.jpg", b"x"))], data={"upload_id": "000000000000"})
    assert r.status_code == 404
    assert client.get("/api/uploads/not-an-id").status_code == 404


def test_upload_preview(client, upload):
    uid = upload([("big.jpg", photo(1600, 1200))])
    r = client.get(f"/api/uploads/{uid}/preview/0?size=200")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert client.get(f"/api/uploads/{uid}/preview/5").status_code == 404


def test_upload_preview_of_non_image(client, upload):
    uid = upload([("notes.txt", b"hello")])
    assert client.get(f"/api/uploads/{uid}/preview/0").status_code == 415


# ------------------------------------------------------------------------ jobs
def test_job_not_found(client):
    assert client.get("/api/jobs/nope").status_code == 404
    assert client.get("/api/jobs/nope/download").status_code == 404


def test_job_file_path_traversal_blocked(client, upload, wait_job):
    uid = upload([("a.jpg", photo(40, 40))])
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": uid}).json()
    wait_job(job["id"])
    r = client.get(f"/api/jobs/{job['id']}/files/..%2F..%2Fapp.db")
    assert r.status_code in (400, 404)


def test_job_list_and_history(client, upload, wait_job):
    uid = upload([("a.jpg", photo(40, 40))])
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": uid}).json()
    wait_job(job["id"])
    listed = client.get("/api/jobs").json()
    assert any(j["id"] == job["id"] for j in listed)
    assert "results" not in listed[0]
    history = client.get("/api/jobs/history").json()
    assert any(h["id"] == job["id"] and h["status"] == "done" for h in history)


def test_jobs_are_filtered_by_project(client, upload, wait_job):
    a = client.post("/api/projects", json={"name": "Client A"}).json()["id"]
    b = client.post("/api/projects", json={"name": "Client B"}).json()["id"]

    def run(project_id):
        uid = upload([("a.jpg", photo(40, 40))])
        job = client.post("/api/tools/batch-optimizer", json={"upload_id": uid, "project_id": project_id}).json()
        return wait_job(job["id"])["id"]

    job_a, job_b, job_none = run(a), run(b), run(None)

    def ids(query):
        return {j["id"] for j in client.get(f"/api/jobs?limit=100{query}").json()}

    assert job_a in ids(f"&project={a}") and job_b not in ids(f"&project={a}") and job_none not in ids(f"&project={a}")
    assert job_b in ids(f"&project={b}") and job_a not in ids(f"&project={b}")
    assert job_none in ids("&project=none") and job_a not in ids("&project=none")
    assert {job_a, job_b, job_none} <= ids("")  # no filter = everything
    assert client.get("/api/jobs?project=abc").status_code == 422

    history_a = {h["id"] for h in client.get(f"/api/jobs/history?limit=100&project={a}").json()}
    assert job_a in history_a and job_b not in history_a
    history_none = {h["id"] for h in client.get("/api/jobs/history?limit=100&project=none").json()}
    assert job_none in history_none and job_a not in history_none


# -------------------------------------------------------------- projects/presets
def test_project_crud(client):
    p = client.post("/api/projects", json={"name": "  Acme Co  "}).json()
    assert p["name"] == "Acme Co"
    assert client.patch(f"/api/projects/{p['id']}", json={"name": "Acme Inc"}).json()["name"] == "Acme Inc"
    assert any(x["id"] == p["id"] for x in client.get("/api/projects").json())
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
    assert client.delete(f"/api/projects/{p['id']}").status_code == 404
    assert client.post("/api/projects", json={"name": ""}).status_code == 422


def test_preset_crud(client):
    body = {"tool": "batch-optimizer", "name": "Hero WebP", "settings": {"format": "webp", "quality": 80}}
    p = client.post("/api/presets", json=body).json()
    assert p["settings"]["format"] == "webp"
    presets = client.get("/api/presets", params={"tool": "batch-optimizer"}).json()
    assert any(x["id"] == p["id"] for x in presets)
    assert all(x["tool"] == "batch-optimizer" for x in presets)
    updated = client.patch(f"/api/presets/{p['id']}", json={"pinned": True, "name": "Hero"}).json()
    assert updated["pinned"] and updated["name"] == "Hero"
    assert updated["settings"] == body["settings"]
    assert client.delete(f"/api/presets/{p['id']}").status_code == 204
    assert client.patch(f"/api/presets/{p['id']}", json={"pinned": False}).status_code == 404


def test_deleting_project_keeps_presets(client):
    proj = client.post("/api/projects", json={"name": "Temp"}).json()
    preset = client.post(
        "/api/presets", json={"tool": "watermark", "name": "Proof", "settings": {}, "project_id": proj["id"]}
    ).json()
    client.delete(f"/api/projects/{proj['id']}")
    still = [p for p in client.get("/api/presets").json() if p["id"] == preset["id"]]
    assert still and still[0]["project_id"] is None
