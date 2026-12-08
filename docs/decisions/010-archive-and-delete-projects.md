# 010: Archiving and deleting projects

**Context.** Every client becomes a project, so the picker fills up with finished clients and accidental "test" projects. A `DELETE /api/projects/{id}` existed but had no UI, and it only unlinked presets: documents and job history kept a `project_id` pointing at nothing. SQLite (without `AUTOINCREMENT`) can reuse the highest row id, so a new project could "inherit" that leftover work.

**Decisions.**
- **Two actions, for two reasons.** *Archive* (finished clients) hides a project from the picker and keeps everything; it's reversible. *Delete* (mistakes) removes the project **and its documents and job history**, after a confirmation that lists what will be lost. Moving deleted work to "No project" was rejected: it would just move the clutter.
- **Presets survive deletion** (unlinked). They're shared across projects in the UI, so deleting a client shouldn't delete a reusable preset.
- **Archive is a timestamp** (`project.archived_at`, null = active), so we know *when* without another column. The API exposes a convenient `archived` boolean too.
- **`GET /api/projects` defaults to active projects**, so every existing caller (picker, Handoff Kit) hides archived ones without changes; the manager asks for `?archived=all`. Usage counts come back with each project (cheap grouped counts) so the UI can warn before deleting.
- **No deletion while a project's job runs** (409). A running job writes its history row when it finishes, which would recreate the orphan problem.
- **The active project is never hidden.** Archiving/deleting the current project switches to "No project", and `useProjects()` resets a remembered id that's no longer listed (e.g. archived in another tab), so new jobs/documents aren't silently tagged with an invisible project.
- **A minimal startup migration instead of Alembic.** This is the first column added to an existing table. `core/db.py` keeps an `ADDED_COLUMNS` list and `ALTER TABLE … ADD COLUMN`s whatever an older `app.db` lacks. It's idempotent and tested against an old-schema database. It only suits nullable, additive columns.

**Consequences.** Users keep their existing database. Archived projects' documents aren't reachable until the project is restored (by design: archive = out of sight). If schema changes beyond "add a nullable column" are needed, switch to Alembic and write a new ADR.
