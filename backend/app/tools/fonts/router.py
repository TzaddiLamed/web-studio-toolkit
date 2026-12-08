"""POST /api/tools/fonts: convert/subset fonts and generate @font-face CSS."""
from __future__ import annotations

import threading
from pathlib import PurePosixPath

from fastapi import APIRouter

from ...core import storage
from ...core.jobs import Job, jobs
from ..common import InputItem, upload_items, write_output
from .schemas import FontRequest
from .service import font_face_css, process_font

TOOL_ID = "fonts"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("", status_code=202)
def start(req: FontRequest):
    items = upload_items(req.upload_id)
    job = jobs.create(TOOL_ID, req.project_id)
    taken: set[str] = set()
    lock = threading.Lock()

    def one(item: InputItem) -> dict:
        res = process_font(item.file.read_bytes(), PurePosixPath(item.path).name, req.settings)
        outputs = []
        for rel, data in res.outputs.items():
            with lock:
                rel = storage.unique_relpath(rel, taken)
            write_output(job.output_dir, rel, data)
            outputs.append({"path": rel, "format": rel.rsplit(".", 1)[-1], "bytes": len(data)})
        i = res.info
        return {
            "index": item.index,
            "input_path": item.path,
            "input_bytes": item.size,
            "family": i.family,
            "subfamily": i.subfamily,
            "weight": i.weight,
            "style": i.style,
            "variable": i.variable,
            "glyphs_before": i.glyphs,
            "glyphs_after": res.glyphs_after,
            "unicode_range": res.unicode_range,
            "outputs": outputs,
        }

    def run(job: Job) -> None:
        results = jobs.map_items(job, items, one)
        for r in results:
            r.setdefault("input_path", items[r["index"]].path)
        ok = [r for r in results if r["status"] == "ok"]
        css = font_face_css(
            [{**r, "files": [o["path"] for o in r["outputs"]]} for r in ok],
            req.settings,
        )
        job.extra = {"css": css}
        job.zip_extra = {"fonts.css": css}
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()

