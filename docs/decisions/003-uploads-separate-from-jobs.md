# 003: Uploads are separate from jobs

**Context.** Users often tweak settings and re-run a tool on the same files. Big folders can exceed multipart limits in a single request.

**Decision.** `POST /api/uploads` stores files (in chunks, keeping relative paths) and returns an `upload_id`. Tools take an `upload_id` and create a job. The frontend caches the `upload_id` until the file list changes.

**Consequences.** Re-runs are instant (no re-upload); huge folders work; uploads could be shared across tools later. Uploads expire after 24 h, so the UI must handle a 404 ("please re-add the files").
