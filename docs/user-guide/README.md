# Web Studio Toolkit: Getting Started

Web Studio Toolkit is your personal control panel for the "behind the scenes" web design work: optimizing images, social cards, watermarks, logo prep, logo clouds, favicons, colors, SVGs, fonts, style guides, sitemaps and wireframes, and bundling it all up for the developer.

It runs **only on your computer**. Nothing is uploaded to the internet.

---

## Starting the app

1. Open a terminal in the project folder (`Tool Suite`).
2. Run:

   ```
   npm run dev
   ```

3. Open **http://localhost:5173** in your browser.

To stop it, press `Ctrl + C` in the terminal.

> **First time on a new computer?** Follow the one-time setup in the main `README.md` at the project root. It takes about 3 commands.

---

## A quick tour

| Area | What it does |
|---|---|
| **Sidebar (left)** | Every tool, grouped into **Images**, **Brand**, **Design** and **Handoff**. Grey tools marked *soon* are planned. |
| **Search bar / `Ctrl + K`** | Jump to any tool or saved preset by typing, e.g. "webp" or "og image". |
| **Project picker (top left)** | Choose which client you're working on. Everything you see belongs to that project: jobs, documents, the Jobs list and the Dashboard (**No project** shows work that isn't in any project). **Switching projects starts the page fresh**: files you added, results and unsaved settings from the other project are cleared, and an open document goes back to the list (it's saved automatically first). To get back to an earlier job, switch back and open it from **Jobs**. Presets are the one thing shared across all projects. Pick **+ New project…** to add one, or **Manage projects…** to rename, archive or delete them. |
| **How to use (top right of each tool)** | Opens the guide for the tool you're in (this panel). |
| **Jobs · this session (bottom of sidebar)** | Jobs run in the current project **since the app was started**, with a count. Click one to reopen its results. It starts empty each time you start the app; everything older is in **Activity**. |
| **Activity (sidebar)** | The current project's complete log, newest first. See below. |
| **Dashboard** | Drop any files and it suggests which tools can handle them. It also lists pinned presets and recent jobs. |

### Two kinds of tools
- **File tools** (Images, Brand): add files → pick settings → run → download.
- **Editors** (Style Guide, Sitemap, Wireframes): create a document, edit it, and it **saves automatically** (the status next to the name says *Saved*). Documents belong to the selected project and are listed with previews when you open the tool.
- **Handoff Kit**: collects the current project's documents (plus any extra files) into one ZIP for a developer.

### File tools work the same way

1. **Add files** (drag and drop, *Choose files*, or *Choose folder*).
2. **Pick settings** in the panel on the right. Use **Presets** to save settings you reuse.
3. **Run**, then review the results and **Download** a single file or everything as a ZIP.

---

## Managing projects

Pick **Manage projects…** at the bottom of the project picker. Each project shows how many documents and jobs it has.

| Action | What happens |
|---|---|
| **Rename** (pencil) | Type the new name, press **Enter** (or **Esc** to cancel). |
| **Archive** | Hides the project from the picker. **Nothing is deleted**: its style guides, sitemaps, wireframes and job history are kept. Use this for finished clients. |
| **Restore** | Brings an archived project back into the picker (listed under **Archived**). |
| **Delete** | Removes the project **for good**, together with its documents and job history. You'll see exactly what will be deleted and must confirm. Presets are kept (they're shared by all projects). Use this for projects made by accident. |

- If you archive or delete the project you're working in, the picker switches to **No project**.
- To see or export an archived project's work (e.g. in the Handoff Kit), **restore** it first.
- A project can't be deleted while one of its jobs is still running; wait for it to finish.

---

## Activity: the project's log

**Activity** (in the sidebar, under Dashboard) lists everything done in the current project, **newest first and grouped by day**. It's kept when you close and restart the app.

- **Jobs:** every finished job, e.g. *"Watermark: 12 files done"* or *"Batch Optimizer: 10 files done, 2 failed"*. **Open results** reopens it, even after a restart, for as long as its files are kept (24 hours). After that the entry stays in the log, marked *files removed*.
- **Documents:** style guides, sitemaps, wireframes and folders created, renamed, duplicated, moved and deleted. Edits are grouped: lots of autosaves within half an hour show as one *"Edited …"* entry with the number of saves. **Open** takes you to the document.
- **Exports:** Handoff Kits, style guide ZIPs, sitemap and wireframe exports.
- **Presets** saved, updated, pinned and deleted (while you were in this project), and the **project** itself: created, renamed, archived, restored.

Use the tabs at the top (**Everything · Jobs · Documents · Exports · Presets · Project**) to filter, and **Show older** at the bottom to go further back. Each project has its own log; deleting a project deletes its log too. The Dashboard's **Recent jobs** comes from the same history, so it doesn't empty when you restart.

---

## Notifications and confirmations

- **Notifications** pop up at the bottom right after you do something: a project created, a preset saved, a page deleted, a wireframe moved. They close by themselves (hover over one to keep it open, or click **×**).
- **When a job finishes** you get a notification even if you've scrolled away: green when everything worked, amber if some files failed (it names the first problem), blue *"finished with notes"* when there's something to know (for example an image was upscaled or a target size wasn't reached), and red if nothing could be processed. If there are several files, it has a **Download all (ZIP)** button.
- Some notifications have an **Undo** button, for example after deleting a sitemap page or a wireframe frame, or archiving a project.
- **Questions** ("Delete this?", "Name of the new project?") open as a small window in the app. Press **Enter** to confirm, **Esc** to cancel. Deleting things uses a red button, and **Cancel** is selected first, so pressing Enter by accident never deletes anything.

---

## Presets

Presets save a tool's settings so you can reuse them, e.g. *"Blog hero: WebP 1600px q80"*.

- **Save:** set things up, then click **+ Save current settings as preset**.
- **Load:** pick one from the **Load a preset…** dropdown.
- **Pin 📌:** pinned presets appear on the Dashboard for one-click access.
- **Update 💾:** overwrites the selected preset with the current settings.

---

## Where do my files go?

- Uploaded files and results are stored temporarily in the `data/` folder in the project, and **deleted automatically after 24 hours**.
- Always **download** what you want to keep.
- Results stay available for 24 hours, also after restarting the app: reopen them from **Activity**.

---

## Tools available now

- [Batch Optimizer](batch-optimizer.md): resize, convert and compress lots of images at once.
- [Responsive Set](responsive-set.md): make every size of an image plus the `<picture>` code.
- [Social / OG Image](social-image.md): crop a photo to 1200×630, or design a link-preview card.
- [Watermark](watermark.md): stamp text or a logo on client proofs.
- [Logo Prep](logo-prep.md): remove backgrounds, recolor (gray/white/one color) and trim logos.
- [Logo Cloud](logo-cloud.md): balance a set of logos for a "trusted by" row, with the HTML snippet.
- [Favicons & App Icons](favicons.md): favicon, Apple/Android icons, manifest and `<head>` code from one logo.
- [Colors](colors.md): palettes from images, 50–950 shade scales, WCAG contrast checks.
- [SVG Tools](svg-tools.md): optimize, recolor and convert SVGs to React components.
- [Fonts](fonts.md): WOFF2 conversion, subsetting and `@font-face` CSS.
- [Style Guide](style-guide.md): colors, type, spacing and components, exported as STYLE_GUIDE.md, tokens, CSS and Tailwind.
- [Sitemap Planner](sitemap.md): plan pages as a tree (keyboard outliner + diagram), linked to wireframes.
- [Wireframes](wireframes.md): stack ready-made sections on a snap grid; export PNG/PDF.
- [Handoff Kit](handoff-kit.md): one ZIP with a project's style guides, sitemaps, wireframes, assets and a README.

Something not working? See [Troubleshooting](troubleshooting.md).
