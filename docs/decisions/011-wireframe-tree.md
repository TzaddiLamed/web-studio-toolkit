# 011: Wireframe folders, subpages and sitemap links

**Context.** Wireframes were a flat grid, which gets hard to navigate once a site has dozens of pages. The user wanted folders, pages with subpages, and clear links between wireframes and the sitemap. Sitemap pages already stored `wireframeId`, but the Wireframes side knew nothing about it.

**Decisions.**
- **Hierarchy lives in database columns** (`Document.parent_id`, `sort_order`), not in the wireframe's JSON. The editor autosaves the whole `data` object, so a move written into `data` could be overwritten by an open editor a moment later. Columns also let the backend validate moves.
- **Folders are documents** of a new kind, `wireframe-folder`. That reuses CRUD, projects, project deletion and the list endpoint, and folders can carry small data (the linked sitemap). There's no separate folder table.
- **Pages can contain pages** (subpages), because a site's structure is naturally "About › Team". Folders hold anything, but a folder can't go inside a wireframe: that's the one rule that keeps the tree readable. The backend enforces it and also rejects cycles, cross-project parents and other kinds.
- **Fractional `sort_order`.** Dropping between two items uses the midpoint, so a move touches one row. Documents from before 0.7.0 fall back to their id (creation order). There's no renumbering pass; float precision allows a very large number of re-drops in one spot before it matters.
- **Deleting never cascades** down the tree. Children move up into the deleted item's place, so deleting a folder can't destroy work by accident (project deletion still removes everything, ADR 010).
- **The sitemap stays the single source of truth for links** (`page.wireframeId`). The Wireframes tree reads the project's sitemaps to draw badges, and links made there are written into the sitemap's data. A second copy of the link on the wireframe was rejected, because the two copies would drift apart. The trade-off: if the sitemap is open in another tab, its autosave can overwrite a link just made. The user guide and the Build dialog say so.
- **"Build from sitemap" is idempotent.** It reuses the folder linked to that sitemap and any wireframes pages already link to, so re-running it after adding pages fills in the gaps instead of duplicating.
- **Drag & drop uses native HTML5 DnD** (no new dependency), with "Move to…" as the keyboard/accessible path. Rows are ARIA `treeitem`s with `aria-level`.

**Consequences.** The Wireframes landing page no longer uses the shared `DocumentList` (other editors still do). The Handoff Kit mirrors the tree in its folder paths. If other editors ever need folders, the `parent_id`/`sort_order` columns and the `_check_parent` rules can be generalised by kind.
