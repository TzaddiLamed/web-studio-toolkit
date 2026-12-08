"""Background job runner.

A *job* is one run of a tool over a set of files (e.g. "optimize these 240
images"). Jobs run on background threads so the UI stays responsive; the
frontend polls GET /api/jobs/{id} for progress.

Tools use it like this (see app/tools/batch_optimizer/router.py):

    job = jobs.create("batch-optimizer")
    def run(job):
        results = jobs.map_items(job, items, process_one)   # parallel, with progress
        job.summary = {...}
        job.finish_zip()                                     # zip the output folder
    jobs.start(job, run)

Live state is in memory (lost on restart); a summary of every finished job is
saved to the JobRecord table for history.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
import traceback
from collections.abc import Callable, Iterable
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, TypeVar

from . import storage
from .config import settings

log = logging.getLogger("studio.jobs")
_JOB_ID = re.compile(r"[a-f0-9]{6,32}")  # storage.new_id(); also keeps paths safe
T = TypeVar("T")


@dataclass
class Job:
    id: str
    tool: str
    project_id: int | None = None
    status: str = "queued"  # queued | running | done | error
    total: int = 0
    completed: int = 0
    results: list[dict[str, Any]] = field(default_factory=list)
    summary: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    finished_at: float | None = None
    zip_name: str | None = None
    zip_extra: dict[str, str] = field(default_factory=dict)
    # Tool-specific output for the UI (e.g. code snippets). Sent as job["extra"].
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def dir(self) -> Path:
        return settings.jobs_dir / self.id

    @property
    def output_dir(self) -> Path:
        return self.dir / "output"

    @property
    def succeeded(self) -> int:
        return sum(1 for r in self.results if r.get("status") == "ok")

    @property
    def failed(self) -> int:
        return sum(1 for r in self.results if r.get("status") == "error")

    def finish_zip(self, extra: dict[str, str] | None = None) -> None:
        """Zip the output folder; `extra` adds text files (e.g. snippets) to the zip."""
        self.zip_extra.update(extra or {})
        name = f"{self.tool}-{self.id}.zip"
        storage.zip_dir(self.output_dir, self.dir / name, self.zip_extra)
        self.zip_name = name

    def save(self) -> None:
        """Write the finished job next to its files (job.json), so its results
        can be reopened after the app restarts, until the files are cleaned up."""
        data = {**self.to_dict(), "zip_name": self.zip_name}
        (self.dir / "job.json").write_text(json.dumps(data), encoding="utf-8")

    @classmethod
    def load(cls, job_id: str) -> "Job | None":
        """A finished job from an earlier run of the app (see save), or None."""
        if not _JOB_ID.fullmatch(job_id or ""):
            return None
        path = settings.jobs_dir / job_id / "job.json"
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return cls(
            id=job_id, tool=d["tool"], project_id=d.get("project_id"), status=d.get("status", "done"),
            total=d.get("total", 0), completed=d.get("completed", 0), results=d.get("results", []),
            summary=d.get("summary", {}), error=d.get("error"), created_at=d.get("created_at", 0),
            finished_at=d.get("finished_at"), zip_name=d.get("zip_name"), extra=d.get("extra", {}),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "tool": self.tool,
            "project_id": self.project_id,
            "status": self.status,
            "total": self.total,
            "completed": self.completed,
            "succeeded": self.succeeded,
            "failed": self.failed,
            "results": self.results,
            "summary": self.summary,
            "extra": self.extra,
            "error": self.error,
            "created_at": self.created_at,
            "finished_at": self.finished_at,
            "download_url": f"/api/jobs/{self.id}/download" if self.zip_name else None,
        }


class JobManager:
    def __init__(self, item_workers: int | None = None) -> None:
        self._jobs: dict[str, Job] = {}  # this session
        self._restored: dict[str, Job] = {}  # earlier sessions, loaded from disk on demand
        self._futures: dict[str, Future[None]] = {}
        self._lock = threading.Lock()
        self._job_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="job")
        self._item_workers = item_workers or max(2, min(8, (os.cpu_count() or 2)))

    # -- lifecycle -------------------------------------------------------
    def create(self, tool: str, project_id: int | None = None) -> Job:
        job = Job(id=storage.new_id(), tool=tool, project_id=project_id)
        job.output_dir.mkdir(parents=True, exist_ok=True)
        with self._lock:
            self._jobs[job.id] = job
        return job

    def start(self, job: Job, run: Callable[[Job], None]) -> Job:
        self._futures[job.id] = self._job_pool.submit(self._run, job, run)
        return job

    def _run(self, job: Job, run: Callable[[Job], None]) -> None:
        job.status = "running"
        try:
            run(job)
            job.status = "done"
        except Exception as exc:  # noqa: BLE001 - report any failure to the UI
            log.error("Job %s failed:\n%s", job.id, traceback.format_exc())
            job.status = "error"
            job.error = str(exc) or exc.__class__.__name__
        finally:
            job.finished_at = time.time()
            try:
                job.save()
            except OSError:
                log.warning("Could not save %s to disk", job.id, exc_info=True)
            self._persist(job)

    def map_items(
        self, job: Job, items: Iterable[T], fn: Callable[[T], dict[str, Any]]
    ) -> list[dict[str, Any]]:
        """Run fn over items in parallel. Each result must be a dict; exceptions
        become {"status": "error", "error": "..."} so one bad file never kills
        the whole batch. Results keep the input order."""
        items = list(items)
        job.total = len(items)
        out: list[dict[str, Any] | None] = [None] * len(items)
        with ThreadPoolExecutor(max_workers=self._item_workers) as pool:
            futures = {pool.submit(fn, item): i for i, item in enumerate(items)}
            for fut in as_completed(futures):
                i = futures[fut]
                try:
                    res = fut.result()
                    res.setdefault("status", "ok")
                except Exception as exc:  # noqa: BLE001
                    res = {"status": "error", "error": str(exc) or exc.__class__.__name__}
                res.setdefault("index", i)
                out[i] = res
                with self._lock:
                    job.completed += 1
                    job.results = [r for r in out if r is not None]
        job.results = [r for r in out if r is not None]
        return job.results

    # -- queries ----------------------------------------------------------
    def get(self, job_id: str) -> Job | None:
        """A job from this session, or a finished one from an earlier session
        that's still on disk. Earlier jobs aren't added to the session list."""
        job = self._jobs.get(job_id)
        if job is None:
            job = self._restored.get(job_id) or Job.load(job_id)
            if job is not None:
                self._restored[job_id] = job
        return job

    def list(self, limit: int = 30, project: object = ...) -> list[Job]:
        """Newest first. project=... (default) means all jobs; None means only
        jobs without a project; an int means only that project's jobs."""
        found = self._jobs.values()
        if project is not ...:
            found = [j for j in found if j.project_id == project]
        return sorted(found, key=lambda j: j.created_at, reverse=True)[:limit]

    def has_unfinished(self, project_id: int) -> bool:
        """True while any job of this project is still queued or running."""
        return any(j.project_id == project_id and j.status in ("queued", "running") for j in list(self._jobs.values()))

    def forget_project(self, project_id: int) -> int:
        """Drop a (deleted) project's finished jobs from memory, so they can't
        reappear if SQLite reuses the project id. Returns how many were dropped."""
        with self._lock:
            gone = [jid for jid, j in self._jobs.items() if j.project_id == project_id]
            for jid in gone:
                del self._jobs[jid]
                self._futures.pop(jid, None)
            for jid in [jid for jid, j in self._restored.items() if j.project_id == project_id]:
                del self._restored[jid]
        return len(gone)

    def delete_files(self, job_ids: Iterable[str]) -> None:
        """Remove jobs' folders (outputs + job.json) from disk."""
        import shutil

        for jid in job_ids:
            if _JOB_ID.fullmatch(jid):
                shutil.rmtree(settings.jobs_dir / jid, ignore_errors=True)

    def wait(self, job_id: str, timeout: float = 60) -> Job:
        """Block until a job finishes (used by tests)."""
        fut = self._futures.get(job_id)
        if fut is not None:
            fut.result(timeout=timeout)
        job = self._jobs[job_id]
        return job

    # -- persistence ------------------------------------------------------
    def _persist(self, job: Job) -> None:
        try:
            from sqlmodel import Session

            from .db import engine
            from .models import JobRecord

            with Session(engine) as s:
                s.merge(
                    JobRecord(
                        id=job.id,
                        tool=job.tool,
                        status=job.status,
                        total=job.total,
                        succeeded=job.succeeded,
                        failed=job.failed,
                        summary=job.summary,
                        project_id=job.project_id,
                        created_at=datetime.fromtimestamp(job.created_at, timezone.utc),
                        finished_at=datetime.fromtimestamp(job.finished_at or time.time(), timezone.utc),
                    )
                )
                s.commit()
        except Exception:  # noqa: BLE001 - history is best-effort
            log.warning("Could not save job history for %s", job.id, exc_info=True)


jobs = JobManager()
