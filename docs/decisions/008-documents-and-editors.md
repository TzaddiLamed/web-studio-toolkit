# 008: Documents, autosave, and the editor stack

**Context.** Phase 4 tools (Style Guide, Sitemap, Wireframes) are *editors*: you work on something over time, rather than running a job on files.

**Decisions.**
- **One `Document` table** (`kind`, `name`, `project_id`, `data` JSON, timestamps) for all editors, with generic CRUD at `/api/documents`. Each tool owns its JSON shape in `frontend/src/tools/<tool>/model.ts` (with a `normalize…()` that fills missing fields, so old documents keep opening after the shape grows). Data is limited to 5 MB per document.
- **Autosave instead of a Save button** (`useAutosave`): saves ~0.7 s after the last change, shows *Unsaved → Saving… → Saved*, flushes pending changes when the editor closes (`fetch(..., {keepalive})`) and warns before closing the tab. A small `preview` object (swatches, page count, thumbnail) is stored inside `data` so list cards are recognisable without loading whole documents.
- **Undo/redo via immutable snapshots** (`lib/history.ts`): every edit produces a new object; rapid edits with the same key (typing in one field, arrow nudges) merge into one step. Simple and reliable at this document size.
- **Pure models.** Tree operations (sitemap), templates/snapping (wireframes), and token generation/exports (style guide) are pure functions, so they're unit-tested without a browser.
- **Wireframe canvas: Konva (react-konva).** Free and MIT-licensed, fast, with built-in transform handles and hit-testing. (tldraw's SDK requires a license for production use; a DOM-based canvas would be slower and harder to export.) Exports render frames with `toDataURL`, hiding editor-only nodes (named `no-export`); PDFs are assembled by the backend (`/api/export/pdf`).
- **Style guide exports are generated in the browser** (instant preview of each file); the backend only zips them (`/api/export/zip`).
- **Sections, not free-form pages.** Wireframes stack sections automatically and text uses type-scale presets. That's faster than a blank canvas (the "Canva tedium" this project set out to remove), and free positioning inside sections keeps the control.

**Consequences.** Adding another editor is cheap (DocumentList + EditorShell + useAutosave + useHistory). There's no real-time collaboration and no server-side versioning; if that's ever needed, add a `DocumentVersion` table (an ADR). Konva text measurement differs slightly from the browser's, so text heights are estimated (`estimateTextHeight`) and kept on the 8px grid.
