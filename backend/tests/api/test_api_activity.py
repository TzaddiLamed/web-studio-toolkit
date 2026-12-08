"""The project's activity log, and jobs that survive an app restart."""
from __future__ import annotations

from datetime import timedelta

from app.core import activity
from app.core.config import settings
from app.core.jobs import jobs
from tests.conftest import photo


def _project(client, name="Log Client") -> int:
    return client.post("/api/projects", json={"name": name}).json()["id"]


def _log(client, pid, **params):
    q = "&".join(f"{k}={v}" for k, v in params.items())
    return client.get(f"/api/activity?project={pid}{'&' + q if q else ''}").json()


def _titles(client, pid, **params):
    return [i.get("title") for i in _log(client, pid, **params)["items"] if i["kind"] != "job"]


H = lambda pid: {"X-Studio-Project": str(pid)}  # noqa: E731 - the active project, as the frontend sends it


def test_project_actions_are_logged_newest_first(client):
    pid = _project(client, "Acme")
    client.patch(f"/api/projects/{pid}", json={"name": "Acme Inc"})
    client.patch(f"/api/projects/{pid}", json={"archived": True})
    client.patch(f"/api/projects/{pid}", json={"archived": True})  # no change: not logged again
    client.patch(f"/api/projects/{pid}", json={"archived": False})
    assert _titles(client, pid) == [
        "Restored the project “Acme Inc”",
        "Archived the project “Acme Inc”",
        "Renamed the project “Acme” to “Acme Inc”",
        "Created the project “Acme”",
    ]


def test_document_actions_and_autosaves_are_merged(client):
    pid = _project(client)
    doc = client.post("/api/documents", json={"kind": "sitemap", "name": "Main site", "project_id": pid, "data": {}}).json()
    for n in range(5):  # autosaves
        client.patch(f"/api/documents/{doc['id']}", json={"data": {"v": n}})
    client.patch(f"/api/documents/{doc['id']}", json={"name": "Main website"})
    copy = client.post(f"/api/documents/{doc['id']}/duplicate").json()
    client.delete(f"/api/documents/{copy['id']}")
    items = [i for i in _log(client, pid)["items"] if i["kind"] == "document"]
    assert [i["title"] for i in items] == [
        "Deleted the sitemap “Main website (copy)”",
        "Duplicated the sitemap “Main website” as “Main website (copy)”",
        "Renamed the sitemap “Main site” to “Main website”",
        "Edited the sitemap “Main site”",
        "Created the sitemap “Main site”",
    ]
    edited = next(i for i in items if i["action"] == "edited")
    assert edited["count"] == 5 and edited["ref_kind"] == "sitemap" and edited["ref_id"] == str(doc["id"])


def test_edits_more_than_30_minutes_apart_are_separate_entries(client, monkeypatch):
    pid = _project(client)
    doc = client.post("/api/documents", json={"kind": "wireframe", "name": "Home", "project_id": pid, "data": {}}).json()
    client.patch(f"/api/documents/{doc['id']}", json={"data": {"v": 1}})
    monkeypatch.setattr(activity, "COALESCE_WINDOW", timedelta(seconds=-1))  # "a long time later"
    client.patch(f"/api/documents/{doc['id']}", json={"data": {"v": 2}})
    assert _titles(client, pid).count("Edited the wireframe “Home”") == 2


def test_wireframe_tree_moves_are_logged_but_reordering_is_not(client):
    pid = _project(client)
    folder = client.post("/api/documents", json={"kind": "wireframe-folder", "name": "Pages", "project_id": pid, "data": {}}).json()
    wf = client.post("/api/documents", json={"kind": "wireframe", "name": "About", "project_id": pid, "data": {}}).json()
    client.patch(f"/api/documents/{wf['id']}", json={"move_parent": True, "parent_id": folder["id"]})
    client.patch(f"/api/documents/{wf['id']}", json={"sort_order": 0.5})  # reorder only
    titles = _titles(client, pid)
    assert titles[0] == "Moved the wireframe “About” into “Pages”"
    assert "Created the folder “Pages”" in titles
    assert sum("Moved" in t for t in titles) == 1


def test_moving_a_document_to_another_project_is_logged_in_both(client):
    a, b = _project(client, "From"), _project(client, "To")
    doc = client.post("/api/documents", json={"kind": "style-guide", "name": "Brand", "project_id": a, "data": {}}).json()
    client.patch(f"/api/documents/{doc['id']}", json={"move_project": True, "project_id": b})
    assert _titles(client, a)[0] == "Moved the style guide “Brand” to another project"
    assert _titles(client, b)[0] == "Moved the style guide “Brand” here from another project"


def test_presets_are_logged_in_the_active_project(client):
    pid = _project(client)
    p = client.post("/api/presets", json={"tool": "watermark", "name": "Proof", "settings": {}, "project_id": pid}).json()
    client.patch(f"/api/presets/{p['id']}", json={"pinned": True}, headers=H(pid))
    client.patch(f"/api/presets/{p['id']}", json={"settings": {"opacity": 50}}, headers=H(pid))
    client.delete(f"/api/presets/{p['id']}", headers=H(pid))
    assert _titles(client, pid, kind="preset") == [
        "Deleted the preset “Proof”",
        "Updated the preset “Proof” with new settings",
        "Pinned the preset “Proof”",
        "Saved the preset “Proof”",
    ]


def test_browser_events_go_to_the_active_project(client):
    pid = _project(client)
    r = client.post("/api/activity", json={"title": "Downloaded the handoff kit “Acme handoff.zip”", "ref_kind": "handoff-kit"}, headers=H(pid))
    assert r.status_code == 201
    assert _titles(client, pid, kind="export") == ["Downloaded the handoff kit “Acme handoff.zip”"]
    assert client.post("/api/activity", json={"title": ""}).status_code == 422


def test_jobs_are_merged_into_the_log_with_file_availability(client, upload, wait_job):
    pid = _project(client)
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": upload([("a.jpg", photo(40, 30))]), "project_id": pid}).json()
    wait_job(job["id"])
    client.post("/api/documents", json={"kind": "sitemap", "name": "After", "project_id": pid, "data": {}})
    items = _log(client, pid)["items"]
    assert [i["kind"] for i in items[:2]] == ["document", "job"]
    j = items[1]
    assert j["job_id"] == job["id"] and j["tool"] == "batch-optimizer" and j["action"] == "done"
    assert (j["total"], j["succeeded"], j["failed"]) == (1, 1, 0) and j["files_available"] is True
    assert [i["kind"] for i in _log(client, pid, kind="job")["items"]] == ["job"]
    assert all(i["kind"] == "document" for i in _log(client, pid, kind="document")["items"])


def test_pagination_with_next_before(client):
    pid = _project(client)
    for n in range(7):
        client.post("/api/documents", json={"kind": "sitemap", "name": f"S{n}", "project_id": pid, "data": {}})
    seen, before = [], None
    while True:
        page = client.get("/api/activity", params={"project": pid, "limit": 3, **({"before": before} if before else {})}).json()
        seen += [i["title"] for i in page["items"]]
        before = page["next_before"]
        if not before:
            break
    assert len(seen) == 8 and len(set(seen)) == 8  # 7 sitemaps + "Created the project"
    assert seen[-1].startswith("Created the project")


def test_projects_keep_separate_logs_and_deleting_a_project_removes_its_log_and_job_files(client, upload, wait_job):
    a, b = _project(client, "Keep"), _project(client, "Drop")
    client.post("/api/documents", json={"kind": "sitemap", "name": "Mine", "project_id": b, "data": {}})
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": upload([("a.jpg", photo(40, 30))]), "project_id": b}).json()
    wait_job(job["id"])
    assert not any("Mine" in (t or "") for t in _titles(client, a))
    assert (settings.jobs_dir / job["id"] / "job.json").exists()
    client.delete(f"/api/projects/{b}")
    assert _log(client, b)["items"] == []
    assert not (settings.jobs_dir / job["id"]).exists()
    assert client.get(f"/api/jobs/{job['id']}").status_code == 404


def test_finished_jobs_reopen_after_a_restart_but_do_not_count_as_this_session(client, upload, wait_job):
    job = client.post("/api/tools/batch-optimizer", json={"upload_id": upload([("a.jpg", photo(40, 30))])}).json()
    done = wait_job(job["id"])
    # simulate a restart: the in-memory session forgets it
    jobs._jobs.pop(job["id"])
    jobs._restored.pop(job["id"], None)
    again = client.get(f"/api/jobs/{job['id']}").json()
    assert again["status"] == "done" and again["results"] == done["results"] and again["download_url"]
    assert client.get(again["download_url"]).content[:2] == b"PK"
    path = again["results"][0]["output_path"]
    assert client.get(f"/api/jobs/{job['id']}/files/{path}").status_code == 200
    assert job["id"] not in [j["id"] for j in client.get("/api/jobs?limit=500").json()]  # not "this session"


def test_unknown_or_malformed_job_ids_are_404(client):
    assert client.get("/api/jobs/abcdef123456").status_code == 404
    assert client.get("/api/jobs/..%2F..%2Fetc").status_code == 404


def test_a_failing_log_never_breaks_the_action(client, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("disk full")

    monkeypatch.setattr(activity, "_write", boom)
    r = client.post("/api/projects", json={"name": "Still works"})
    assert r.status_code == 201
