"""POST /api/tools/watermark - watermark every image in an upload."""
from __future__ import annotations

import threading

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from ...core import storage
from ...core.imaging import ImageError, encode, load_image
from ...core.jobs import Job, jobs
from ..common import InputItem, parse_settings, upload_items, write_output
from .schemas import WatermarkRequest, WatermarkSettings
from .service import apply_watermark, process_file

TOOL_ID = "watermark"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


def _load_logo(logo_upload_id: str | None):
    if not logo_upload_id:
        return None
    try:
        _, path = storage.upload_file_path(logo_upload_id, 0)
        return load_image(path.read_bytes()).image
    except FileNotFoundError:
        raise HTTPException(404, "Logo upload not found. Please re-add the logo.")
    except ImageError as exc:
        raise HTTPException(415, f"Logo: {exc}")


@router.post("", status_code=202)
def start(req: WatermarkRequest):
    items = upload_items(req.upload_id)
    logo = _load_logo(req.logo_upload_id)
    if req.settings.kind == "logo" and logo is None:
        raise HTTPException(400, "Add a logo file for a logo watermark.")
    job = jobs.create(TOOL_ID, req.project_id)
    taken: set[str] = set()
    lock = threading.Lock()

    def one(item: InputItem) -> dict:
        res = process_file(item.file.read_bytes(), item.path, req.settings, logo)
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
async def preview(
    file: UploadFile = File(..., description="Image to preview on"),
    settings: str | None = Form(None),
    logo: UploadFile | None = File(None),
):
    """Fast single-image preview (downscaled) for the settings panel."""
    s: WatermarkSettings = parse_settings(WatermarkSettings, settings)
    try:
        img = load_image(await file.read()).image
        logo_img = load_image(await logo.read()).image if logo else None
        img.thumbnail((900, 900))
        out = apply_watermark(img, s, logo_img)
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    if out.mode == "RGBA":
        return Response(encode(out, "png"), media_type="image/png")
    return Response(encode(out, "jpeg", 82), media_type="image/jpeg")
