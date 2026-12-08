"""POST /api/tools/responsive-set - each uploaded image becomes a full srcset."""
from __future__ import annotations

from pathlib import PurePosixPath

from fastapi import APIRouter

from ...core.jobs import Job, jobs
from ..common import InputItem, upload_items, write_output
from .schemas import ResponsiveRequest
from .service import blurhash_string, build_picture_snippet, generate_variants, lqip_data_uri, slugify

TOOL_ID = "responsive-set"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("", status_code=202)
def start(req: ResponsiveRequest):
    items = upload_items(req.upload_id)
    s = req.settings
    multi = len(items) > 1

    def one(item: InputItem) -> dict:
        name = PurePosixPath(item.path).name
        settings = s if not multi else s.model_copy(update={"base_name": None})
        variants, img = generate_variants(item.file.read_bytes(), name, settings)
        folder = slugify(PurePosixPath(item.path).stem) if multi else ""
        outputs = []
        for v in variants:
            rel = f"{folder}/{v.file_name}" if folder else v.file_name
            write_output(job.output_dir, rel, v.data)
            outputs.append({"path": rel, "format": v.format, "width": v.width, "height": v.height, "bytes": len(v.data)})
        lqip = lqip_data_uri(img) if s.include_lqip else None
        snippet = build_picture_snippet(variants, settings, lqip)
        snippet_rel = f"{folder}/picture.html" if folder else "picture.html"
        write_output(job.output_dir, snippet_rel, snippet.encode())
        return {
            "index": item.index,
            "input_path": item.path,
            "input_bytes": item.size,
            "source_width": img.width,
            "source_height": img.height,
            "outputs": outputs,
            "snippet": snippet,
            "lqip": lqip,
            "blurhash": blurhash_string(img) if s.include_blurhash else None,
        }

    def run(job: Job) -> None:
        results = jobs.map_items(job, items, one)
        for r in results:
            r.setdefault("input_path", items[r["index"]].path)
        ok = [r for r in results if r["status"] == "ok"]
        job.summary = {"files_created": sum(len(r["outputs"]) for r in ok)}
        job.finish_zip()

    job = jobs.create(TOOL_ID, req.project_id)
    jobs.start(job, run)
    return job.to_dict()
