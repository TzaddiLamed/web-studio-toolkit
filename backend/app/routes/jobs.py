"""Job status, history, file serving and ZIP download."""
from __future__ import annotations

import mimetypes

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlmodel import Session, select

from ..core import storage
from ..core.config import settings
from ..core.db import get_session
from ..core.jobs import jobs
from ..core.models import JobRecord

router = APIRouter(prefix="/api/jobs", tags=["jobs"])
mimetypes.add_type("image/avif", ".avif")
mimetypes.add_type("image/webp", ".webp")


def _job_or_404(job_id: str):
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(404, f"These results are no longer available. Files are kept for {settings.retention_hours:g} hours; run the tool again to recreate them.")
    return job


def _parse_project(project: str | None):
    """?project= absent -> all jobs (...), 'none' -> jobs without a project (None), '<id>' -> that project."""
    if project is None or project == "":
        return ...
    if project == "none":
        return None
    if project.isdigit():
        return int(project)
    raise HTTPException(422, "project must be a project id or 'none'")


@router.get("")
def list_jobs(limit: int = 30, project: str | None = None):
    """Jobs started since the app launched (newest first), without per-file results.
    Filter with ?project=<id> or ?project=none (jobs not in any project)."""
    out = []
    for j in jobs.list(limit, _parse_project(project)):
        d = j.to_dict()
        d.pop("results")
        out.append(d)
    return out


@router.get("/history")
def history(limit: int = 50, project: str | None = None, session: Session = Depends(get_session)):
    q = select(JobRecord).order_by(JobRecord.created_at.desc()).limit(limit)
    p = _parse_project(project)
    if p is not ...:
        q = q.where(JobRecord.project_id == p) if p is not None else q.where(JobRecord.project_id.is_(None))
    return session.exec(q).all()


@router.get("/{job_id}")
def get_job(job_id: str):
    return _job_or_404(job_id).to_dict()


@router.get("/{job_id}/download")
def download(job_id: str):
    job = _job_or_404(job_id)
    if not job.zip_name:
        raise HTTPException(409, "Results are not ready yet.")
    return FileResponse(job.dir / job.zip_name, filename=job.zip_name, media_type="application/zip")


@router.get("/{job_id}/files/{path:path}")
def get_output_file(job_id: str, path: str, download: bool = False):
    """Serve one output file (used for previews and single-file downloads)."""
    job = _job_or_404(job_id)
    try:
        file = storage.resolve_inside(job.output_dir, path)
    except ValueError:
        raise HTTPException(400, "Invalid path")
    if not file.is_file():
        raise HTTPException(404, "File not found")
    media = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    return FileResponse(file, media_type=media, filename=file.name if download else None)
