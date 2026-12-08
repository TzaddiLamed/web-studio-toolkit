"""File storage for uploads and job outputs.

Layout on disk (all under data/, which is git-ignored):

    data/uploads/<upload_id>/files/<relative/path.jpg>
    data/uploads/<upload_id>/manifest.json
    data/jobs/<job_id>/output/<relative/path.webp>
    data/jobs/<job_id>/<tool>-results.zip

Uploads are kept separately from jobs so you can re-run a tool with new
settings on the same files without uploading them again.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import threading
import time
import uuid
import zipfile
from dataclasses import asdict, dataclass
from pathlib import Path, PurePosixPath
from typing import BinaryIO

from .config import settings

_ILLEGAL = re.compile(r'[<>:"|?*\x00-\x1f]')
_lock = threading.Lock()


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def safe_relpath(name: str, fallback: str = "file") -> str:
    """Turn a browser-supplied path (e.g. 'shoot/day 1/IMG_01.jpg') into a safe
    relative POSIX path. Strips drive letters, '..', leading slashes and
    characters Windows does not allow in file names."""
    name = (name or "").replace("\\", "/")
    parts: list[str] = []
    for part in name.split("/"):
        part = _ILLEGAL.sub("_", part).strip().rstrip(".")
        if part in ("", ".", ".."):
            continue
        parts.append(part[:150])
    return "/".join(parts) or fallback


def resolve_inside(base: Path, rel: str) -> Path:
    """Resolve rel under base, refusing anything that escapes base.

    The check is lexical (normalize `..`, then compare), not `target.resolve()`:
    on Windows, resolving a path whose folders another thread is creating at
    that moment can briefly come back in a different form, which made parallel
    jobs fail at random with "Path escapes the allowed folder". Only the base
    (which exists) is resolved.
    """
    base = base.resolve()
    target = Path(os.path.normpath(os.path.join(base, rel)))
    if target != base and base not in target.parents:
        raise ValueError("Path escapes the allowed folder")
    return target


def unique_relpath(rel: str, taken: set[str]) -> str:
    """Return rel, or rel with -1, -2... appended if already taken (case-insensitive)."""
    p = PurePosixPath(rel)
    candidate = rel
    n = 1
    while candidate.lower() in taken:
        candidate = str(p.with_name(f"{p.stem}-{n}{p.suffix}"))
        n += 1
    taken.add(candidate.lower())
    return candidate


# ---------------------------------------------------------------- uploads


@dataclass
class UploadedFile:
    index: int
    path: str  # relative path, as shown to the user
    size: int


def upload_dir(upload_id: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{12}", upload_id or ""):
        raise FileNotFoundError("Unknown upload")
    return settings.uploads_dir / upload_id


def read_manifest(upload_id: str) -> list[UploadedFile]:
    path = upload_dir(upload_id) / "manifest.json"
    if not path.exists():
        raise FileNotFoundError("Unknown upload")
    return [UploadedFile(**f) for f in json.loads(path.read_text("utf-8"))]


def add_files(
    upload_id: str | None, files: list[tuple[str, BinaryIO]]
) -> tuple[str, list[UploadedFile]]:
    """Store (relative_path, stream) pairs. Creates a new upload if upload_id is None."""
    with _lock:
        if upload_id is None:
            upload_id = new_id()
            manifest: list[UploadedFile] = []
        else:
            manifest = read_manifest(upload_id)
        root = upload_dir(upload_id)
        files_dir = root / "files"
        files_dir.mkdir(parents=True, exist_ok=True)
        taken = {f.path.lower() for f in manifest}
        for rel, stream in files:
            rel = unique_relpath(safe_relpath(rel), taken)
            dest = resolve_inside(files_dir, rel)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open("wb") as out:
                shutil.copyfileobj(stream, out)
            manifest.append(UploadedFile(len(manifest), rel, dest.stat().st_size))
        (root / "manifest.json").write_text(
            json.dumps([asdict(f) for f in manifest], indent=1), "utf-8"
        )
    return upload_id, manifest


def upload_file_path(upload_id: str, index: int) -> tuple[UploadedFile, Path]:
    manifest = read_manifest(upload_id)
    if index < 0 or index >= len(manifest):
        raise FileNotFoundError("No such file in upload")
    f = manifest[index]
    return f, resolve_inside(upload_dir(upload_id) / "files", f.path)


# ---------------------------------------------------------------- outputs


def zip_dir(src: Path, zip_path: Path, extra: dict[str, str] | None = None) -> Path:
    """Zip every file in src (keeping folder structure). `extra` adds text files."""
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for file in sorted(src.rglob("*")):
            if file.is_file():
                zf.write(file, file.relative_to(src).as_posix())
        for name, text in (extra or {}).items():
            zf.writestr(name, text)
    return zip_path


def cleanup_old(max_age_hours: float | None = None) -> int:
    """Delete upload and job folders older than the retention window."""
    max_age = (max_age_hours if max_age_hours is not None else settings.retention_hours) * 3600
    cutoff = time.time() - max_age
    removed = 0
    for parent in (settings.uploads_dir, settings.jobs_dir):
        if not parent.exists():
            continue
        for child in parent.iterdir():
            try:
                if child.is_dir() and child.stat().st_mtime < cutoff:
                    shutil.rmtree(child, ignore_errors=True)
                    removed += 1
            except OSError:
                pass
    return removed
