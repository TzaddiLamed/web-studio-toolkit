"""Database tables. Add new tables here; they are created automatically on startup.

NOTE: there is no migration tool. Adding a *new table* is safe. Adding a
nullable column to an existing table: also add it to `ADDED_COLUMNS` in
core/db.py so existing databases get it. Anything else (renames, type changes)
needs a real migration - see docs/developer/ARCHITECTURE.md.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Project(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(index=True, max_length=120)
    created_at: datetime = Field(default_factory=utcnow)
    # Archived projects are hidden from the project picker but keep their work.
    # (Added in 0.6.0; older databases get the column from core/db.py:_migrate.)
    archived_at: datetime | None = None


class Preset(SQLModel, table=True):
    """Saved settings for a tool, e.g. 'Hero 2400 WebP q80' for batch-optimizer."""

    id: int | None = Field(default=None, primary_key=True)
    tool: str = Field(index=True, max_length=60)
    name: str = Field(max_length=120)
    settings: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    project_id: int | None = Field(default=None, foreign_key="project.id")
    pinned: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class JobRecord(SQLModel, table=True):
    """History of finished jobs (the live job state is kept in memory)."""

    id: str = Field(primary_key=True)
    tool: str = Field(index=True)
    status: str
    total: int = 0
    succeeded: int = 0
    failed: int = 0
    summary: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    project_id: int | None = Field(default=None, foreign_key="project.id")
    created_at: datetime = Field(default_factory=utcnow)
    finished_at: datetime | None = None


class Document(SQLModel, table=True):
    """Saved, editable work: style guides, sitemaps, wireframes.

    `kind` says which tool owns it; `data` holds the tool's JSON (its shape is
    defined in that tool's frontend `model.ts`). Autosaved by the editor.
    """

    id: int | None = Field(default=None, primary_key=True)
    kind: str = Field(index=True, max_length=40)
    name: str = Field(max_length=200)
    project_id: int | None = Field(default=None, foreign_key="project.id", index=True)
    data: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
    # Hierarchy (0.7.0): wireframes can sit inside folders ("wireframe-folder"
    # documents) or under another wireframe (subpages). Kept outside `data` so
    # moving a page never conflicts with the open editor's autosave.
    parent_id: int | None = Field(default=None, index=True)
    sort_order: float | None = None


class Activity(SQLModel, table=True):
    """The project's log: things you did (created a sitemap, archived a
    project, exported a handoff kit…). Jobs come from JobRecord and are merged
    in by GET /api/activity. Written through core/activity.py."""

    id: int | None = Field(default=None, primary_key=True)
    project_id: int | None = Field(default=None, index=True)
    kind: str = Field(max_length=20)  # project | document | preset | export
    action: str = Field(max_length=20)  # created | renamed | edited | deleted | exported | …
    title: str = Field(max_length=300)  # plain-English summary shown in the log
    ref_kind: str | None = Field(default=None, max_length=40)  # e.g. "wireframe", "handoff-kit"
    ref_id: str | None = Field(default=None, max_length=64)  # e.g. document id, to link to it
    detail: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))
    count: int = 1  # repeated edits are merged into one entry ("12 saves")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow, index=True)  # when it last happened (sort key)
