"""POST /api/tools/logo-prep (batch job) and /preview (live preview)."""
from __future__ import annotations

import json
import threading

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from ...core import storage
from ...core.imaging import ImageError
from ...core.jobs import Job, jobs
from ...core.svg import SvgError
from ..common import InputItem, parse_settings, upload_items, write_output
from .schemas import LogoPrepRequest, LogoPrepSettings
from .service import preview_png, process_logo

TOOL_ID = "logo-prep"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("", status_code=202)
def start(req: LogoPrepRequest):
    items = upload_items(req.upload_id)
    job = jobs.create(TOOL_ID, req.project_id)
    taken: set[str] = set()
    lock = threading.Lock()

    def one(item: InputItem) -> dict:
        res = process_logo(item.file.read_bytes(), item.path, req.settings)
        with lock:
            rel = storage.unique_relpath(res.output_path, taken)
        write_output(job.output_dir, rel, res.data)
        return {
            "index": item.index,
            "input_path": item.path,
            "input_bytes": item.size,
            "output_path": rel,
            "output_bytes": len(res.data),
            "width": res.width,
            "height": res.height,
            "format": res.format,
            "warnings": res.warnings,
            "transparent": round(res.transparent, 3),
            "upload_id": req.upload_id,
        }

    def run(job: Job) -> None:
        results = jobs.map_items(job, items, one)
        for r in results:
            r.setdefault("input_path", items[r["index"]].path)
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()


@router.post("/preview")
async def preview(file: UploadFile = File(...), settings: str | None = Form(None)):
    s = parse_settings(LogoPrepSettings, settings)
    try:
        data, warnings, transparent = preview_png(await file.read(), file.filename or "logo.png", s)
    except (ImageError, SvgError, RuntimeError) as exc:
        raise HTTPException(415 if not isinstance(exc, RuntimeError) else 400, str(exc))
    headers = {"X-Studio-Transparent": f"{transparent:.3f}"}
    if warnings:
        headers["X-Studio-Warning"] = json.dumps(warnings)
    return Response(data, media_type="image/png", headers=headers)
