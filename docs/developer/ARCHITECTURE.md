# Architecture

## Big picture

```
 Browser (localhost:5173)                          Python (localhost:8765)
┌──────────────────────────────┐   /api/* (proxy)  ┌───────────────────────────────────┐
│ React app (Vite)             │ ────────────────▶ │ FastAPI  app/main.py               │
│  app/      shell, ⌘K, help   │                   │  routes/   uploads, jobs, presets  │
│  tools/    one page per tool │ ◀──────────────── │  tools/    one router per tool     │
│  lib/      api, hooks        │   JSON / files    │  core/     imaging, jobs, storage  │
└──────────────────────────────┘                   └──────────────┬────────────────────┘
                                                                  │
                                                   data/ ─ app.db (SQLite: presets, projects, job history)
                                                         ─ uploads/<id>/files/…   (24h)
                                                         ─ jobs/<id>/output/… + .zip (24h)
```

- **Dev:** `npm run dev` runs uvicorn (8765, auto-reload) and Vite (5173). Vite proxies `/api` to the backend (`frontend/vite.config.ts`).
- **"Production":** `npm start` builds the frontend into `frontend/dist`; FastAPI serves it (catch-all route at the bottom of `main.py`), so everything is on one URL: http://localhost:8765.

## Request flows

### Multi-file tools (Batch Optimizer, Responsive Set, Watermark)
1. **Upload**: the frontend sends files to `POST /api/uploads` in chunks (≤40 files / 80 MB per request; `lib/uploads.ts`). The first response returns an `upload_id`; later chunks pass it. Each file keeps its relative path (folder structure). Stored in `data/uploads/<id>/`.
2. **Start job**: `POST /api/tools/<tool-id>` with `{upload_id, settings, project_id}` → returns a job (`202`).
3. **Run**: `core/jobs.py` runs the job on a background thread; `map_items()` processes files in parallel (thread pool; Pillow releases the GIL while encoding) and records a result per file. One bad file never fails the batch.
4. **Poll**: the frontend polls `GET /api/jobs/{id}` every 500 ms (`useJob`) until `done`/`error`.
5. **Results**: per-file outputs at `GET /api/jobs/{id}/files/<path>`; everything at `GET /api/jobs/{id}/download` (ZIP built at the end of the job).

Uploads and jobs are separate, so **re-running with new settings reuses the upload** (`useFileSet.ensureUploaded()` caches the id until the file list changes).

The job id is kept in the URL (`?job=…`), so refreshing the page or clicking a job in the Jobs tray reopens its results.

Tools that produce more than files (code snippets, CSS) put it in **`job.extra`** (e.g. `{"snippets": ...}` for Logo Cloud, `{"css": ...}` for Fonts, `{"head": ..., "manifest": ...}` for Favicons). It's returned with the job JSON.

On the frontend, **`useToolJob(toolId, fileSet)`** wraps the whole flow (upload → start → poll), so a tool page just calls `run(settings)`.

### Single-input jobs (Social / OG Image)
Final results are always jobs, so they appear in the Jobs tray/history, belong to the project and show a Results panel. Tools without an upload step post multipart (file or template + optional images, `settings` JSON, `project_id`) to a `…-job` endpoint, which returns a job like any other (`useFormJob(toolId).start(path, form)` on the frontend). Results use the Batch Optimizer shape (`output_path`, `width`, `height`, `format`, `warnings`), so `FileJobResults` shows them.

### Live previews and quick analysis (previews, Colors palette, suggest-crop)
`POST` multipart (file + `settings` JSON) → the image/JSON is returned directly (`Content-Disposition` gives the file name, `X-Studio-Warning` carries soft warnings). Live previews use these endpoints with `preview=true` (smaller JPEG), called through `useImagePreview` (debounced, keeps the last image while loading). They don't create jobs.

### Document editors (Style Guide, Sitemap, Wireframes)
Editors work on saved **documents** instead of jobs:
1. `/tools/<tool>` shows the active project's documents (`DocumentList`); **New** creates one (`POST /api/documents`) and opens `/tools/<tool>/<id>`.
2. The editor loads the document once (`useDocument`), keeps it in local state (with `useHistory` for undo/redo where useful), and **autosaves** with `useAutosave` (debounced `PATCH /api/documents/{id}` with `{data}`; flush on close).
3. Each tool's JSON shape lives in its `model.ts`, with `normalize…()` for older data and a `previewOf()` for list cards.
4. Exports are generated in the browser; the backend helps with `/api/export/zip` and `/api/export/pdf`.

Cross-links: wireframes store `styleGuideId` (type scale + fonts); sitemap pages store `wireframeId`; Social template reads a style guide's colors.

### Wireframe tree (folders, subpages, sitemap links)
- `Document.parent_id` + `sort_order` (columns, not inside `data`, so moving never races the editor's autosave). Folders are documents of kind `wireframe-folder` (`data` may hold `{sitemapId}`). Folders hold folders + wireframes; wireframes hold wireframes (subpages). The backend enforces this (`_check_parent` in `routes/documents.py`); deleting lifts children into the deleted item's place.
- Pure logic in `tools/wireframes/tree.ts` (build/flatten, `planDrop`, `moveTargets`, ancestors, sitemap links, `planImport`), UI in `WireframeTree.tsx` (landing page; HTML5 drag & drop + "Move to…"), data in `useWireframeTree.ts`.
- **Sitemap links have one source of truth: the sitemap's `page.wireframeId`.** The tree reads every sitemap of the project to show badges; linking from the Wireframes side PATCHes the sitemap's data (`setPageLink`, which keeps other stored fields). "Build from sitemap" creates/moves one wireframe per page (`planImport`) and writes all links back (`applyImportLinks`). See ADR 011.

### Handoff Kit (browser-assembled ZIP)
No backend tool package (see ADR 009). The page lists the active project's documents (`useDocumentList` per kind), then on **Download**:
1. loads each ticked document (`GET /api/documents/{id}`) and reads extra assets as base64;
2. `buildKit()` (`tools/handoff-kit/model.ts`, pure) runs the editors' own exporters (`style-guide/exporters.ts`, `sitemap/model.ts`) and returns `{files, binary}` plus a `README.md` index; names are made file-safe and unique per kind;
3. posts that to `POST /api/export/zip` and downloads the result.

## Backend layout (`backend/app`)

| Path | Responsibility |
|---|---|
| `main.py` | App factory, router registration (`TOOL_ROUTERS`), SPA serving, hourly cleanup thread |
| `core/config.py` | Settings (env overrides: `STUDIO_DATA_DIR`, `STUDIO_RETENTION_HOURS`) |
| `core/db.py`, `core/models.py` | SQLite engine + tables (`Project`, `Preset`, `JobRecord`, `Document`), startup column migrations (`ADDED_COLUMNS`) |
| `core/storage.py` | Safe paths (`safe_relpath`, `resolve_inside`), uploads + manifest, zip, cleanup |
| `core/jobs.py` | Job manager (this session's jobs in memory), parallel `map_items`, job history (`JobRecord`), and `job.json` next to each job's files so finished jobs reopen after a restart (`Job.save/load`; `jobs.get` falls back to disk; restored jobs don't count as "this session") |
| `core/activity.py` | `record(project_id, kind, action, title, ...)`: the activity log (`Activity` table); own DB session, never raises; `coalesce=True` merges repeats within 30 min; `request_project()` reads the `X-Studio-Project` header |
| `core/imaging.py` | Load (HEIC, EXIF rotation, mode normalization), `encode`, `encode_to_target`, thumbnails |
| `core/fonts.py` | Font discovery (system + `app/assets/fonts`), always-available fallback |
| `core/svg.py` | SVG detection, rendering to pixels (resvg), color find/replace, root attributes, viewBox cropping |
| `core/background.py` | Background removal: color key (soft, halo-free edges, "edges only"), AI (rembg), trim, ink density |
| `core/recolor.py` | Grayscale / one color / invert / opacity, for raster images and SVG text |
| `core/colors.py` | Hex color parsing |
| `routes/` | Shared endpoints: `uploads`, `jobs`, `library` (presets/projects), `system` (health, fonts), `documents` (editor documents), `exports` (zip/pdf helpers), `activity` (the project log: `Activity` + `JobRecord` merged, plus browser events) |
| `tools/common.py` | Helpers for tool routers (upload items, settings parsing, output writing) |
| `tools/<tool>/` | `schemas.py` (Pydantic settings), `service.py` (pure logic), `router.py` (HTTP) |

### Database notes
- Tables are created automatically on startup (`SQLModel.metadata.create_all`).
- **No migration tool.** Adding a new table is safe (`create_all`). Adding a **nullable column** to an existing table: add it to the model *and* to `ADDED_COLUMNS` in `core/db.py`; `_migrate()` runs on startup and `ALTER TABLE … ADD COLUMN`s whatever an older database is missing (first used for `project.archived_at`, ADR 010). Renames/type changes/non-null columns need more than that: adopt Alembic then (write an ADR).
- Presets store settings as JSON, so changing a tool's settings shape doesn't need a migration. Frontend `onLoad` merges with defaults (`{...DEFAULTS, ...preset}`), so old presets keep working.

### Safety
- All file paths from the browser go through `safe_relpath` + `resolve_inside` (no `..` escapes).
- CORS allows only the Vite dev origin. The server binds to `127.0.0.1` (local only).

## Frontend layout (`frontend/src`)

| Path | Responsibility |
|---|---|
| `tools/registry.ts` | **Single source of truth** for tools: metadata, icon, accent, status, lazy component |
| `App.tsx` | Routes: `/` dashboard, `/tools/:toolId` → registry component or "coming soon" |
| `app/` | Shell: `Sidebar`, `Topbar`, `ProjectSwitcher`, `CommandPalette` (cmdk), `HelpDrawer`, `Dashboard`, `JobsTray`, `docs.ts` (loads `docs/user-guide/*.md`) |
| `components/` | Shared UI: `ToolPage` (standard layout), `DropZone`, `FileList`, `PresetBar`, `JobResults`, `OutputFiles`, `PreviewSurface` (transparent/light/dark backgrounds), `BeforeAfter`, `CodeBlock`, `ui.tsx` (buttons, inputs…) |
| `lib/api.ts` | fetch wrapper with readable FastAPI errors, downloads |
| `lib/dialogs.ts`, `components/DialogHost.tsx` | In-app `confirmDialog()` / `promptDialog()` (promise-based, queued, validation), rendered by one host in `AppShell` |
| `lib/toast.ts`, `components/Toaster.tsx` | Toasts: `toast.success/error/warning/info(title, {description, action})`, max 4, auto-dismiss (paused on hover), optional action such as **Undo** |
| `lib/jobToast.ts` | Job result toast (`describeJob`: success / partial failure / failure / "finished with notes"), fired by `useJob` when a job it saw running finishes |
| `components/Modal.tsx` | Shared dialog frame; a modal stack so Escape closes only the top one; restores focus on close |
| `lib/hooks.ts` | `useToolJob`, `useJob`, `useJobParam`, `useFileSet`, `usePresets`, `useImagePreview` (also returns `warnings` from `X-Studio-Warning`), … |
| `lib/files.ts`, `lib/uploads.ts` | Folder-aware file picking/dropping, chunked uploads |
| `lib/crop.ts` | Crop-box math (pure, tested) |
| `lib/color.ts` | Color math: WCAG contrast, OKLCH, shade scales, contrast fixing, token export (pure, tested) |
| `lib/store.ts` | Zustand: active project (persisted), dashboard hand-off files, dialog state |
| `lib/documents.ts` | Document list/CRUD hooks + `useAutosave` |
| `lib/history.ts` | Undo/redo (immutable snapshots, coalescing) |
| `tools/wireframes/tree.ts`, `WireframeTree.tsx` | Wireframe folders/subpages tree and sitemap links (pure logic + landing page) |
| `components/Modal.tsx` | Small centered dialog (Escape / click outside closes) |
| `lib/projects.ts`, `app/ProjectManager.tsx` | Project archive/restore/rename/delete hooks + the "Manage projects" dialog. `useProjects()` (picker) lists active projects only and resets the active project if it's no longer listed |
| `tools/handoff-kit/model.ts` | Builds the Handoff Kit file map from documents + assets (pure, tested) |
| `components/DocumentList.tsx`, `EditorShell.tsx` | Landing page for document tools; full-height editor frame (inline rename, save status) |
| `index.css` | Tailwind v4 + design tokens (`--color-ink`, `--color-paper`, …) |

**State:** server data → TanStack Query; small global UI state → Zustand; tool settings → local `useState` in the tool page.

**Activity log:** routes call `activity.record(...)` after a change (projects, documents incl. merged autosaves and tree moves, presets); exports built in the browser call `logActivity(title)` (`lib/activity.ts`). `api()` sends `X-Studio-Project` on every call so shared things (presets, exports) land in the active project's log. `GET /api/activity` merges in `JobRecord` rows; `app/ActivityPage.tsx` shows it (infinite query, grouped by day). Deleting a project deletes its `Activity` rows and its job folders.

**Project scoping:** `app/ProjectScope.tsx` wraps the routed page in `AppShell` and is keyed by the active project, so switching projects remounts the page (files, uploads, results, previews and settings reset). It also drops `?job=` and leaves `/tools/<tool>/<id>` for the tool's list (`lib/projectScope.ts`), and clears Dashboard hand-off files. Guards for links into another project: `useJob` returns no data for another project's job, and the editor loaders show `OtherProjectNotice` (with "Switch to …") for another project's document. Lists and pickers use `useDocumentList` (active project); `useAllDocuments` is for cross-project admin only. Presets are intentionally global.

**Docs in the app:** the "How to use" drawer renders `docs/user-guide/<tool-id>.md` (imported at build time with `import.meta.glob`), so the docs on disk are the in-app help.
