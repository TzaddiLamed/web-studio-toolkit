# Web Studio Toolkit

A personal control panel for the behind-the-scenes work of web design: image optimization, social cards, watermarks, logo prep, favicons, colors, SVGs, fonts, style guides, sitemaps, wireframes, and a Handoff Kit that bundles a project for the developer. Runs locally on your machine; nothing is uploaded anywhere.

- **Frontend:** Vite + React + TypeScript + Tailwind (`frontend/`)
- **Backend:** Python + FastAPI + Pillow, SQLite for presets/projects (`backend/`)
- **Docs:** `docs/`: start with the [User Guide](docs/user-guide/README.md)

---

## Quick start (every day)

```
npm run dev
```

Then open **http://localhost:5173**. Stop with `Ctrl + C`.

---

## First-time setup (new computer, or after a fresh clone)

Requirements: **Node.js 20+** and **Python 3.11+**.

```
npm run setup
```

This creates `backend/.venv` (if needed), installs the Python packages **into the virtual environment**, installs the npm packages, and downloads the browser used by the end-to-end tests.

<details>
<summary>Prefer doing it by hand? (same result)</summary>

```powershell
# Python: ALWAYS activate the virtual environment before installing
cd backend
python -m venv .venv                 # only if .venv doesn't exist yet
.venv\Scripts\Activate.ps1           # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cd ..

# JavaScript
npm install
npm --prefix frontend install
npm --prefix frontend exec playwright install chromium
```
</details>

> **"Module not found" errors?** The virtual environment wasn't used. Activate it (`backend\.venv\Scripts\Activate.ps1`) and run `pip install -r requirements-dev.txt` again. **Never** `pip install` without the venv active. (The npm scripts call `backend/.venv`'s Python directly, so `npm run dev` / `npm test` always use the venv.)

---

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start backend (port 8765) + frontend (port 5173) with auto-reload |
| `npm start` | Build the frontend and serve everything from the backend at http://localhost:8765 |
| `npm test` | Run **all** test suites (backend, frontend, end-to-end) |
| `npm run test:api` | Backend tests only (pytest) |
| `npm run test:web` | Frontend unit/component tests only (Vitest) |
| `npm run test:e2e` | End-to-end browser tests only (Playwright) |
| `npm run lint` | ESLint + TypeScript type check |

API docs (auto-generated, interactive): http://localhost:8765/docs while the app runs.

---

## Project map

```
Tool Suite/
├── README.md              ← you are here
├── CLAUDE.md              ← rules for AI coding agents working on this repo
├── package.json           ← root scripts (dev, test, setup…)
├── scripts/               ← py.mjs (runs venv Python), setup.mjs
├── docs/
│   ├── user-guide/        ← HOW TO USE the app (one page per tool)
│   ├── developer/         ← architecture, adding a tool, testing, API
│   ├── decisions/         ← why things are the way they are (ADRs)
│   ├── ROADMAP.md
│   └── CHANGELOG.md
├── backend/
│   ├── app/core/          ← shared: config, db, jobs, storage, imaging, fonts
│   ├── app/routes/        ← shared endpoints: uploads, jobs, presets, projects
│   ├── app/tools/<tool>/  ← one package per tool: schemas, service, router
│   └── tests/             ← pytest (unit/ + api/)
├── frontend/
│   ├── src/app/           ← shell: sidebar, top bar, ⌘K, dashboard, help drawer
│   ├── src/tools/         ← registry.ts + one folder per tool
│   ├── src/components/    ← shared UI (DropZone, PresetBar, JobResults…)
│   ├── src/lib/           ← API client, hooks, helpers
│   └── e2e/               ← Playwright tests
└── data/                  ← created at runtime: app.db, uploads, job outputs (git-ignored)
```

**Want to add or change a tool?** Read [docs/developer/ADDING_A_TOOL.md](docs/developer/ADDING_A_TOOL.md).

> **OneDrive note:** this folder lives in OneDrive. `node_modules`, `backend/.venv` and `data/` contain many files that OneDrive will try to sync. If syncing gets slow, exclude those folders or move the project out of OneDrive.
