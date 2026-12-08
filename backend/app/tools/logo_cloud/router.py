"""Logo Cloud endpoints.

POST /api/tools/logo-cloud/preview  - live preview (JSON with inline images), called
                                      automatically as settings change
POST /api/tools/logo-cloud          - export job: final files + snippets + ZIP

Both share the same preparation cache, so exporting right after previewing is fast.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter

from ...core.jobs import Job, jobs
from ..common import InputItem, upload_items, write_output
from .schemas import LogoCloudRequest
from .service import Measured, build_snippets, measure_cached, plan_cloud, preview_data_uri, render_output

TOOL_ID = "logo-cloud"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


def _snippet_entries(plan) -> list[dict]:
    return [{"output_path": p.output_path, "display_width": p.display_width, "display_height": p.display_height, "alt": p.alt} for p in plan]


@router.post("/preview")
def preview(req: LogoCloudRequest):
    items = upload_items(req.upload_id)
    s = req.settings

    def one(item: InputItem):
        try:
            return item, measure_cached(req.upload_id, item.index, item.path, item.file.read_bytes, s), None
        except ValueError as exc:
            return item, None, str(exc)

    with ThreadPoolExecutor(max_workers=8) as pool:
        measured = list(pool.map(one, items))
    ok = [(it.index, it.path, m) for it, m, _ in measured if m is not None]
    plan = plan_cloud(ok, s)
    return {
        "logos": [
            {
                "index": p.index,
                "input_path": p.input_path,
                "alt": p.alt,
                "display_width": p.display_width,
                "display_height": p.display_height,
                "src": preview_data_uri(p, s),
                "warnings": p.measured.warnings,
            }
            for p in plan
        ],
        "errors": [{"index": it.index, "input_path": it.path, "error": err} for it, _, err in measured if err],
        "snippets": build_snippets(_snippet_entries(plan), s),
    }


@router.post("", status_code=202)
def start(req: LogoCloudRequest):
    items = upload_items(req.upload_id)
    s = req.settings
    job = jobs.create(TOOL_ID, req.project_id)
    measured: dict[int, Measured] = {}

    def one(item: InputItem) -> dict:
        m = measure_cached(req.upload_id, item.index, item.path, item.file.read_bytes, s)
        measured[item.index] = m
        return {"index": item.index, "input_path": item.path, "input_bytes": item.size, "warnings": m.warnings, "upload_id": req.upload_id}

    def run(job: Job) -> None:
        # 1) prepare + measure every logo (parallel, cached)
        results = jobs.map_items(job, items, one)
        for r in results:
            r.setdefault("input_path", items[r["index"]].path)
        ok = [r for r in results if r["status"] == "ok"]
        # 2) balance sizes across the whole set, 3) export
        plan = plan_cloud([(r["index"], r["input_path"], measured[r["index"]]) for r in ok], s)
        by_index = {r["index"]: r for r in ok}
        for p in plan:
            data, _, fmt = render_output(p.measured, (p.display_width, p.display_height), p.input_path, s)
            write_output(job.output_dir, p.output_path, data)
            factor = 1 if fmt == "svg" else s.retina
            by_index[p.index].update(
                output_path=p.output_path, output_bytes=len(data), format=fmt, alt=p.alt,
                display_width=p.display_width, display_height=p.display_height,
                width=p.display_width * factor, height=p.display_height * factor,
            )
        snippets = build_snippets(_snippet_entries(plan), s)
        job.summary = {"logos": len(plan)}
        job.zip_extra = {"logo-cloud.html": snippets["html"], "logo-cloud.tailwind.html": snippets["tailwind"]}
        job.results = results
        job.extra = {"snippets": snippets}
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()
