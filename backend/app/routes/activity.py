"""The project's activity log: actions (models.Activity) and finished jobs
(models.JobRecord) in one list, newest first.

GET  /api/activity?project=<id>|none&kind=all|job|document|project|preset|export&limit=50&before=<iso>
     -> {items: [...], next_before: iso | null}
POST /api/activity  {kind: "export", action, title, ref_kind?, ref_id?, detail?}
     For things only the browser knows about (exports built in the browser).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from ..core import activity
from ..core.config import settings
from ..core.db import get_session
from ..core.models import Activity, JobRecord

router = APIRouter(prefix="/api/activity", tags=["activity"])

Kind = Literal["all", "job", "document", "project", "preset", "export"]


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _project_filter(project: str | None):
    if project in (None, "", "none"):
        return None
    if not project.isdigit():
        raise HTTPException(422, "project must be a project id or 'none'")
    return int(project)


def _job_item(j: JobRecord) -> dict[str, Any]:
    at = _utc(j.finished_at or j.created_at)
    age_h = (datetime.now(timezone.utc) - at).total_seconds() / 3600
    return {
        "id": f"job-{j.id}", "kind": "job", "action": j.status, "at": at.isoformat(),
        "tool": j.tool, "job_id": j.id, "total": j.total, "succeeded": j.succeeded, "failed": j.failed,
        "summary": j.summary,
        # results (files) are deleted after the retention window
        "files_available": age_h < settings.retention_hours,
    }


def _activity_item(a: Activity) -> dict[str, Any]:
    return {
        "id": f"act-{a.id}", "kind": a.kind, "action": a.action, "at": _utc(a.updated_at).isoformat(),
        "title": a.title, "ref_kind": a.ref_kind, "ref_id": a.ref_id, "detail": a.detail, "count": a.count,
    }


@router.get("")
def list_activity(
    project: str | None = None,
    kind: Kind = "all",
    limit: int = Query(50, ge=1, le=200),
    before: datetime | None = Query(None, description="Only entries older than this (from next_before)"),
    session: Session = Depends(get_session),
):
    pid = _project_filter(project)
    items: list[dict[str, Any]] = []
    if kind in ("all", "job"):
        q = select(JobRecord).order_by(JobRecord.finished_at.desc()).limit(limit)
        q = q.where(JobRecord.project_id == pid) if pid is not None else q.where(JobRecord.project_id.is_(None))
        if before is not None:
            q = q.where(JobRecord.finished_at < _utc(before))
        items += [_job_item(j) for j in session.exec(q).all()]
    if kind != "job":
        q = select(Activity).order_by(Activity.updated_at.desc()).limit(limit)
        q = q.where(Activity.project_id == pid) if pid is not None else q.where(Activity.project_id.is_(None))
        if kind != "all":
            q = q.where(Activity.kind == kind)
        if before is not None:
            q = q.where(Activity.updated_at < _utc(before))
        items += [_activity_item(a) for a in session.exec(q).all()]
    items.sort(key=lambda i: i["at"], reverse=True)
    page = items[:limit]
    more = len(items) > limit or len(page) == limit
    return {"items": page, "next_before": page[-1]["at"] if page and more else None, "retention_hours": settings.retention_hours}


class ClientEvent(BaseModel):
    kind: Literal["export"] = "export"
    action: str = Field("exported", max_length=20)
    title: str = Field(min_length=1, max_length=300)
    ref_kind: str | None = Field(None, max_length=40)
    ref_id: str | None = Field(None, max_length=64)
    detail: dict[str, Any] = Field(default_factory=dict)


@router.post("", status_code=201)
def add_event(body: ClientEvent, request: Request, session: Session = Depends(get_session)):
    """Log something the browser did (e.g. built a Handoff Kit) in the active project."""
    activity.record(
        activity.request_project(request), body.kind, body.action, body.title,
        ref_kind=body.ref_kind, ref_id=body.ref_id, detail=body.detail,
    )
    return {"ok": True}
