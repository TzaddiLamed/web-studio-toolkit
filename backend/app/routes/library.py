"""Projects (clients) and saved presets."""
from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlmodel import Session, func, select

from ..core import activity
from ..core.db import get_session
from ..core.jobs import jobs
from ..core.models import Activity, Document, JobRecord, Preset, Project, utcnow

router = APIRouter(prefix="/api", tags=["library"])


# ------------------------------------------------------------------ projects
class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class ProjectPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=120)
    archived: bool | None = Field(None, description="true = archive (hide from the picker), false = restore")


def _counts(session: Session, model, ids: list[int]) -> dict[int, int]:
    if not ids:
        return {}
    rows = session.exec(select(model.project_id, func.count()).where(model.project_id.in_(ids)).group_by(model.project_id)).all()
    return {pid: n for pid, n in rows}


def _with_counts(session: Session, projects: list[Project]) -> list[dict[str, Any]]:
    ids = [p.id for p in projects]
    docs, job_rows, presets = (_counts(session, m, ids) for m in (Document, JobRecord, Preset))
    return [
        {**p.model_dump(), "archived": p.archived_at is not None,
         "documents": docs.get(p.id, 0), "jobs": job_rows.get(p.id, 0), "presets": presets.get(p.id, 0)}
        for p in projects
    ]


@router.get("/projects")
def list_projects(
    archived: Literal["false", "true", "all"] = Query("false", description="false = active (default, for the picker), true = archived only, all = both"),
    session: Session = Depends(get_session),
):
    """Projects by name, each with `archived` and how many documents / job
    records / presets belong to it."""
    q = select(Project).order_by(func.lower(Project.name))
    if archived == "false":
        q = q.where(Project.archived_at.is_(None))
    elif archived == "true":
        q = q.where(Project.archived_at.is_not(None))
    return _with_counts(session, list(session.exec(q).all()))


@router.post("/projects", status_code=201)
def create_project(body: ProjectIn, session: Session = Depends(get_session)):
    project = Project(name=body.name.strip())
    session.add(project)
    session.commit()
    session.refresh(project)
    activity.record(project.id, "project", "created", f"Created the project “{project.name}”")
    return _with_counts(session, [project])[0]


@router.patch("/projects/{project_id}")
def update_project(project_id: int, body: ProjectPatch, session: Session = Depends(get_session)):
    """Rename and/or archive (`archived: true`) / restore (`archived: false`)."""
    project = session.get(Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found. It may have been deleted; refresh the page.")
    events: list[tuple[str, str]] = []
    if body.name is not None:
        if not body.name.strip():
            raise HTTPException(422, "Project name can't be empty.")
        if body.name.strip() != project.name:
            events.append(("renamed", f"Renamed the project “{project.name}” to “{body.name.strip()}”"))
        project.name = body.name.strip()
    if body.archived is not None:
        if body.archived and project.archived_at is None:
            events.append(("archived", f"Archived the project “{project.name}”"))
        if not body.archived and project.archived_at is not None:
            events.append(("restored", f"Restored the project “{project.name}”"))
        project.archived_at = (project.archived_at or utcnow()) if body.archived else None
    session.add(project)
    session.commit()
    session.refresh(project)
    for action, title in events:
        activity.record(project.id, "project", action, title)
    return _with_counts(session, [project])[0]


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, session: Session = Depends(get_session)):
    """Delete a project for good: its documents (style guides, sitemaps,
    wireframes) and job history go with it. Presets are shared between
    projects, so they're kept and just unlinked."""
    project = session.get(Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found. It may already have been deleted.")
    if jobs.has_unfinished(project_id):
        raise HTTPException(409, "This project has a job that's still running. Wait for it to finish, then delete the project.")
    for preset in session.exec(select(Preset).where(Preset.project_id == project_id)).all():
        preset.project_id = None  # keep presets, just unlink them
        session.add(preset)
    job_ids = [j.id for j in session.exec(select(JobRecord).where(JobRecord.project_id == project_id)).all()]
    for model in (Document, JobRecord, Activity):  # its log goes with it
        for row in session.exec(select(model).where(model.project_id == project_id)).all():
            session.delete(row)
    session.delete(project)
    session.commit()
    jobs.forget_project(project_id)
    jobs.delete_files(job_ids)  # results on disk too, so old links can't bring them back


# ------------------------------------------------------------------- presets
class PresetIn(BaseModel):
    tool: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=120)
    settings: dict[str, Any]
    project_id: int | None = None
    pinned: bool = False


class PresetPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=120)
    settings: dict[str, Any] | None = None
    pinned: bool | None = None


@router.get("/presets")
def list_presets(tool: str | None = None, session: Session = Depends(get_session)):
    q = select(Preset).order_by(Preset.tool, Preset.name)
    if tool:
        q = q.where(Preset.tool == tool)
    return session.exec(q).all()


@router.post("/presets", status_code=201)
def create_preset(body: PresetIn, session: Session = Depends(get_session)):
    preset = Preset(**body.model_dump())
    preset.name = preset.name.strip()
    session.add(preset)
    session.commit()
    session.refresh(preset)
    activity.record(preset.project_id, "preset", "saved", f"Saved the preset “{preset.name}”", ref_kind=preset.tool, ref_id=preset.id)
    return preset


@router.patch("/presets/{preset_id}")
def update_preset(preset_id: int, body: PresetPatch, request: Request, session: Session = Depends(get_session)):
    preset = session.get(Preset, preset_id)
    if not preset:
        raise HTTPException(404, "Preset not found")
    before_name = preset.name
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(preset, key, value)
    session.add(preset)
    session.commit()
    session.refresh(preset)
    # presets are shared, so log it in the project you're working in
    pid = activity.request_project(request)
    if body.settings is not None:
        activity.record(pid, "preset", "updated", f"Updated the preset “{preset.name}” with new settings", ref_kind=preset.tool, ref_id=preset.id)
    if body.name is not None and body.name != before_name:
        activity.record(pid, "preset", "renamed", f"Renamed the preset “{before_name}” to “{preset.name}”", ref_kind=preset.tool, ref_id=preset.id)
    if body.pinned is not None:
        activity.record(pid, "preset", "pinned" if body.pinned else "unpinned", f"{'Pinned' if body.pinned else 'Unpinned'} the preset “{preset.name}”", ref_kind=preset.tool, ref_id=preset.id)
    return preset


@router.delete("/presets/{preset_id}", status_code=204)
def delete_preset(preset_id: int, request: Request, session: Session = Depends(get_session)):
    preset = session.get(Preset, preset_id)
    if not preset:
        raise HTTPException(404, "Preset not found")
    name, tool = preset.name, preset.tool
    session.delete(preset)
    session.commit()
    activity.record(activity.request_project(request), "preset", "deleted", f"Deleted the preset “{name}”", ref_kind=tool)
