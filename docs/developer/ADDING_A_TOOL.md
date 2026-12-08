# Adding (or changing) a tool

Every tool follows the same pattern. Copy the closest existing tool and adapt it:

| If your tool… | Copy |
|---|---|
| processes many files in the background | `batch_optimizer` / `batch-optimizer` (one output per input) or `responsive_set` (many outputs per input) |
| takes one image or a form (no upload step), still a job | `social_image` / `social-image`: multipart → job (`/crop-job`, `/template-job`) + `useFormJob`; the direct endpoints are only for live previews |
| needs an extra file (logo, etc.) | `watermark` (`logo_upload_id`) |
| has a live preview | `logo_prep` (`/preview` endpoint + `useImagePreview`) |
| needs all files before it can finish (sizes depend on each other) | `logo_cloud` (measure in `map_items`, then a second pass) |
| returns code/snippets | `fonts` / `favicons` (put it in `job.extra`) |
| is mostly front-end math | `colors` (`lib/color.ts`; backend only for image analysis) |
| is an **editor** (saved documents) | `sitemap` (simplest) or `style-guide`: no backend package needed. Add the kind to `DocumentKind` in `backend/app/routes/documents.py` and `DocKind` in `lib/documents.ts`, then use `DocumentList` + `EditorShell` + `useAutosave` (+ `useHistory`). Keep the data shape and all logic in `model.ts` with a `normalize…()` function. |
| only **combines existing documents/exports** (no image processing) | `handoff-kit`: frontend only, pure `model.ts` + `/api/export/zip`; no backend package or `settings.ts` (ADR 009). Backend coverage is an API test of the endpoint it relies on. |

Example below: a tool with id **`favicons`** (kebab-case in the frontend, `favicons` snake_case in Python).

---

## 1. Backend

Create `backend/app/tools/favicons/` with `__init__.py` (empty) and:

**`schemas.py`**: the settings, with defaults and validation. This is the contract with the UI.
```python
class FaviconSettings(BaseModel):
    background: str = "transparent"
    sizes: list[int] = Field(default_factory=lambda: [16, 32, 48])

class FaviconRequest(BaseModel):
    upload_id: str
    settings: FaviconSettings = FaviconSettings()
    project_id: int | None = None
```

**`service.py`**: pure functions (bytes + settings in → bytes/data out). **No FastAPI imports.** Use `core/imaging.py` for loading/encoding.

**`router.py`**: thin HTTP layer.
```python
TOOL_ID = "favicons"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])

@router.post("", status_code=202)
def start(req: FaviconRequest):
    items = upload_items(req.upload_id)
    job = jobs.create(TOOL_ID, req.project_id)
    def one(item): ...           # process one file, write_output(...), return a result dict
    def run(job):
        jobs.map_items(job, items, one)
        job.finish_zip()
    jobs.start(job, run)
    return job.to_dict()
```

Register it in **`backend/app/main.py`**:
```python
from .tools.favicons.router import router as favicons
TOOL_ROUTERS = [..., favicons]
```

New Python package needed? **Activate the venv first** (`backend\.venv\Scripts\Activate.ps1`), `pip install <pkg>`, and add it to `requirements.txt` with a comment.

## 2. Backend tests
- `backend/tests/unit/test_favicons.py`: test `service.py` directly. Generate input images in code (see `tests/conftest.py`: `make.photo()`, `make.transparent_png()`…). Check real outputs (sizes, formats via `sniff_format`, pixels), plus edge cases (tiny/huge/transparent/corrupt input, invalid settings → `ValidationError`).
- `backend/tests/api/test_api_tools.py` (or a new file): happy path through HTTP with `upload` + `wait_job` fixtures, plus a 4xx case.

Run: `npm run test:api`

## 3. Frontend
1. **`frontend/src/tools/favicons/settings.ts`**: TypeScript type + `DEFAULTS` mirroring `schemas.py`, and any pure helper logic (so it can be unit-tested).
2. **`frontend/src/tools/favicons/Favicons.tsx`**: default-exported page. Use `ToolPage` for layout, `DropZone` + `FileList` + `useFileSet` for input, `PresetBar` for presets, and **`useToolJob(tool.id, fileSet)`** to run it (`run(settings)`); show results with `FileJobResults`, `JobProgress`, `OutputFiles` or your own component. Shared file filters and `accept` strings: `isImage`, `isImageOrSvg`, `isSvgFile`, `isFontFile`, `ACCEPT` in `lib/files.ts`.
3. **`frontend/src/tools/registry.ts`**: set the tool's entry to `status: 'ready'` (or add a new entry) and add it to `components`:
   ```ts
   favicons: lazy(() => import('./favicons/Favicons')),
   ```
   Pick a **distinct accent color** (a test enforces uniqueness) and good `keywords` for ⌘K.
4. **Feedback:** ask with `confirmDialog` / `promptDialog` (`lib/dialogs.ts`), never `window.confirm/prompt/alert`. Report the outcome of actions with `toast.success(...)` / `toastError(title, err)` (`lib/toast.ts`). Jobs started with `useToolJob` already get a result toast (warnings in `results[].warnings` show as "finished with notes"). For destructive edits in an editor, offer **Undo** in the toast (see `deletePage` in `sitemap/Sitemap.tsx`: it only undoes if nothing changed since).

## 4. Frontend tests
- Vitest: pure logic in `settings.ts` → add to `src/tools/tools.test.ts` (or a new `*.test.ts`).
- Playwright: add a smoke test to `frontend/e2e/app.spec.ts`: add fixture files, run, assert the download is the right file type. Need a new fixture? Add it to the Python snippet in `e2e/global-setup.ts`.

Run: `npm run test:web` and `npm run test:e2e`

## 5. Docs
- **`docs/user-guide/favicons.md`**: required (a test fails without it). Use the same structure as the others: one-line purpose → *Step by step* → *Settings explained* (table) → tips. Write for "you, in 3 months, in a hurry".
- Add the tool to the list in `docs/user-guide/README.md`.
- `docs/CHANGELOG.md` entry; update `docs/ROADMAP.md`.
- Notable decision (new dependency, new pattern)? Add `docs/decisions/NNN-title.md`.

## 6. Final check
```
npm run lint
npm test
```
Then open the tool in `npm run dev` and try it with real files.
