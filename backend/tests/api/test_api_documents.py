"""Documents (style guides, sitemaps, wireframes) and export helpers."""
from __future__ import annotations

import base64
import io
import zipfile

from PIL import Image

from tests.conftest import photo


def test_document_lifecycle(client):
    proj = client.post("/api/projects", json={"name": "Docs Client"}).json()["id"]
    r = client.post("/api/documents", json={"kind": "style-guide", "name": " Brand ", "project_id": proj, "data": {"colors": [1]}})
    assert r.status_code == 201
    doc = r.json()
    assert doc["name"] == "Brand" and doc["data"] == {"colors": [1]}

    listed = client.get(f"/api/documents?kind=style-guide&project={proj}").json()
    assert [d["id"] for d in listed] == [doc["id"]] and "data" not in listed[0]
    assert client.get("/api/documents?kind=sitemap&project=" + str(proj)).json() == []

    saved = client.patch(f"/api/documents/{doc['id']}", json={"data": {"colors": [1, 2]}, "name": "Brand v2"}).json()
    assert saved["name"] == "Brand v2" and saved["updated_at"] >= doc["updated_at"]
    assert client.get(f"/api/documents/{doc['id']}").json()["data"] == {"colors": [1, 2]}

    dup = client.post(f"/api/documents/{doc['id']}/duplicate").json()
    assert dup["name"] == "Brand v2 (copy)" and dup["project_id"] == proj
    assert client.get(f"/api/documents/{dup['id']}").json()["data"] == {"colors": [1, 2]}

    moved = client.patch(f"/api/documents/{dup['id']}", json={"project_id": None, "move_project": True}).json()
    assert moved["project_id"] is None
    assert any(d["id"] == dup["id"] for d in client.get("/api/documents?project=none").json())

    assert client.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert client.get(f"/api/documents/{doc['id']}").status_code == 404


def test_document_validation(client):
    assert client.post("/api/documents", json={"kind": "nope", "name": "x"}).status_code == 422
    assert client.post("/api/documents", json={"kind": "sitemap", "name": ""}).status_code == 422
    assert client.get("/api/documents?project=abc").status_code == 422
    assert client.patch("/api/documents/999999", json={"name": "x"}).status_code == 404
    huge = {"blob": "x" * 5_100_000}
    assert client.post("/api/documents", json={"kind": "sitemap", "name": "big", "data": huge}).status_code == 413


def test_list_is_newest_first(client):
    a = client.post("/api/documents", json={"kind": "wireframe", "name": "A"}).json()["id"]
    b = client.post("/api/documents", json={"kind": "wireframe", "name": "B"}).json()["id"]
    client.patch(f"/api/documents/{a}", json={"name": "A2"})
    ids = [d["id"] for d in client.get("/api/documents?kind=wireframe").json()]
    assert ids.index(a) < ids.index(b)


def test_export_zip(client):
    png = base64.b64encode(photo(10, 10, "PNG")).decode()
    r = client.post("/api/export/zip", json={
        "name": "Acme style guide",
        "files": {"STYLE_GUIDE.md": "# Hi", "tokens/tokens.json": "{}", "../evil.txt": "x"},
        "binary": {"img/a.png": "data:image/png;base64," + png},
    })
    assert r.status_code == 200 and 'filename="Acme style guide.zip"' in r.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        assert sorted(zf.namelist()) == ["STYLE_GUIDE.md", "evil.txt", "img/a.png", "tokens/tokens.json"]
        assert zf.read("STYLE_GUIDE.md") == b"# Hi"
    assert client.post("/api/export/zip", json={"files": {}}).status_code == 400
    assert client.post("/api/export/zip", json={"binary": {"a.png": "!!notbase64"}}).status_code == 422


def test_export_zip_handoff_kit_layout(client):
    """The Handoff Kit sends nested paths with spaces/parentheses, data-URL
    images and folder-structured assets; all must arrive unchanged."""
    jpg = base64.b64encode(photo(12, 8)).decode()
    png = base64.b64encode(photo(4, 4, "PNG")).decode()
    r = client.post("/api/export/zip", json={
        "name": "Acme: handoff?",
        "files": {
            "README.md": "# Acme handoff\n\n## Notes\n\nCafé ✓",
            "style-guide/Untitled style guide/STYLE_GUIDE.md": "# One",
            "style-guide/Untitled style guide (2)/STYLE_GUIDE.md": "# Two",
            "sitemap/Main site.svg": "<svg/>",
        },
        "binary": {
            "wireframes/Home-preview.jpg": "data:image/jpeg;base64," + jpg,
            "assets/logos/dark/logo.png": png,
        },
    })
    assert r.status_code == 200
    assert 'filename="Acme handoff.zip"' in r.headers["content-disposition"]  # unsafe characters dropped
    with zipfile.ZipFile(io.BytesIO(r.content)) as zf:
        assert zf.testzip() is None
        assert set(zf.namelist()) == {
            "README.md",
            "style-guide/Untitled style guide/STYLE_GUIDE.md",
            "style-guide/Untitled style guide (2)/STYLE_GUIDE.md",
            "sitemap/Main site.svg",
            "wireframes/Home-preview.jpg",
            "assets/logos/dark/logo.png",
        }
        assert zf.read("style-guide/Untitled style guide (2)/STYLE_GUIDE.md") == b"# Two"
        assert zf.read("README.md").decode("utf-8").endswith("Café ✓")
        assert Image.open(io.BytesIO(zf.read("wireframes/Home-preview.jpg"))).size == (12, 8)
        assert zf.read("assets/logos/dark/logo.png")[1:4] == b"PNG"


def test_export_pdf(client):
    pages = [("images", ("p1.png", photo(200, 100, "PNG"))), ("images", ("p2.jpg", photo(100, 200)))]
    r = client.post("/api/export/pdf", files=pages, data={"name": "Wireframes"})
    assert r.status_code == 200 and r.content[:4] == b"%PDF"
    assert r.content.count(b"/Type /Page") - r.content.count(b"/Type /Pages") == 2
    bad = client.post("/api/export/pdf", files=[("images", ("x.png", b"nope"))])
    assert bad.status_code == 415
