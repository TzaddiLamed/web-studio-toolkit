"""Write entries to the project's activity log (models.Activity).

Call `record(...)` from routes after a change has been made. Logging never
breaks the action itself: errors are swallowed and logged.

Which project an entry belongs to: the thing's own project when it has one
(documents, projects); otherwise the project the browser is working in, sent
by the frontend on every request as the `X-Studio-Project` header (presets,
exports). See `request_project`.
"""
from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from fastapi import Request
from sqlmodel import Session, select

from .models import Activity, utcnow

log = logging.getLogger("studio.activity")

# Repeated edits of the same thing within this window become one entry.
COALESCE_WINDOW = timedelta(minutes=30)

DOC_NOUNS = {"style-guide": "style guide", "sitemap": "sitemap", "wireframe": "wireframe", "wireframe-folder": "folder"}


def request_project(request: Request | None) -> int | None:
    """The active project sent by the frontend (header X-Studio-Project: <id> | none)."""
    raw = request.headers.get("x-studio-project") if request is not None else None
    return int(raw) if raw and raw.isdigit() else None


def record(
    project_id: int | None,
    kind: str,
    action: str,
    title: str,
    *,
    ref_kind: str | None = None,
    ref_id: Any = None,
    detail: dict[str, Any] | None = None,
    coalesce: bool = False,
) -> None:
    """Add an entry. With coalesce=True, a matching entry from the last 30
    minutes is bumped instead (count + 1, moved to now). Uses its own database
    session, so it never touches (or expires) the caller's objects."""
    from .db import engine

    try:
        with Session(engine) as session:
            _write(session, project_id, kind, action, title, ref_kind, ref_id, detail, coalesce)
    except Exception:  # noqa: BLE001 - the log must never break the action
        log.warning("Could not record activity %s/%s", kind, action, exc_info=True)


def _write(session: Session, project_id, kind, action, title, ref_kind, ref_id, detail, coalesce) -> None:
    now = utcnow()
    ref = None if ref_id is None else str(ref_id)
    if coalesce:
        q = (
            select(Activity)
            .where(Activity.kind == kind, Activity.action == action, Activity.ref_id == ref)
            .where(Activity.project_id == project_id if project_id is not None else Activity.project_id.is_(None))
            .order_by(Activity.updated_at.desc())
            .limit(1)
        )
        last = session.exec(q).first()
        if last is not None and _aware(last.updated_at) >= now - COALESCE_WINDOW:
            last.count += 1
            last.updated_at = now
            last.title = title[:300]
            session.add(last)
            session.commit()
            return
    session.add(
        Activity(
            project_id=project_id, kind=kind, action=action, title=title[:300],
            ref_kind=ref_kind, ref_id=ref, detail=detail or {}, created_at=now, updated_at=now,
        )
    )
    session.commit()


def _aware(dt):
    """SQLite returns naive datetimes; ours are UTC."""
    from datetime import timezone

    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
