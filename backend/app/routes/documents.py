"""Documents: style guides, sitemaps, wireframes (saved JSON per project).

GET    /api/documents?kind=style-guide&project=<id>|none   list (no data, newest first)
POST   /api/documents                                       create
GET    /api/documents/{id}                                  one, with data
PATCH  /api/documents/{id}                                  rename / save data / move project / move in the tree
POST   /api/documents/{id}/duplicate                        copy
DELETE /api/documents/{id}

Hierarchy (wireframes only): "wireframe-folder" documents and wireframes have
an optional `parent_id` and a `sort_order` among their siblings. Folders hold
folders and wireframes; a wireframe can hold wireframes (subpages).
"""
from __future__ import annotations

import json
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from ..core import activity
from ..core.activity import DOC_NOUNS
from ..core.db import get_session
from ..core.models import Document, utcnow

router = APIRouter(prefix="/api/documents", tags=["documents"])

DocumentKind = Literal["style-guide", "sitemap", "wireframe", "wireframe-folder"]
MAX_DATA_BYTES = 5_000_000
TREE_KINDS = {"wireframe", "wireframe-folder"}
MAX_DEPTH = 20


class DocumentIn(BaseModel):
    kind: DocumentKind
    name: str = Field(min_length=1, max_length=200)
    project_id: int | None = None
    data: dict[str, Any] = Field(default_factory=dict)
    parent_id: int | None = None
    sort_order: float | None = Field(None, description="Position among siblings; omitted = at the end")


class DocumentPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=200)
    data: dict[str, Any] | None = None
    project_id: int | None = None
    move_project: bool = Field(False, description="Set true to apply project_id (allows moving to 'no project')")
    parent_id: int | None = None
    move_parent: bool = Field(False, description="Set true to apply parent_id (null = top level)")
    sort_order: float | None = Field(None, description="New position among siblings")


def _order(d: Document) -> float:
    """Position among siblings. Documents from before 0.7.0 have none: their
    id keeps them in creation order."""
    return d.sort_order if d.sort_order is not None else float(d.id or 0)


def _summary(d: Document) -> dict:
    """List view: no full data, but the small `preview` the editor stores
    (e.g. color swatches, page count, thumbnail) so cards are recognisable."""
    preview = (d.data or {}).get("preview")
    if preview is not None and len(json.dumps(preview)) > 200_000:
        preview = None
    out = {
        "id": d.id, "kind": d.kind, "name": d.name, "project_id": d.project_id,
        "created_at": d.created_at, "updated_at": d.updated_at, "preview": preview,
        "parent_id": d.parent_id, "sort_order": _order(d),
    }
    if d.kind == "wireframe-folder":
        out["data"] = d.data or {}  # tiny (e.g. linked sitemap), needed to draw the tree
    return out


def _log(doc: Document, action: str, title: str, project_id: int | None = ..., coalesce: bool = False) -> None:  # type: ignore[assignment]
    activity.record(
        doc.project_id if project_id is ... else project_id, "document", action, title,
        ref_kind=doc.kind, ref_id=doc.id, coalesce=coalesce,
    )


def _noun(doc: Document) -> str:
    return DOC_NOUNS.get(doc.kind, "document")


def _get(session: Session, doc_id: int) -> Document:
    doc = session.get(Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found (it may have been deleted).")
    return doc


def _check_size(data: dict) -> None:
    if len(json.dumps(data)) > MAX_DATA_BYTES:
        raise HTTPException(413, "This document is too large to save (over 5 MB).")


# ------------------------------------------------------------------ hierarchy
def _siblings(session: Session, project_id: int | None, parent_id: int | None, exclude: int | None = None) -> list[Document]:
    q = select(Document).where(Document.kind.in_(TREE_KINDS))
    q = q.where(Document.project_id == project_id) if project_id is not None else q.where(Document.project_id.is_(None))
    q = q.where(Document.parent_id == parent_id) if parent_id is not None else q.where(Document.parent_id.is_(None))
    return sorted((d for d in session.exec(q).all() if d.id != exclude), key=_order)


def _end_order(session: Session, project_id: int | None, parent_id: int | None, exclude: int | None = None) -> float:
    sibs = _siblings(session, project_id, parent_id, exclude)
    return (_order(sibs[-1]) + 1) if sibs else 1.0


def _next_order(session: Session, doc: Document) -> float | None:
    """sort_order of doc's next sibling, if any."""
    mine = _order(doc)
    later = [_order(d) for d in _siblings(session, doc.project_id, doc.parent_id, exclude=doc.id) if _order(d) > mine]
    return min(later) if later else None


def _check_parent(session: Session, kind: str, doc_id: int | None, project_id: int | None, parent_id: int | None) -> None:
    """Folders hold folders and wireframes; wireframes hold wireframes. Same
    project only, and never inside itself."""
    if parent_id is None:
        return
    if kind not in TREE_KINDS:
        raise HTTPException(422, "Only wireframes and wireframe folders can be put inside something.")
    parent = session.get(Document, parent_id)
    if not parent or parent.kind not in TREE_KINDS:
        raise HTTPException(422, "The folder or page to move into doesn't exist any more. Refresh the page.")
    if parent.project_id != project_id:
        raise HTTPException(422, "You can only move things within the same project.")
    if kind == "wireframe-folder" and parent.kind != "wireframe-folder":
        raise HTTPException(422, "A folder can only go inside another folder, not inside a wireframe.")
    node: Document | None = parent
    depth = 0
    while node is not None:
        if node.id == doc_id:
            raise HTTPException(422, "You can't move something inside itself or one of its own subpages.")
        depth += 1
        if depth > MAX_DEPTH:
            raise HTTPException(422, f"That would nest more than {MAX_DEPTH} levels deep.")
        node = session.get(Document, node.parent_id) if node.parent_id is not None else None


def _lift_children(session: Session, doc: Document) -> None:
    """Move doc's children up to doc's parent, into doc's place (keeping their order)."""
    kids = sorted(session.exec(select(Document).where(Document.parent_id == doc.id)).all(), key=_order)
    if not kids:
        return
    start = _order(doc)
    nxt = _next_order(session, doc)
    end = nxt if nxt is not None else start + 1
    parent = session.get(Document, doc.parent_id) if doc.parent_id is not None else None
    for i, k in enumerate(kids):
        # a folder can't end up inside a wireframe: it goes to the top level instead
        k.parent_id = None if (k.kind == "wireframe-folder" and parent and parent.kind == "wireframe") else doc.parent_id
        k.sort_order = start + (end - start) * (i + 1) / (len(kids) + 1)
        session.add(k)


# ------------------------------------------------------------------ endpoints
@router.get("")
def list_documents(kind: DocumentKind | None = None, project: str | None = None, session: Session = Depends(get_session)):
    q = select(Document).order_by(Document.updated_at.desc())
    if kind:
        q = q.where(Document.kind == kind)
    if project == "none":
        q = q.where(Document.project_id.is_(None))
    elif project:
        if not project.isdigit():
            raise HTTPException(422, "project must be a project id or 'none'")
        q = q.where(Document.project_id == int(project))
    return [_summary(d) for d in session.exec(q).all()]


@router.post("", status_code=201)
def create_document(body: DocumentIn, session: Session = Depends(get_session)):
    _check_size(body.data)
    _check_parent(session, body.kind, None, body.project_id, body.parent_id)
    order = body.sort_order
    if order is None and body.kind in TREE_KINDS:
        order = _end_order(session, body.project_id, body.parent_id)
    doc = Document(
        kind=body.kind, name=body.name.strip(), project_id=body.project_id, data=body.data,
        parent_id=body.parent_id, sort_order=order,
    )
    session.add(doc)
    session.commit()
    session.refresh(doc)
    _log(doc, "created", f"Created the {_noun(doc)} “{doc.name}”")
    return doc


@router.get("/{doc_id}")
def get_document(doc_id: int, session: Session = Depends(get_session)):
    return _get(session, doc_id)


@router.patch("/{doc_id}")
def update_document(doc_id: int, body: DocumentPatch, session: Session = Depends(get_session)):
    doc = _get(session, doc_id)
    edited = False
    events: list[tuple] = []  # (action, title, project_id or ..., coalesce)
    if body.name is not None:
        if body.name.strip() != doc.name:
            events.append(("renamed", f"Renamed the {_noun(doc)} “{doc.name}” to “{body.name.strip()}”", ..., False))
        doc.name = body.name.strip()
        edited = True
    if body.data is not None and doc.kind != "wireframe-folder":
        events.append(("edited", f"Edited the {_noun(doc)} “{doc.name}”", ..., True))
    if body.data is not None:
        _check_size(body.data)
        doc.data = body.data
        edited = True
    if body.move_project and body.project_id != doc.project_id:
        events.append(("moved", f"Moved the {_noun(doc)} “{doc.name}” to another project", doc.project_id, False))
        events.append(("moved", f"Moved the {_noun(doc)} “{doc.name}” here from another project", body.project_id, False))
        # Leave the old project's tree: its children stay behind (lifted up) and
        # it lands at the top level of the new project.
        _lift_children(session, doc)
        doc.project_id = body.project_id
        doc.parent_id = None
        doc.sort_order = _end_order(session, doc.project_id, None, exclude=doc.id) if doc.kind in TREE_KINDS else None
        edited = True
    if body.move_parent:
        _check_parent(session, doc.kind, doc.id, doc.project_id, body.parent_id)
        if body.parent_id != doc.parent_id:  # reordering inside the same folder isn't worth logging
            into = session.get(Document, body.parent_id) if body.parent_id is not None else None
            where = f"into “{into.name}”" if into else "to the top level"
            events.append(("moved", f"Moved the {_noun(doc)} “{doc.name}” {where}", ..., False))
        doc.parent_id = body.parent_id
        if body.sort_order is None:
            doc.sort_order = _end_order(session, doc.project_id, body.parent_id, exclude=doc.id)
    if body.sort_order is not None:
        doc.sort_order = body.sort_order
    if edited:
        doc.updated_at = utcnow()  # moving in the tree isn't an "edit"
    session.add(doc)
    session.commit()
    session.refresh(doc)
    for action, title, pid, coalesce in events:
        _log(doc, action, title, pid, coalesce=coalesce)
    return _summary(doc)


@router.post("/{doc_id}/duplicate", status_code=201)
def duplicate_document(doc_id: int, session: Session = Depends(get_session)):
    """Copy right after the original (same folder). Subpages aren't copied."""
    src = _get(session, doc_id)
    order = None
    if src.kind in TREE_KINDS:
        nxt = _next_order(session, src)
        order = (_order(src) + nxt) / 2 if nxt is not None else _order(src) + 1
    copy = Document(
        kind=src.kind, name=f"{src.name} (copy)"[:200], project_id=src.project_id, data=src.data,
        parent_id=src.parent_id, sort_order=order,
    )
    session.add(copy)
    session.commit()
    session.refresh(copy)
    _log(copy, "duplicated", f"Duplicated the {_noun(src)} “{src.name}” as “{copy.name}”")
    return _summary(copy)


@router.delete("/{doc_id}", status_code=204)
def delete_document(doc_id: int, session: Session = Depends(get_session)):
    """Deleting a folder (or a wireframe with subpages) never deletes what's
    inside: those move up one level, into its place."""
    doc = _get(session, doc_id)
    project_id, noun, name, kind = doc.project_id, _noun(doc), doc.name, doc.kind
    _lift_children(session, doc)
    session.delete(doc)
    session.commit()
    activity.record(project_id, "document", "deleted", f"Deleted the {noun} “{name}”", ref_kind=kind)
