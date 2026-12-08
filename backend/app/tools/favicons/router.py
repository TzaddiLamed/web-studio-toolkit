"""POST /api/tools/favicons: build the icon set from the first uploaded file."""
from __future__ import annotations

import json

from fastapi import APIRouter

from ...core.jobs import Job, jobs
from ..common import upload_items, write_output
from .schemas import FaviconRequest
from .service import generate

TOOL_ID = "favicons"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("", status_code=202)
def start(req: FaviconRequest):
    item = upload_items(req.upload_id)[0]  # one logo -> one icon set
    job = jobs.create(TOOL_ID, req.project_id)

    def one(_item) -> dict:
        res = generate(item.file.read_bytes(), item.path, req.settings)
        outputs = []
        for name, data in res.files.items():
            write_output(job.output_dir, name, data)
            outputs.append({"path": name, "bytes": len(data)})
        job.extra = {"head": res.head, "manifest": json.dumps(res.manifest, indent=2)}
        return {"index": 0, "input_path": item.path, "input_bytes": item.size, "outputs": outputs, "warnings": res.warnings}

    def run(job: Job) -> None:
        results = jobs.map_items(job, [item], one)
        for r in results:
            r.setdefault("input_path", item.path)
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()
