"""Uploads: files are uploaded once, then any tool can process them by upload_id.

Big folders are sent in chunks: the first request creates the upload and
returns its id; later requests pass that id to add more files.
"""
from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from ..core import storage
from ..core.config import settings
from ..core.imaging import ImageError, thumbnail_bytes

router = APIRouter(prefix="/api/uploads", tags=["uploads"])


@router.post("")
async def upload_files(
    files: list[UploadFile] = File(..., description="One or more files"),
    paths: list[str] | None = Form(None, description="Relative path per file (keeps folder structure)"),
    upload_id: str | None = Form(None, description="Add to an existing upload"),
):
    if len(files) > settings.max_files_per_request:
        raise HTTPException(400, f"Send at most {settings.max_files_per_request} files per request.")
    if paths and len(paths) != len(files):
        raise HTTPException(400, "'paths' must have one entry per file.")
    pairs = [
        ((paths[i] if paths else None) or f.filename or f"file-{i}", f.file)
        for i, f in enumerate(files)
    ]
    try:
        uid, manifest = storage.add_files(upload_id or None, pairs)
    except FileNotFoundError:
        raise HTTPException(404, "Upload not found (it may have expired). Please re-add the files.")
    return {"upload_id": uid, "files": [f.__dict__ for f in manifest]}


@router.get("/{upload_id}")
def get_upload(upload_id: str):
    try:
        manifest = storage.read_manifest(upload_id)
    except FileNotFoundError:
        raise HTTPException(404, "Upload not found")
    return {"upload_id": upload_id, "files": [f.__dict__ for f in manifest]}


@router.get("/{upload_id}/preview/{index}")
def preview(upload_id: str, index: int, size: int = 800):
    """A JPEG/PNG thumbnail of an uploaded image (works for HEIC/TIFF too)."""
    try:
        _, path = storage.upload_file_path(upload_id, index)
        data, mime = thumbnail_bytes(path.read_bytes(), max(64, min(size, 2000)))
    except FileNotFoundError:
        raise HTTPException(404, "File not found")
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    return Response(data, media_type=mime, headers={"Cache-Control": "max-age=3600"})
