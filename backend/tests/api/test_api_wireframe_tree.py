"""Wireframe folders and subpages: parent_id / sort_order on documents."""
from __future__ import annotations

import sqlite3
from datetime import datetime

from sqlalchemy import create_engine, inspect

from app.core import db


def _project(client, name="Tree Client") -> int:
    return client.post("/api/projects", json={"name": name}).json()["id"]


def _make(client, pid, name, kind="wireframe", parent=None, **extra):
    r = client.post("/api/documents", json={"kind": kind, "name": name, "project_id": pid, "parent_id": parent, "data": extra.pop("data", {}), **extra})
    assert r.status_code == 201, r.text
    return r.json()


def _tree(client, pid):
    """{id: (parent_id, sort_order, name)} for wireframes + folders of a project."""
    out = {}
    for kind in ("wireframe", "wireframe-folder"):
        for d in client.get(f"/api/documents?kind={kind}&project={pid}").json():
            out[d["id"]] = (d["parent_id"], d["sort_order"], d["name"])
    return out


def _children(client, pid, parent):
    t = _tree(client, pid)
    return [name for _, (p, _, name) in sorted(((i, v) for i, v in t.items() if v[0] == parent), key=lambda x: x[1][1])]


def test_new_items_go_to_the_end_of_their_folder(client):
    pid = _project(client)
    folder = _make(client, pid, "Marketing site", kind="wireframe-folder", data={"sitemapId": 7})
    a = _make(client, pid, "Home", parent=folder["id"])
    _make(client, pid, "About", parent=folder["id"])
    _make(client, pid, "Team", parent=a["id"])  # subpage of a wireframe
    _make(client, pid, "Loose page")
    assert _children(client, pid, folder["id"]) == ["Home", "About"]
    assert _children(client, pid, a["id"]) == ["Team"]
    assert _children(client, pid, None) == ["Marketing site", "Loose page"]
    # folders come with their (small) data in the list, for the sitemap link
    listed = client.get(f"/api/documents?kind=wireframe-folder&project={pid}").json()
    assert listed[0]["data"] == {"sitemapId": 7}


def test_move_into_folder_and_reorder(client):
    pid = _project(client)
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    a, b, c = (_make(client, pid, n) for n in "ABC")
    # move B into the folder
    r = client.patch(f"/api/documents/{b['id']}", json={"move_parent": True, "parent_id": folder["id"]})
    assert r.status_code == 200 and r.json()["parent_id"] == folder["id"]
    assert _children(client, pid, folder["id"]) == ["B"]
    # put C before A at the top level
    client.patch(f"/api/documents/{c['id']}", json={"sort_order": a["sort_order"] - 0.5})
    assert _children(client, pid, None) == ["Folder", "C", "A"]
    # back to top level, at the end
    client.patch(f"/api/documents/{b['id']}", json={"move_parent": True, "parent_id": None})
    assert _children(client, pid, None)[-1] == "B"


def test_moving_does_not_count_as_an_edit(client):
    pid = _project(client)
    folder = _make(client, pid, "F", kind="wireframe-folder")
    w = _make(client, pid, "W")
    moved = client.patch(f"/api/documents/{w['id']}", json={"move_parent": True, "parent_id": folder["id"]}).json()
    when = lambda v: datetime.fromisoformat(v.replace("Z", "+00:00"))
    assert when(moved["updated_at"]) == when(w["updated_at"])


def test_invalid_moves_are_refused_with_clear_messages(client):
    pid = _project(client)
    other = _project(client, "Other Client")
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    inner = _make(client, pid, "Inner", kind="wireframe-folder", parent=folder["id"])
    page = _make(client, pid, "Page", parent=inner["id"])
    sub = _make(client, pid, "Sub", parent=page["id"])
    elsewhere = _make(client, other, "Elsewhere")
    guide = client.post("/api/documents", json={"kind": "style-guide", "name": "G", "project_id": pid, "data": {}}).json()

    def move(doc, parent):
        return client.patch(f"/api/documents/{doc['id']}", json={"move_parent": True, "parent_id": parent})

    r = move(folder, page["id"])
    assert r.status_code == 422 and "folder can only go inside another folder" in r.json()["detail"]
    r = move(folder, inner["id"])
    assert r.status_code == 422 and "inside itself" in r.json()["detail"]
    assert move(page, sub["id"]).status_code == 422  # into its own subpage
    assert move(page, page["id"]).status_code == 422
    r = move(page, elsewhere["id"])
    assert r.status_code == 422 and "same project" in r.json()["detail"]
    assert move(page, 999999).status_code == 422
    assert move(page, guide["id"]).status_code == 422  # style guides aren't containers
    r = client.patch(f"/api/documents/{guide['id']}", json={"move_parent": True, "parent_id": folder["id"]})
    assert r.status_code == 422 and "Only wireframes" in r.json()["detail"]
    # nothing changed
    assert _tree(client, pid)[page["id"]][0] == inner["id"]


def test_deleting_a_folder_keeps_its_contents_in_its_place(client):
    pid = _project(client)
    _make(client, pid, "First")
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    _make(client, pid, "Last")
    _make(client, pid, "One", parent=folder["id"])
    _make(client, pid, "Two", parent=folder["id"])
    assert client.delete(f"/api/documents/{folder['id']}").status_code == 204
    assert _children(client, pid, None) == ["First", "One", "Two", "Last"]


def test_deleting_a_page_lifts_its_subpages(client):
    pid = _project(client)
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    page = _make(client, pid, "About", parent=folder["id"])
    _make(client, pid, "Team", parent=page["id"])
    client.delete(f"/api/documents/{page['id']}")
    assert _children(client, pid, folder["id"]) == ["Team"]


def test_duplicate_lands_right_after_the_original(client):
    pid = _project(client)
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    a = _make(client, pid, "A", parent=folder["id"])
    _make(client, pid, "B", parent=folder["id"])
    r = client.post(f"/api/documents/{a['id']}/duplicate")
    assert r.status_code == 201 and r.json()["parent_id"] == folder["id"]
    assert _children(client, pid, folder["id"]) == ["A", "A (copy)", "B"]


def test_moving_to_another_project_leaves_the_tree(client):
    pid = _project(client)
    other = _project(client, "Moved To")
    folder = _make(client, pid, "Folder", kind="wireframe-folder")
    page = _make(client, pid, "Page", parent=folder["id"])
    _make(client, pid, "Sub", parent=page["id"])
    r = client.patch(f"/api/documents/{page['id']}", json={"move_project": True, "project_id": other})
    assert r.json()["parent_id"] is None and r.json()["project_id"] == other
    assert _children(client, pid, folder["id"]) == ["Sub"]  # its subpage stayed in the old project


def test_create_validates_parent(client):
    pid = _project(client)
    page = _make(client, pid, "Page")
    r = client.post("/api/documents", json={"kind": "wireframe-folder", "name": "F", "project_id": pid, "parent_id": page["id"], "data": {}})
    assert r.status_code == 422
    r = client.post("/api/documents", json={"kind": "sitemap", "name": "S", "project_id": pid, "parent_id": page["id"], "data": {}})
    assert r.status_code == 422


def test_old_documents_without_sort_order_keep_creation_order(client):
    pid = _project(client)
    a = _make(client, pid, "Old A", sort_order=None)
    with db.engine.begin() as c:
        c.exec_driver_sql("UPDATE document SET sort_order = NULL WHERE id = ?", (a["id"],))
    listed = {d["id"]: d for d in client.get(f"/api/documents?kind=wireframe&project={pid}").json()}
    assert listed[a["id"]]["sort_order"] == float(a["id"])


def test_migration_adds_hierarchy_columns_to_old_documents_table(tmp_path):
    path = tmp_path / "old.db"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE document (id INTEGER PRIMARY KEY, kind VARCHAR(40), name VARCHAR(200), project_id INTEGER, data JSON, created_at DATETIME, updated_at DATETIME)")
    con.execute("INSERT INTO document (kind, name, data) VALUES ('wireframe', 'Legacy', '{}')")
    con.commit()
    con.close()
    eng = create_engine(f"sqlite:///{path}")
    assert db._migrate(eng) == ["document.parent_id", "document.sort_order"]
    assert {"parent_id", "sort_order"} <= {c["name"] for c in inspect(eng).get_columns("document")}
    assert db._migrate(eng) == []
    eng.dispose()
