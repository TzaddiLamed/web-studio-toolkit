"""SVG Tools endpoints: /analyze (colors etc. for the UI) and the batch job."""
from __future__ import annotations

import threading

from fastapi import APIRouter, File, HTTPException, UploadFile

from ...core import storage
from ...core import svg as svgmod
from ...core.jobs import Job, jobs
from ..common import InputItem, upload_items, write_output
from .schemas import SvgToolRequest
from .service import analyze, process_file, validate_xml

TOOL_ID = "svg-tools"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("/analyze")
async def analyze_svg(file: UploadFile = File(...)):
    data = await file.read()
    if not svgmod.is_svg(data, file.filename):
        raise HTTPException(415, "Not an SVG file.")
    text = svgmod.decode(data)
    try:
        validate_xml(text)
    except svgmod.SvgError as exc:
        raise HTTPException(415, str(exc))
    return analyze(text)


@router.post("", status_code=202)
def start(req: SvgToolRequest):
    items = upload_items(req.upload_id)
    job = jobs.create(TOOL_ID, req.project_id)
    taken: set[str] = set()
    lock = threading.Lock()

    def one(item: InputItem) -> dict:
        res = process_file(item.file.read_bytes(), item.path, req.settings)
        outputs = []
        for rel, text in res.outputs.items():
            with lock:
                rel = storage.unique_relpath(rel, taken)
            write_output(job.output_dir, rel, text.encode("utf-8"))
            outputs.append({"path": rel, "bytes": len(text.encode("utf-8")), "code": text if len(text) < 200_000 else None})
        return {
            "index": item.index,
            "input_path": item.path,
            "input_bytes": res.input_bytes,
            "svg_bytes": res.svg_bytes,
            "colors_before": res.colors_before,
            "colors_after": res.colors_after,
            "component_name": res.component_name,
            "outputs": outputs,
        }

    def run(job: Job) -> None:
        results = jobs.map_items(job, items, one)
        for r in results:
            r.setdefault("input_path", items[r["index"]].path)
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()
