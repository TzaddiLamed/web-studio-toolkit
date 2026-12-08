"""Core helpers: colors, imaging, storage, job runner."""
from __future__ import annotations

import io
import time
import zipfile

import pytest
from PIL import Image

from app.core import imaging, storage
from app.core.colors import is_valid_color, parse_color
from app.core.jobs import JobManager


# ---------------------------------------------------------------------- colors
@pytest.mark.parametrize(
    "value,expected",
    [
        ("#fff", (255, 255, 255, 255)),
        ("#000000", (0, 0, 0, 255)),
        ("1e293b", (30, 41, 59, 255)),
        ("#ff000080", (255, 0, 0, 128)),
        ("#f008", (255, 0, 0, 136)),
        ("transparent", (0, 0, 0, 0)),
    ],
)
def test_parse_color(value, expected):
    assert parse_color(value) == expected


@pytest.mark.parametrize("bad", ["", "red", "#12", "#gggggg", "#1234567"])
def test_parse_color_rejects_invalid(bad):
    assert not is_valid_color(bad)
    with pytest.raises(ValueError):
        parse_color(bad)


# --------------------------------------------------------------------- imaging
def test_load_image_rejects_garbage():
    with pytest.raises(imaging.ImageError):
        imaging.load_image(b"definitely not an image")


def test_load_image_applies_exif_rotation(make):
    # Orientation 6 = rotate 90deg: a 400x200 file should load as 200x400.
    loaded = imaging.load_image(make.jpeg_with_exif(400, 200, orientation=6))
    assert loaded.image.size == (200, 400)
    assert loaded.exif is not None


@pytest.mark.parametrize("fmt", ["jpeg", "png", "webp", "avif"])
def test_encode_writes_real_format(make, fmt):
    img = make.open_bytes(make.photo(120, 80)).convert("RGB")
    data = imaging.encode(img, fmt, 80)
    assert imaging.sniff_format(data) == fmt


def test_encode_jpeg_flattens_transparency(make):
    img = make.open_bytes(make.transparent_png()).convert("RGBA")
    out = make.open_bytes(imaging.encode(img, "jpeg", 90, background="#ff0000"))
    assert out.mode == "RGB"
    r, g, b = out.getpixel((2, 2))  # a formerly transparent corner
    assert r > 200 and g < 60 and b < 60


def test_png_palette_reduction_shrinks_file(make):
    img = make.open_bytes(make.photo(300, 300, "PNG")).convert("RGB")
    full = imaging.encode(img, "png")
    reduced = imaging.encode(img, "png", png_colors=32)
    assert len(reduced) < len(full)


@pytest.mark.parametrize("fmt", ["jpeg", "webp"])
def test_encode_to_target_respects_size(make, fmt):
    img = make.open_bytes(make.photo(800, 600)).convert("RGB")
    target = 80 * 1024
    res = imaging.encode_to_target(img, fmt, target, max_quality=95)
    assert res.target_met
    assert len(res.data) <= target
    assert res.quality is not None and 10 <= res.quality <= 95


def test_encode_to_target_reports_impossible(make):
    img = make.open_bytes(make.photo(800, 600)).convert("RGB")
    res = imaging.encode_to_target(img, "jpeg", 500)  # 500 bytes: impossible
    assert not res.target_met
    assert res.data  # still returns the smallest attempt


def test_thumbnail_is_small(make):
    data, mime = imaging.thumbnail_bytes(make.photo(2000, 1000), 400)
    img = make.open_bytes(data)
    assert max(img.size) == 400 and mime == "image/jpeg"


def test_original_format_key(make):
    assert imaging.load_image(make.photo(10, 10)).original_format_key() == "jpeg"
    assert imaging.load_image(make.transparent_png()).original_format_key() == "png"
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, "BMP")
    assert imaging.load_image(buf.getvalue()).original_format_key() == "jpeg"  # BMP isn't an output format


# --------------------------------------------------------------------- storage
@pytest.mark.parametrize(
    "raw,expected",
    [
        ("photo.jpg", "photo.jpg"),
        ("shoot/day 1/a.jpg", "shoot/day 1/a.jpg"),
        ("..\\..\\windows\\evil.jpg", "windows/evil.jpg"),
        ("/abs/path/x.png", "abs/path/x.png"),
        ('we<ir>d:na|me?.png', "we_ir_d_na_me_.png"),
        ("", "file"),
    ],
)
def test_safe_relpath(raw, expected):
    assert storage.safe_relpath(raw) == expected


@pytest.mark.parametrize("rel", ["../outside.txt", "a/../../outside.txt", "a/b/../../../x", "/etc/passwd", "C:/Windows/x.txt", "..", "a/" + "../" * 5 + "x"])
def test_resolve_inside_blocks_escape(tmp_path, rel):
    with pytest.raises(ValueError):
        storage.resolve_inside(tmp_path, rel)


def test_resolve_inside_allows_nested_paths(tmp_path):
    assert storage.resolve_inside(tmp_path, "shoot/day 1/IMG.jpg") == tmp_path.resolve() / "shoot" / "day 1" / "IMG.jpg"
    assert storage.resolve_inside(tmp_path, "a/./b/../c.png") == tmp_path.resolve() / "a" / "c.png"
    assert storage.resolve_inside(tmp_path, "") == tmp_path.resolve()


def test_resolve_inside_is_stable_while_folders_are_created_in_parallel(tmp_path):
    """Regression: parallel jobs writing into a new subfolder sometimes got
    "Path escapes the allowed folder" on Windows (resolve() racing mkdir)."""
    from concurrent.futures import ThreadPoolExecutor

    def write(i: int) -> None:
        for n in range(20):
            dest = storage.resolve_inside(tmp_path, f"round{n}/sub/file{i}.txt")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text("x")

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(write, range(8)))  # raises if any call failed
    assert len(list(tmp_path.rglob("*.txt"))) == 160


def test_unique_relpath():
    taken: set[str] = set()
    assert storage.unique_relpath("a/x.webp", taken) == "a/x.webp"
    assert storage.unique_relpath("a/X.webp", taken) == "a/X-1.webp"
    assert storage.unique_relpath("a/x.webp", taken) == "a/x-2.webp"


def test_add_files_keeps_structure_and_appends():
    uid, manifest = storage.add_files(None, [("f/a.jpg", io.BytesIO(b"1")), ("b.jpg", io.BytesIO(b"22"))])
    assert [f.path for f in manifest] == ["f/a.jpg", "b.jpg"]
    uid2, manifest = storage.add_files(uid, [("b.jpg", io.BytesIO(b"333"))])
    assert uid2 == uid
    assert [f.path for f in manifest] == ["f/a.jpg", "b.jpg", "b-1.jpg"]
    assert manifest[2].size == 3


def test_zip_dir(tmp_path):
    (tmp_path / "src" / "sub").mkdir(parents=True)
    (tmp_path / "src" / "sub" / "a.txt").write_text("hi")
    z = storage.zip_dir(tmp_path / "src", tmp_path / "out.zip", {"README.txt": "x"})
    with zipfile.ZipFile(z) as zf:
        assert sorted(zf.namelist()) == ["README.txt", "sub/a.txt"]


def test_cleanup_old_removes_only_expired():
    uid, _ = storage.add_files(None, [("a.jpg", io.BytesIO(b"1"))])
    storage.cleanup_old(max_age_hours=1)
    assert storage.upload_dir(uid).exists()  # brand new: kept
    removed = storage.cleanup_old(max_age_hours=-1)  # everything is "old"
    assert removed >= 1
    assert not storage.upload_dir(uid).exists()


# ------------------------------------------------------------------------ jobs
def test_job_manager_runs_items_and_isolates_errors():
    mgr = JobManager(item_workers=3)
    job = mgr.create("test-tool")

    def fn(x: int) -> dict:
        if x == 2:
            raise ValueError("boom")
        time.sleep(0.01)
        return {"value": x * 10}

    def run(j):
        mgr.map_items(j, [0, 1, 2, 3], fn)
        j.summary = {"n": 4}

    mgr.start(job, run)
    done = mgr.wait(job.id, 10)
    assert done.status == "done"
    assert done.total == 4 and done.completed == 4
    assert [r.get("value") for r in done.results] == [0, 10, None, 30]  # order preserved
    assert done.results[2] == {"status": "error", "error": "boom", "index": 2}
    assert done.succeeded == 3 and done.failed == 1


def test_job_manager_reports_fatal_errors():
    mgr = JobManager()
    job = mgr.create("test-tool")

    def run(_):
        raise RuntimeError("whole job failed")

    mgr.start(job, run)
    done = mgr.wait(job.id, 10)
    assert done.status == "error" and "whole job failed" in done.error
