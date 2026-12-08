"""POST /api/tools/batch-optimizer - start a batch job over an upload."""
from __future__ import annotations

import threading

from fastapi import APIRouter

from ...core import storage
from ...core.jobs import Job, jobs
from ..common import InputItem, upload_items, write_output
from .schemas import BatchRequest
from .service import process_image

TOOL_ID = "batch-optimizer"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("", status_code=202)
def start(req: BatchRequest):
    items = upload_items(req.upload_id)
    job = jobs.create(TOOL_ID, req.project_id)
    taken: set[str] = set()
    lock = threading.Lock()

    def one(item: InputItem) -> dict:
        res = process_image(item.file.read_bytes(), item.path, req.settings, index=item.index + 1)
        with lock:  # two inputs can map to the same output name (a.png + a.jpg -> a.webp)
            out_rel = storage.unique_relpath(res.output_path, taken)
        write_output(job.output_dir, out_rel, res.data)
        return {
            "index": item.index,
            "input_path": item.path,
            "input_bytes": item.size,
            "output_path": out_rel,
            "output_bytes": len(res.data),
            "width": res.width,
            "height": res.height,
            "format": res.format,
            "quality": res.quality,
            "target_met": res.target_met,
            "warnings": res.warnings,
            "upload_id": req.upload_id,
        }

    def run(job: Job) -> None:
        results = jobs.map_items(job, items, one)
        ok = [r for r in results if r["status"] == "ok"]
        before = sum(r["input_bytes"] for r in ok)
        after = sum(r["output_bytes"] for r in ok)
        job.summary = {
            "input_bytes": before,
            "output_bytes": after,
            "saved_percent": round((1 - after / before) * 100, 1) if before else 0,
        }
        for r in results:
            if r["status"] == "error":
                r.setdefault("input_path", items[r["index"]].path)
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()
