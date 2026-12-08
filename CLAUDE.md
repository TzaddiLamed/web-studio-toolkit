# CLAUDE.md: Working on Web Studio Toolkit

Instructions for AI coding agents (and a checklist for humans). Read this before changing anything.

## What this is
A local-only, single-user control panel of web-design utility tools. Vite/React/TS frontend (`frontend/`) + FastAPI/Pillow backend (`backend/`) + SQLite (`data/app.db`). See `docs/developer/ARCHITECTURE.md`.

## Python virtual environment: rules
- The venv is `backend/.venv`. **Activate it before installing anything:**
  `backend\.venv\Scripts\Activate.ps1` (PowerShell) / `source backend/.venv/bin/activate`.
- If running the app/tests says a package is missing, **first confirm the venv is active** (prompt shows `(.venv)`, or `python -c "import sys; print(sys.prefix)"` points into `backend/.venv`) **before** reinstalling anything. Never install into global Python.
- New dependency → add it to `backend/requirements.txt` (runtime) or `requirements-dev.txt` (tests/tools) with a short comment saying why.
- npm scripts use `node scripts/py.mjs`, which runs `backend/.venv`'s Python directly (equivalent to activating).

## Conventions
- **Tool module pattern.** A tool is not done until ALL of these exist:
  1. backend package `backend/app/tools/<snake_id>/` with `schemas.py` (Pydantic settings), `service.py` (pure functions, no HTTP), `router.py` (thin HTTP layer), registered in `TOOL_ROUTERS` in `backend/app/main.py`
  2. frontend folder `frontend/src/tools/<kebab-id>/` with a default-exported page component + `settings.ts` (types/defaults mirroring `schemas.py`), registered in `frontend/src/tools/registry.ts`
  3. backend tests: `backend/tests/unit/test_<snake_id>.py` (or a grouped file like `test_brand_tools.py`) + API tests in `backend/tests/api/`
  4. frontend tests for pure logic (Vitest) and a Playwright smoke test in `frontend/e2e/`
  5. user guide page `docs/user-guide/<kebab-id>.md` (plain language, "Step by step" + "Settings explained")
  Full recipe: `docs/developer/ADDING_A_TOOL.md`.
- Use shared building blocks; don't reinvent them:
  - backend: `core/imaging.py` (load/encode/target size; also loads SVGs: never call `Image.open`/`save` directly), `core/svg.py`, `core/background.py`, `core/recolor.py`, `core/jobs.py` (background jobs; tool output for the UI goes in `job.extra`), `core/storage.py` (paths, uploads, zips), `tools/common.py`
  - frontend: `ToolPage`, `DropZone`, `FileList`, `PresetBar`, `FileJobResults`, `OutputFiles`, `PreviewSurface`, `Modal`, `components/ui.tsx`, `useToolJob` and other hooks in `lib/hooks.ts`, color math in `lib/color.ts`
  - feedback: **never use `window.alert/confirm/prompt`** (an e2e fixture fails on them). Use `confirmDialog` / `promptDialog` (`lib/dialogs.ts`) and `toast` / `toastError` (`lib/toast.ts`) for the result of user actions. Job results are toasted automatically by `useJob`.
  - activity log: when a route changes something the user would want to see later, call `activity.record(...)` (`core/activity.py`); browser-only actions (exports) call `logActivity(title)` (`lib/activity.ts`). Jobs are logged automatically. The display name is `APP_NAME` (`lib/brand.ts`); internal ids/keys stay `studio-toolkit`.
  - editors: `DocumentList`, `EditorShell`, `useAutosave`/`useDocument` (`lib/documents.ts`), `useHistory` (`lib/history.ts`); tool data shape + pure logic in `tools/<tool>/model.ts`
- Multi-file tools use **upload → job**: `POST /api/uploads` then `POST /api/tools/<id>` with `upload_id` → poll `/api/jobs/{id}`. Single-input tools still create a job for their final result (so it's counted in Jobs, project-scoped and downloadable from Results): see `social_image/router.py` (`/crop-job`, multipart → job) and `useFormJob`. Only live **previews** return the image directly.
- Keep `service.py` free of FastAPI imports so it stays unit-testable.
- Frontend lint rule `react-hooks/set-state-in-effect` is on: derive state during render, use event handlers, or `useImagePreview`/React Query instead of `setState` inside effects.
- User-facing error messages must be plain English and actionable.

## Before you finish
1. `npm test` passes (pytest + Vitest + Playwright), and `npm run lint` passes.
2. Docs updated: user-guide page for any changed tool, `docs/developer/*` if architecture changed, an ADR in `docs/decisions/` for notable decisions, and an entry in `docs/CHANGELOG.md`.
3. If a planned tool became ready: set `status: 'ready'` in `registry.ts` and update `docs/ROADMAP.md`.
