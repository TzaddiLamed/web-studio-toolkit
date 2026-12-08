# 013: Activity log and jobs that survive a restart

**Context.** The Jobs tray only knew jobs from the current run of the app (they live in memory, ADR 005), so after a restart the counter was empty and there was no way to see what had been done in a project. The user wanted a session view plus a per-project log of jobs *and* actions in order.

**Decisions.**
- **Two views, honestly labelled.** The tray stays "this session" (in-memory, live progress); **Activity** is the durable, per-project history.
- **One log, two sources.** Actions go into a new `Activity` table; jobs already have `JobRecord`. `GET /api/activity` merges them by time instead of duplicating jobs into `Activity`, so job history from before this feature shows up too. Pagination is keyset (`before=<time>`), so there are no offsets that drift while new entries arrive.
- **Logged on the server where possible.** Routes call `activity.record()` after a successful change, so nothing depends on the browser remembering to log. Only browser-built exports use `POST /api/activity`. `record()` uses its own DB session and swallows errors: logging can never break or roll back the action, and it never expires the caller's ORM objects.
- **Which project?** A thing's own `project_id` when it has one (documents, the project). For shared things (presets) and browser exports, the frontend sends the active project on every request as `X-Studio-Project` (one place: `api()`).
- **Not noisy.** Autosaves of the same document within 30 minutes merge into one "Edited" entry with a count; reordering inside a folder isn't logged (moving into another folder is); repeated no-op changes (archive an archived project) aren't logged.
- **Jobs reopen after a restart.** On finish, a job's JSON is written next to its files (`job.json`). `jobs.get()` falls back to it, so results open from the log until the retention cleanup removes the folder. Restored jobs are kept apart from the session list. Ids are validated (hex only) before touching the disk.
- **Deleting a project** deletes its `Activity` rows and its job folders (not just `JobRecord`), so an old link can't bring its results back.

**Consequences.** Things that should appear in the log need an `activity.record()` call (CLAUDE.md says so). The log has no retention limit yet; if it grows large, add an age cap or archive old entries (new ADR). The name shown everywhere is `APP_NAME` ("Web Studio Toolkit"); internal identifiers keep `studio-toolkit` so existing data and settings continue to work.
