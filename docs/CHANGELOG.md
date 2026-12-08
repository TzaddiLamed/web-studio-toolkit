# Changelog

## 0.11.0: Activity log, "Web Studio Toolkit" (2026-12-07)
- **New: Activity** (sidebar): each project's log of finished jobs and actions, newest first, grouped by day, filterable (Everything / Jobs / Documents / Exports / Presets / Project), with **Show older**. Kept across restarts; each project has its own; deleting a project deletes its log.
  - Logged: jobs (with outcome), documents (created, renamed, duplicated, moved, deleted; edits merged into one entry per half hour with a save count), exports (Handoff Kit, style guide ZIP, sitemap SVG/PNG/Markdown, wireframe PNG/PDF/JSON), presets (saved, updated, pinned, deleted), the project (created, renamed, archived, restored).
  - Entries link back: **Open results** for jobs, **Open** for documents and presets.
- **Jobs reopen after a restart.** Finished jobs are saved next to their files (`job.json`), so their results open from Activity or the Dashboard for as long as the files are kept (24 h). Expired results show a clear notification instead of an empty page.
- **Jobs tray** is now labelled **"Jobs · this session"** (jobs since the app started) and links to the project's Activity. The Dashboard's **Recent jobs** now comes from the saved history, so it no longer empties on restart.
- **Renamed to "Web Studio Toolkit"** (sidebar, page title, docs, API title, generated files). Internal ids, storage keys and env vars are unchanged, so settings and the active project are kept.
- **Sidebar logo** now uses the app icon (globe + lightning bolt) instead of "ST".
- API: `GET/POST /api/activity`; requests carry `X-Studio-Project`. Database: new `activity` table (created automatically). See ADR 013.
- Tests: pytest `test_api_activity.py` (13 tests: what's logged, merging, 30-minute window, moves vs reordering, presets via header, browser events, jobs merged with file availability, pagination, per-project separation, deletion incl. job files, restart restore, logging never breaks an action); Vitest `lib/activity.test.ts`; Playwright Activity flow (document + job + export logged in order, filter, open results, separate per project) and sidebar name/logo/session label.

## 0.10.0: Social images are jobs, new app icon (2026-12-07)
- **Fixed: Social / OG Image downloaded straight away** instead of showing results like the other tools, and its images weren't counted in **Jobs**. *Create image* / *Create card* now run as a job in the current project: a **Results** panel with the file, size, warnings (e.g. "enlarged, may look soft") and **Download** / *Download all (ZIP)*, a notification when it's ready, and an entry in the Jobs tray and history (reopen it any time). The live template preview is unchanged.
- API: `POST /api/tools/social-image/crop-job` and `/template-job` (multipart → job). The direct `/crop` and `/template` endpoints remain (the preview uses `/template`).
- Frontend: `useFormJob(toolId)` for job tools without an upload step. Results tables: no "before/after" button when there's no original to compare; no "0 B →" for generated files; download buttons have accessible names.
- **New app icon:** a globe with a lightning bolt (blue tile, amber bolt) replaces the default Vite logo, as an SVG favicon plus `favicon.ico` and `apple-touch-icon.png` fallbacks (built with the app's own Favicons tool) and a matching `theme-color`. Removed the unused Vite starter `icons.svg`.
- **Fixed (found while testing): random "Path escapes the allowed folder" failures** on Windows when a job wrote several files into a new subfolder at once (e.g. Watermark/Batch Optimizer with folders; roughly 1 in 20 runs). The path-safety check called `resolve()` on paths whose folders another thread was creating, which can briefly return a different form. It's now a purely lexical check (normalize `..`, compare against the resolved base): same protection, no race. Regression test reproduces it with 8 threads (the old code failed 10/10 runs).
- Tests: pytest for both job endpoints (result file, size/format, warning, project + Jobs/history, ZIP, bad input → 415/422); Playwright: crop and template create a result, count in Jobs, download single file + ZIP, reopen from Jobs; favicon served and not Vite's.

## 0.9.1: Projects are fully separate (2026-12-07)
- **Fixed:** after finishing a job (Batch Optimizer, Responsive Set, Watermark…) and switching projects, the page still showed the previous project's files, results and download. Cause: the job id stayed in the URL (`?job=`) and the file list lived in the page, which wasn't reset. Now **switching projects starts every page fresh**: files, uploads, results, previews and unsaved settings are cleared, the job id is dropped, and an open document (style guide, sitemap, wireframe) goes back to that tool's list for the new project (autosave flushes first). Dashboard hand-off files are cleared too.
- Links into another project (Back button, old URL) no longer show its work: another project's job isn't displayed, and another project's document shows *"This sitemap is in another project"* with **Switch to …** (which opens it in its own project).
- The style guide pickers in **Wireframes** and the **Social / OG template** now list only the active project's style guides (an existing link to another project's guide keeps working and is labelled).
- Presets stay shared across projects, as before.
- Tests: `lib/projectScope.test.tsx` (10 tests); Playwright regression for the reported steps (job in A → switch to B is empty; same in Watermark; A's job reopens from Jobs in A, but its URL shows nothing in B) and for documents from another project.

## 0.9.0: In-app dialogs and notifications (2026-12-07)
- **No more browser pop-ups.** Every confirmation and text prompt is now an in-app dialog: new project, delete project/preset/document/folder/wireframe/frame/sitemap pages, rename, new folder. Dialogs explain what will happen, validate names (empty or too long) with a message, close with Esc, and put the focus on **Cancel** for anything destructive.
- **Notifications (toasts)** for the results of actions: projects (created, renamed, archived with **Undo**, restored, deleted), presets (saved, updated, pinned, deleted), documents (renamed, duplicated, deleted), wireframe tree (folder created, moved, linked/unlinked, built from sitemap with counts, deleted), sitemap pages deleted (with **Undo**), wireframe frames deleted (with **Undo**), *Create a wireframe for this page*, Handoff Kit downloaded. Failures show a red notification with the reason.
- **Job notifications:** when a job you started finishes: *finished* (green), *finished with problems* (amber, names the first failed file), *finished with notes* (blue, shows the first warning, e.g. upscaled / target size not reached), *failed* or *nothing could be processed* (red). Multi-file jobs get a **Download all (ZIP)** button. Jobs that fail to start (e.g. upload errors) also notify.
- Undo buttons in notifications only undo the deletion itself: if you've edited since, they say so and point to Ctrl/⌘+Z instead of undoing something else.
- Shared `Modal` now stacks (Escape closes only the top dialog, e.g. a confirmation over *Manage projects*) and returns focus to where it was.
- Tests: `lib/feedback.test.tsx` (17 tests); project tests use the in-app dialogs; every Playwright test now fails if the app opens a native browser dialog; e2e checks key toasts (job finished + ZIP button, project created/deleted, folder created, moved, built from sitemap, Handoff Kit, sitemap Undo). See ADR 012.

## 0.8.0: More wireframe sections, delete pages from the sitemap outline (2026-12-07)
- **13 new wireframe sections** for other kinds of sites, each laid out for desktop, tablet and mobile:
  - *Local business:* Opening hours, Location & map, Menu / price list, Team
  - *Events:* Event schedule, Event details (countdown + tickets), Speakers
  - *Shop:* Product carousel, Product grid (filters, sort, load more), Product detail (gallery, options, add to cart), Categories
  - *Content:* Blog posts, Stats
- **Section library** is grouped (General, Local business, Events, Shop, Content) and has a **filter** box that also matches keywords (*hours of operation*, *ecommerce*, *agenda*…).
- **Fixed:** the Logo row overlapped its logos on tablet (6 logos didn't fit 768px); tablets now show 4.
- **Sitemap outline: delete pages in place.** Each row has a trash icon (on hover, always on the selected row), and there's a **Delete** button under the outline for the selected page. Pages with sub-pages ask first; Ctrl/⌘+Z undoes; the home page can't be deleted. The details panel's **Delete page** uses the same confirmation.
- Tests: new template-quality test (no two elements partly overlap, at 1440/1024/768/375, for every template; this is what caught the Logo row bug), groups and filter; Playwright for outline delete (row, toolbar, confirm, undo, home protected) and the grouped/filtered library.

## 0.7.0: Wireframe folders, subpages and sitemap links (2026-12-07)
- **Wireframes are now a tree** instead of a card grid: **folders**, **pages and subpages** (any wireframe can have subpages), with thumbnails, collapse/expand, item counts.
- **Drag & drop** to reorder or nest (drop on a row's edge = before/after, middle = inside; a drop zone moves items to the top level). **⋯ → Move to…** does the same without a mouse.
- **Sitemap links on the wireframes side:** linked rows show a badge (*Main site · /about/team*) that opens the sitemap. **⋯ → Link to a sitemap page…** links/unlinks (one page per wireframe; the page becomes *Wireframed*). Folders can be linked to a whole sitemap.
- **Build from sitemap:** one click creates a folder named after the sitemap and a linked wireframe per page, nested like the sitemap. Existing linked wireframes are moved into place, not copied, so it can be re-run after adding pages.
- The wireframe editor's top bar shows where the wireframe lives (folders/parent pages) and its sitemap page.
- Deleting a folder or a page with subpages never deletes what's inside (it moves up a level). Deleting a wireframe also removes sitemap links to it.
- **Sitemap Planner:** the wireframe picker shows folder paths (*Main site / About / Team*); *Create a wireframe for this page* puts it in the sitemap's folder when it has one.
- **Handoff Kit:** wireframes keep their folders in the ZIP (`wireframes/Main site/About/Team.json`); names are made unique per folder.
- API: documents have `parent_id` and `sort_order`; new kind `wireframe-folder`; PATCH `move_parent`/`sort_order`, with validation (no cycles, no folders inside wireframes, same project). Moving doesn't count as an edit. Existing databases get the new columns automatically; existing wireframes appear at the top level in creation order. See ADR 011.
- Tests: pytest `test_api_wireframe_tree.py` (ordering, moves, invalid moves, delete/duplicate placement, project moves, migration); Vitest `tree.test.ts` (25 tests) + Handoff Kit folder layout; Playwright `wireframe-tree.spec.ts` (build from sitemap incl. re-run, drag into folder, Move to…, link, subpage, delete keeps contents).

## 0.6.0: Archive and delete projects (2026-12-07)
- **New: Manage projects…** (bottom of the project picker): rename, **archive** (hide from the picker, keep all work), **restore**, and **delete** projects. Each project shows its document and job counts.
- **Delete** now really cleans up: the project's documents and job history are deleted with it (before, they were left behind pointing at a missing project, and could reappear if SQLite reused the id). The confirmation names exactly what will be lost. Presets are kept and unlinked. Refused (with an explanation) while one of the project's jobs is running.
- Archiving or deleting the current project switches to **No project**; so does opening the app when the remembered project has been archived.
- Projects are sorted by name ignoring case.
- API: `GET /api/projects?archived=false|true|all` (default active only) with `archived`, `archived_at`, `documents`, `jobs`, `presets`; `PATCH /api/projects/{id}` accepts `archived`.
- Database: new `project.archived_at` column, added automatically to existing databases on startup (`ADDED_COLUMNS` / `_migrate()` in `core/db.py`). No data loss, no need to delete `app.db`. See ADR 010.
- Tests: pytest `test_api_projects.py` (archive/restore, counts, delete cascade, 409, migration of an old database); Vitest `lib/projects.test.tsx` (warning text, dialog actions, picker fallback); Playwright archive → restore → delete flow.

## 0.5.1: Wireframes fix (2026-12-07)
- **Fixed:** dragging a section's resize handle moved only the handle; the section stayed the same size until the mouse was released, then jumped. The section now resizes live while dragging (snapped to the grid, sections below follow), and the handle stays on the section's bottom edge instead of running ahead of it.
- One drag is still one undo step.
- Height rules (grid snap, 64px minimum, never cutting off elements) moved into a pure `resizedSectionHeight()` in `wireframes/model.ts`, with unit tests.
- Regression test (Playwright) checks the height *while the mouse button is still down*, that the handle sits on the edge, that release doesn't jump, and that Ctrl+Z undoes the whole drag.

## 0.5.0: Phase 5: Handoff Kit (2026-12-07)

### Tools
- **Handoff Kit:** one ZIP per project for a developer or AI agent. Lists the active project's style guides, sitemaps and wireframes (all ticked by default), optional extra assets (folders kept) and developer notes. The ZIP contains `README.md` (index + notes), `style-guide/<name>/` (STYLE_GUIDE.md, tokens.json, theme.css, tailwind.css, tailwind.config.js), `sitemap/<name>.md` + `.svg`, `wireframes/<name>.json` + preview JPEG, and `assets/`.
- **Sitemap diagram (polish):** the SVG/PNG export now has a status legend explaining the colored bar on each page, and is always wide enough to show it.

### Fixed
- Handoff Kit: documents with the same name (e.g. two "Untitled style guide"s) overwrote each other in the ZIP, so only one was kept. Names are now made unique per kind ("Untitled style guide (2)"). Names that would be empty, `.`/`..` or end in a dot become valid folder names.

### Platform
- Kit assembly is a pure `tools/handoff-kit/model.ts` (`buildKit`, `uniqueNames`, `safeName`) on top of the editors' existing exporters and `POST /api/export/zip`; no backend tool package. See ADR 009.

### Tests & docs
- Vitest: `handoff-kit.test.ts` (layout, duplicate names, safe paths, README, assets, old/missing data); sitemap legend test.
- pytest: `/api/export/zip` with the Handoff Kit's layout (nested names with spaces/parentheses, data-URL JPEG, nested assets, UTF-8 README).
- Playwright: Handoff Kit tests run in their own project (the old test failed when earlier specs had left style guides in "No project") and unpack the ZIP to check files, notes and assets; plus an "untick leaves it out / nothing ticked disables the button" test. New `readZip()` helper.
- User guide for Handoff Kit rewritten (Step by step, Settings explained, ZIP contents); added to the guide index. ARCHITECTURE, ADDING_A_TOOL, API and TESTING updated; ROADMAP marks Phase 5 done.
- Tests: pytest 256 (+1 slow AI test), Vitest 160, Playwright 30.

## 0.4.1: Sitemap fix (2026-12-06)
- **Fixed:** holding Backspace on an empty page name deleted the page and then kept erasing the parent page's name.
- **Fixed:** after that, typing in any other page jumped the cursor back to the first page after one character. Cause: the outline kept a "focus this page" target and re-applied it after every change; it's now used once and cleared.
- **Changed:** Backspace never deletes pages (use **Delete page** in the details panel). Leaving a name empty restores the name it had before editing; new pages left empty become "Untitled page". Same rule in the details panel's Title field.
- Regression test reproduces the exact steps (clear a name, hold Backspace, then type in other pages).

## 0.4.0: Phase 4: Design tools (2026-12-06)

### Tools
- **Style Guide:** section-by-section editor (Brand, Colors, Typography, Spacing & shape, Components, Guidelines) with a live preview that follows the section being edited. OKLCH shade scales, semantic color tokens, modular type scale (or hand-edited), Google Fonts preview, component specs, do/don't lists, automatic WCAG contrast audit (with a sidebar badge). Exports: STYLE_GUIDE.md (agent-oriented), tokens.json (DTCG), theme.css, Tailwind v4 `@theme`, Tailwind v3 config; ZIP download.
- **Sitemap Planner:** keyboard-first outliner (Enter/Tab/Shift+Tab/Alt+↑↓/↑↓/Backspace, undo/redo), auto URL paths with custom slugs, page types, statuses with a progress bar, notes, wireframe linking (create + open), fit-to-width diagram view; PNG/SVG/Markdown export.
- **Wireframes:** Konva canvas with breakpoint frames side by side, 13 grid-aware section templates (live mini-previews), auto-stacking sections with resize handles, 8 element types, drag with smart guides + grid snapping, snapped resize, double-click text editing, type-scale text styles from a linked style guide, Light/Muted/Dark sections, breakpoint generation that keeps your text, undo/redo, keyboard shortcuts, zoom/pan/fit, PNG/PDF/JSON export, list thumbnails.
- **Social / OG Template:** "Use a style guide" applies brand colors (and the heading font when installed).

### Platform
- Documents API (`/api/documents`) with per-project lists, duplicate, autosave-friendly PATCH; export helpers (`/api/export/zip`, `/api/export/pdf`).
- Frontend: `DocumentList`, `EditorShell` (inline rename, save status), `useAutosave` (debounce, flush on close, unload warning), `useHistory` (undo/redo with coalescing), `RadioCards`-style patterns reused.
- Default style guide focus color changed to meet WCAG's 3:1 for focus indicators (caught by the new audit).
- New dependencies: konva, react-konva. See ADR 008.

## 0.3.1: Logo tools usability (2026-12-06)
- **Clear background choices:** each option explains itself in the panel ("Remove background: automatic" (recommended), "Remove a specific color", "Smart cut-out (AI)" with a plain explanation of what the AI does, "Keep background"). Fine-tuning sliders tucked into an expandable section.
- **Transparency guarantee:** Logo Prep shows an export check ("Background will be removed: the exported files are transparent", confirmed on the preview with the % of the image that is transparent, or a warning if nothing was removed). The preview states the transparent share; the results table marks each file "✓ Transparent background".
- **New "Tint" color mode ("goldscale"):** like grayscale but in shades of the chosen color; the logo's main tone becomes exactly the chosen color, darker/lighter parts become shades/tints. Works on raster and SVG. The previous flat recolor is now called **Solid**. Color options show preview chips.
- **Logo Cloud live preview:** the preview regenerates automatically as settings change (debounced); prepared logos are cached per look settings so sizing changes are near-instant. "Export logo files" builds the final ZIP.
- Uploads are shared when several requests need them at once (no duplicate uploads from live previews).
- API: `POST /api/tools/logo-cloud/preview`; Logo Prep preview header `X-Studio-Transparent`; Logo Prep results include `transparent`.

## 0.3.0: Phase 3: Brand tools (2026-12-06)

### Tools
- **Logo Prep:** background removal (Auto edge-color detection, Pick color, AI via rembg), soft halo-free edges, "only remove outside background", recolor (grayscale / one color / invert), opacity, trim + padding. SVGs stay vector (colors rewritten, viewBox trimmed). Live preview on transparent/light/dark.
- **Logo Cloud:** optical balancing (equal visual area + ink-density compensation, max width/height), one look for all logos, retina export, HTML + Tailwind snippets, real-size preview.
- **Favicons & App Icons:** favicon.ico (16/32/48), icon.svg, apple-touch-icon, Android 192/512, maskable icon, site.webmanifest, `<head>` snippet; browser-tab and home-screen previews.
- **Colors:** palette extraction (ignores transparency, optional white/black skip), OKLCH 50–950 shade scales with WCAG badges, Tailwind/CSS/DTCG token export, contrast checker with same-hue fix suggestions.
- **SVG Tools:** scour optimization, global color replacement, currentColor mode, remove dimensions, React TSX/JSX components.
- **Fonts:** WOFF2/WOFF/TTF conversion, Latin / Latin Extended / custom subsetting, kerning & ligatures kept, variable-font detection, combined `@font-face` CSS with unicode-range, live preview.

### Platform
- SVG accepted wherever images are (rendered with resvg; upload previews work for SVG).
- New core modules: `core/svg.py`, `core/background.py`, `core/recolor.py`. Jobs gain `extra` for tool output (snippets, CSS).
- Frontend: `useToolJob` hook, `OutputFiles`, `PreviewSurface`, `lib/color.ts`; the Jobs tray updates as soon as a job starts.
- `/api/health` reports `svg` and `ai_background` support.
- E2E runs now always start from a fresh data folder (fixes flaky leftovers between runs).
- New dependencies: numpy, resvg-py, scour, fonttools, brotli, rembg[cpu]. See ADR 007.
- Tests: pytest 242 (+1 slow AI test), Vitest 74, Playwright 21.

## 0.2.1: Fixes (2026-12-06)
- **Jobs are now per project.** The Jobs tray and Dashboard "Recent jobs" only show jobs run in the active project; "No project" shows unassigned jobs. API: `GET /api/jobs` and `/api/jobs/history` accept `?project=<id>|none`.
- **Fixed broken crop image** in Social / OG Image when files were handed over from the Dashboard. Cause: `useObjectUrl` revoked the image's blob URL during React StrictMode's mount → unmount → remount check. Revoking is now delayed and cancelled if the URL is still in use. (Also prevented the same issue in the Template/Watermark previews.)
- Regression tests: pytest (job filtering), Vitest (`useObjectUrl` under StrictMode), Playwright (Dashboard → crop image renders; jobs per project).

## 0.2.0: Phases 1 & 2 (2026-12-06)

### Foundation
- App shell: grouped sidebar driven by `tools/registry.ts`, ⌘K/Ctrl+K command palette (tools + presets), "How to use" drawer showing `docs/user-guide`, dashboard with universal drop zone + tool suggestions, pinned presets, recent jobs, jobs tray, project (client) switcher, backend-offline banner.
- Backend core: chunked folder-aware uploads, background job runner with per-file error isolation, ZIP downloads, SQLite (projects, presets, job history), automatic 24 h cleanup, path-traversal protection, HEIC input, EXIF auto-rotation.
- Tooling: `npm run setup | dev | start | test | lint`; venv-aware Python runner (`scripts/py.mjs`).
- Tests: pytest (158), Vitest (37), Playwright (12).

### Tools
- **Batch Optimizer:** resize (fit / fill & crop / fit & pad / stretch / percent, no-upscale), convert (JPG/PNG/WebP/AVIF), quality or target file size, PNG palette reduction, metadata stripping, color profiles, rename patterns, before/after compare, presets.
- **Responsive Set:** multiple widths × formats, `<picture>`/`srcset` snippet, LQIP data URI, BlurHash.
- **Social / OG Image:** Upload & Crop (draggable fixed-ratio crop, zoom, smart crop, link-card preview, size presets) and Template (solid/gradient/photo backgrounds, left/centered/split layouts, auto-fitting title, logo, fonts, presets).
- **Watermark:** text or logo, 9 positions or tiled, opacity/size/angle/spacing, live preview, batch output.
