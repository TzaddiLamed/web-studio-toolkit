# 001: Vite + React instead of Next.js

**Context.** The app is a local tool for one person. Python (FastAPI) is the server for all heavy work. Next.js's strengths (SSR, SEO, server components, API routes, edge deploys) don't apply, and its server layer would duplicate the Python backend.

**Decision.** Use Vite + React + TypeScript as a plain single-page app. Vite proxies `/api` to FastAPI in dev; FastAPI serves the static build in "production" (`npm start`).

**Consequences.** Simple mental model (one server, one SPA), very fast dev server, no framework conventions to fight. If a native desktop app is wanted later, the SPA can be wrapped with Tauri without changes.
