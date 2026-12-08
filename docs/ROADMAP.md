# Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: app shell (sidebar, ⌘K, dashboard, help drawer, jobs tray, projects), FastAPI core (uploads, jobs, presets, SQLite), test harnesses, docs | ✅ Done (v0.2.0) |
| 2 | Images: **Batch Optimizer**, **Responsive Set**, **Social / OG Image** (crop + template), **Watermark** | ✅ Done (v0.2.0) |
| 3 | Brand: **Logo Prep**, **Logo Cloud**, **Favicons & App Icons**, **Colors**, **SVG Tools**, **Fonts** | ✅ Done (v0.3.0) |
| 4 | Design: Style Guide generator (→ STYLE_GUIDE.md, tokens.json, CSS, Tailwind), Sitemap Planner, Wireframe Creator (Konva canvas, snap grid, section blocks, type-scale presets linked to the style guide). Social template gains "use style guide colors/fonts". | ✅ Done (v0.4.0) |
| 5 | Handoff Kit (one ZIP per project: style guides, sitemaps, wireframes, assets, README index) + polish pass (sitemap diagram status legend) | ✅ Done (v0.5.0) |

## Ideas parked for later
- URL screenshot tool (Playwright) at all breakpoints, for before/after and client reviews
- Page-weight audit: paste a URL and list oversized or legacy-format images
- CLI (`typer`) and a "watch folder" that auto-optimizes dropped files
- Tauri desktop wrapper (native window/icon, no browser tab)
- Dark mode for the app UI (tokens are already centralized in `frontend/src/index.css`)
- Animated GIF/WebP support in the Batch Optimizer (currently uses the first frame)
- Wireframes: multi-select & group, components/symbols, comments for client feedback
- Sitemap: drag-and-drop reordering in the diagram
- Style guide: import tokens from an existing tokens.json / Tailwind config
- Logo Cloud: a combined SVG sprite / CSS grid export
- Fonts: variable-font instancing (pick specific weights from a variable font)
