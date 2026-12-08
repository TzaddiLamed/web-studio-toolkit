"""Projects: archive / restore, usage counts, and deleting a project for good."""
from __future__ import annotations

import sqlite3

from sqlalchemy import create_engine, inspect

from app.core import db
from app.core.jobs import jobs
from tests.conftest import photo


def _ids(client, archived: str | None = None) -> list[int]:
    url = "/api/projects" + (f"?archived={archived}" if archived else "")
    return [p["id"] for p in client.get(url).json()]


def _new(client, name: str) -> int:
    r = client.post("/api/projects", json={"name": name})
    assert r.status_code == 201
    return r.json()["id"]


def test_archive_hides_project_from_default_list_and_restore_brings_it_back(client):
    pid = _new(client, "Old Client")
    assert pid in _ids(client)

    r = client.patch(f"/api/projects/{pid}", json={"archived": True})
    assert r.status_code == 200 and r.json()["archived"] is True and r.json()["archived_at"]
    assert pid not in _ids(client)  # the picker list
    assert pid in _ids(client, "true")
    assert pid in _ids(client, "all")

    # archiving twice keeps the original date
    first = r.json()["archived_at"]
    assert client.patch(f"/api/projects/{pid}", json={"archived": True}).json()["archived_at"] == first

    r = client.patch(f"/api/projects/{pid}", json={"archived": False})
    assert r.json()["archived"] is False and r.json()["archived_at"] is None
    assert pid in _ids(client) and pid not in _ids(client, "true")


def test_archived_project_keeps_its_work(client):
    pid = _new(client, "Archived But Kept")
    doc = client.post("/api/documents", json={"kind": "sitemap", "name": "Site", "project_id": pid, "data": {}}).json()
    client.patch(f"/api/projects/{pid}", json={"archived": True})
    assert [d["id"] for d in client.get(f"/api/documents?project={pid}").json()] == [doc["id"]]


def test_list_includes_usage_counts(client, upload, wait_job):
    pid = _new(client, "Counted")
    for kind in ("style-guide", "sitemap"):
        client.post("/api/documents", json={"kind": kind, "name": kind, "project_id": pid, "data": {}})
    client.post("/api/presets", json={"tool": "watermark", "name": "Proof", "settings": {}, "project_id": pid})
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": upload([("a.jpg", photo(40, 30))]), "project_id": pid}).json()
    wait_job(job["id"])

    p = next(x for x in client.get("/api/projects").json() if x["id"] == pid)
    assert (p["documents"], p["jobs"], p["presets"]) == (2, 1, 1)
    assert p["archived"] is False


def test_list_is_sorted_by_name_ignoring_case(client):
    for name in ("zeta sort", "Alpha sort", "beta sort"):
        _new(client, name)
    names = [p["name"] for p in client.get("/api/projects").json() if p["name"].endswith(" sort")]
    assert names == ["Alpha sort", "beta sort", "zeta sort"]


def test_rename_and_validation(client):
    pid = _new(client, "Typo Clinet")
    assert client.patch(f"/api/projects/{pid}", json={"name": "  Typo Client "}).json()["name"] == "Typo Client"
    assert client.patch(f"/api/projects/{pid}", json={"name": "   "}).status_code == 422
    assert client.patch(f"/api/projects/{pid}", json={"name": ""}).status_code == 422
    assert client.patch("/api/projects/999999", json={"archived": True}).status_code == 404
    assert client.get("/api/projects?archived=maybe").status_code == 422


def test_delete_removes_documents_and_job_history_but_keeps_presets(client, upload, wait_job):
    pid = _new(client, "Delete Me")
    other = _new(client, "Keep Me")
    doc = client.post("/api/documents", json={"kind": "style-guide", "name": "Brand", "project_id": pid, "data": {}}).json()
    kept_doc = client.post("/api/documents", json={"kind": "style-guide", "name": "Brand", "project_id": other, "data": {}}).json()
    preset = client.post("/api/presets", json={"tool": "watermark", "name": "Mine", "settings": {}, "project_id": pid}).json()
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": upload([("a.jpg", photo(40, 30))]), "project_id": pid}).json()
    wait_job(job["id"])

    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert pid not in _ids(client, "all")
    assert client.get(f"/api/documents/{doc['id']}").status_code == 404
    assert client.get(f"/api/documents/{kept_doc['id']}").status_code == 200  # other projects untouched
    assert client.get(f"/api/jobs/history?limit=500&project={pid}").json() == []
    assert client.get(f"/api/jobs?limit=500&project={pid}").json() == []  # also gone from memory
    presets = {p["id"]: p for p in client.get("/api/presets?tool=watermark").json()}
    assert presets[preset["id"]]["project_id"] is None  # kept, unlinked
    assert client.delete(f"/api/projects/{pid}").status_code == 404


def test_delete_also_works_for_archived_projects(client):
    pid = _new(client, "Archived Then Deleted")
    client.patch(f"/api/projects/{pid}", json={"archived": True})
    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert pid not in _ids(client, "all")


def test_cannot_delete_while_a_job_is_running(client, monkeypatch):
    pid = _new(client, "Busy")
    monkeypatch.setattr(jobs, "has_unfinished", lambda project_id: project_id == pid)
    r = client.delete(f"/api/projects/{pid}")
    assert r.status_code == 409 and "still running" in r.json()["detail"]
    assert pid in _ids(client)


def test_migration_adds_archived_at_to_an_old_database(tmp_path):
    path = tmp_path / "old.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE project (id INTEGER PRIMARY KEY, name VARCHAR(120) NOT NULL, created_at DATETIME NOT NULL)")
    con.execute("INSERT INTO project (name, created_at) VALUES ('Legacy', '2026-01-01 00:00:00')")
    con.commit()
    con.close()

    eng = create_engine(f"sqlite:///{path}")
    assert db._migrate(eng) == ["project.archived_at"]
    assert "archived_at" in {c["name"] for c in inspect(eng).get_columns("project")}
    assert db._migrate(eng) == []  # running again is a no-op
    with eng.connect() as c:
        assert c.exec_driver_sql("SELECT name, archived_at FROM project").all() == [("Legacy", None)]
    eng.dispose()
