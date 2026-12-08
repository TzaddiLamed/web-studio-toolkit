# 009: The Handoff Kit is built in the browser

**Context.** Phase 5's Handoff Kit bundles a project's style guides, sitemaps and wireframes (plus extra files) into one ZIP. Every export it needs (STYLE_GUIDE.md, tokens, CSS, Tailwind, sitemap Markdown/SVG, wireframe JSON) already exists as a pure TypeScript function in the editors' `model.ts` / `exporters.ts`.

**Decisions.**
- **No backend tool package.** The kit loads each ticked document (`GET /api/documents/{id}`), runs the existing frontend exporters, and posts the result to the generic `POST /api/export/zip`. Re-implementing the exporters in Python would mean two copies of the same output drifting apart. This is a deliberate exception to the "backend `schemas.py`/`service.py`/`router.py`" part of the tool pattern; there's also no `settings.ts`, because the kit has no saved settings or presets.
- **Pure model.** Everything except fetching and downloading lives in `tools/handoff-kit/model.ts` (`buildKit`, `uniqueNames`, `safeName`) and is unit-tested. The backend's `safe_relpath` still sanitizes every path as a second line of defence.
- **Unique file names per kind.** Documents start with the same default name ("Untitled style guide"), so names are de-duplicated ("… (2)") instead of letting a later document silently overwrite an earlier one in the ZIP.
- **Wireframes ship as JSON + the stored list thumbnail.** Full-size PNG/PDF need the Konva stage, which only exists inside the Wireframes editor; the README points to that export instead.
- **Assets are read as base64** in the browser and sent in the same request. Fine for logos, fonts and optimized images; it's not designed for hundreds of megabytes.

**Consequences.** New document kinds become part of the kit by adding a branch in `buildKit`. If kits ever need large assets or server-side rendering (e.g. full-size wireframe PNGs without opening the editor), move assembly to a backend job (upload → job) and write a new ADR.
