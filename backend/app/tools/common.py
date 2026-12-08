"""Helpers shared by tool routers (so each tool's router stays short)."""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import TypeVar

from fastapi import HTTPException
from pydantic import BaseModel, ValidationError

from ..core import storage

S = TypeVar("S", bound=BaseModel)


@dataclass
class InputItem:
    index: int
    path: str  # relative path as uploaded, e.g. "shoot/IMG_01.jpg"
    file: Path  # where it lives on disk
    size: int


def upload_items(upload_id: str) -> list[InputItem]:
    """All files of an upload, or a 404 the UI can show."""
    try:
        manifest = storage.read_manifest(upload_id)
    except FileNotFoundError:
        raise HTTPException(404, "Upload not found (it may have expired). Please re-add the files.")
    if not manifest:
        raise HTTPException(400, "The upload has no files.")
    base = storage.upload_dir(upload_id) / "files"
    return [InputItem(f.index, f.path, storage.resolve_inside(base, f.path), f.size) for f in manifest]


def parse_settings(model: type[S], raw: str | None) -> S:
    """Parse a JSON settings string sent in a multipart form field."""
    try:
        return model.model_validate(json.loads(raw) if raw else {})
    except (json.JSONDecodeError, ValidationError) as exc:
        raise HTTPException(422, f"Invalid settings: {exc}")


def write_output(output_dir: Path, rel: str, data: bytes) -> Path:
    dest = storage.resolve_inside(output_dir, rel)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return dest


def with_ext(rel: str, ext: str) -> str:
    return str(PurePosixPath(rel).with_suffix("." + ext))
