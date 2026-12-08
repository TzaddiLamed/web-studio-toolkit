# 005: In-memory jobs on threads (no task queue)

**Context.** Batch jobs must not block the UI, but this is a single-user local app.

**Decision.** `core/jobs.py` keeps live job state in memory and runs jobs on a small thread pool; each job processes files in parallel threads (Pillow releases the GIL while encoding/resizing). Finished-job summaries are saved to SQLite for history.

**Consequences.** No Redis/Celery to install. Live results are lost on restart (the UI says so). If CPU-bound work ever bottlenecks on the GIL (e.g. heavy pure-Python processing), switch `map_items` to a `ProcessPoolExecutor`.
