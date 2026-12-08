# Testing

Three suites. Run them all with **`npm test`** (from the project root).

| Suite | Command | Tool | What it covers | Speed |
|---|---|---|---|---|
| Backend | `npm run test:api` | pytest | Image logic for every tool (real encoding, pixel checks), API endpoints, uploads, jobs, presets, path safety | ~15 s |
| Frontend | `npm run test:web` | Vitest + Testing Library | Pure helpers (crop math, file handling, chunked uploads, formatting), registry integrity, editor models and exports (style guide, sitemap, wireframes, handoff kit), key UI flows with a mocked API | ~15 s |
| End-to-end | `npm run test:e2e` | Playwright (Chromium) | The real app in a real browser: each tool from file → settings → run → downloaded file of the right type (the Handoff Kit ZIP is unpacked and its files checked) | ~1.5 min |

All suites use **throwaway data** (temp folders), never your real `data/`. Each E2E run gets a brand-new data folder (old ones are deleted automatically). The E2E suite runs its own servers on ports **8766/5174**, so it works even while `npm run dev` is running.

---

## Backend (pytest)

```powershell
npm run test:api
# or, with the venv active, inside backend/:
pytest                         # all (fast) tests
pytest tests/unit/test_batch_optimizer.py -k target   # one file / matching tests
pytest -m slow                 # slow tests, skipped by default: AI background removal (downloads a ~170 MB model once)
```

- `tests/conftest.py` sets `STUDIO_DATA_DIR` to a temp folder **before** importing the app, and provides:
  - image makers: `make.photo(w, h)`, `make.transparent_png()`, `make.jpeg_with_exif(orientation=6)`, `make.busy_right_image()`, `make.logo_on_white(white_inside=True)`, `make.svg_logo(fill, extra=...)`, `make.make_font(chars, family, style)` (a real TTF built with fontTools), `make.open_bytes(data)`
  - `client` (FastAPI TestClient), `upload([(path, bytes), …]) → upload_id`, `wait_job(job_id) → job json`
- `tests/unit/`: service functions directly. `tests/api/`: through HTTP.
- Formats are verified by reading the file header (`sniff_format`), not by trusting extensions.

## Frontend (Vitest)

```
npm run test:web                  # once
npm --prefix frontend run test:watch   # re-run on save
```

- Tests live next to code as `*.test.ts(x)`.
- `src/test/utils.tsx`: `renderWithProviders(ui, {route})`, `mockApi({ '/api/...': json | fn })`, `makeFile(name)`.
- `src/tools/tools.test.ts` enforces registry rules: unique ids/accents, a component **and a user-guide page** for every ready tool.
- Editor logic is pure and tested per tool: `style-guide/style-guide.test.ts` (type scale, contrast audit, every export), `sitemap/sitemap.test.ts` (tree operations, layout, exports), `wireframes/wireframes.test.ts` (every template at every breakpoint: fits, snaps to 8px, and no two elements partly overlap, so a new template is checked automatically once it is in `TEMPLATES`; snapping/smart guides, document operations). `wireframes/tree.test.ts` (tree building, drag & drop placement, Move-to targets, sitemap links, Build-from-sitemap plan). `lib/documents.test.tsx` covers autosave. `lib/activity.test.ts` covers the log's display rules (titles, links, day groups) and the `X-Studio-Project` header; backend `tests/api/test_api_activity.py` covers what gets logged, merging, pagination, per-project separation, deletion, and jobs reopening after a restart. `lib/projectScope.test.tsx` covers project isolation (page reset on switch, URL rule, jobs from other projects hidden). `lib/feedback.test.tsx` covers toasts (timers, pause on hover, actions), in-app dialogs (results, validation, queueing, focus, Escape with stacked dialogs) and the job result wording. `handoff-kit/handoff-kit.test.ts` covers kit assembly (folder layout, unique names for duplicate documents, safe paths, README index, assets).
- E2E for the canvas: the wireframe editor exposes a read-only `window.__studioStage` so tests can find shapes' screen positions (canvas elements have no DOM).

## End-to-end (Playwright)

```
npm run test:e2e
npm --prefix frontend exec playwright test --ui      # interactive runner
npm --prefix frontend exec playwright show-report    # last HTML report
```

- `e2e/global-setup.ts` generates fixture images with the backend's Python/Pillow into `e2e/.fixtures/` (git-ignored).
- **Import `test` and `expect` from `./helpers.ts`**, not `@playwright/test`: its auto fixture fails any test in which the app shows a native `alert/confirm/prompt` (the browser's own "leave page?" prompt is allowed). Helpers for the in-app versions: `createProject(page, name)`, `answerPrompt(page, value, title?)`, `answerConfirm(page, accept, title?)` (returns the dialog text), `toastWith(page, text)`.
- Tests that create documents should **create their own project first** (see `handoff.spec.ts`); otherwise documents from earlier specs in the shared "No project" scope show up too.
- `e2e/wireframe-tree.spec.ts` drives the wireframe tree by role: rows are `treeitem`s with `aria-level` (nesting depth), so tests assert structure without CSS. Real HTML5 drag & drop works with `locator.dragTo()` in Chromium.
- `readZip(bytes)` in `e2e/helpers.ts` unpacks a downloaded ZIP into `{path: Buffer}`, so tests can check file names and contents, not just the `PK` header.
- Failures save a trace (`test-results/…/trace.zip`). Open it with `npx playwright show-trace <file>` to see every step, screenshot and network call.
- First run on a new machine: `npm run setup` (downloads Chromium).

## When a test fails
1. Read the assertion message. Most tests check one concrete thing (e.g. "output is exactly 1200×630").
2. Backend: re-run the single test with `-x -vv`.
3. Frontend: `test:watch` and use `screen.debug()` to print the DOM.
4. E2E: open the trace.
5. A "module not found" error in Python means the venv isn't being used. See README → First-time setup.

## Adding tests for a new tool
See `ADDING_A_TOOL.md`, steps 2 and 4. Minimum bar: service unit tests (happy path + edge cases + validation), one API test, pure frontend logic tests, one Playwright smoke test.
