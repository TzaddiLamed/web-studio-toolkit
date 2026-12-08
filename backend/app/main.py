"""Web Studio Toolkit API.

Run (from the project root):  npm run dev
or directly (venv active, inside backend/):  uvicorn app.main:app --reload --port 8765

Interactive API docs: http://127.0.0.1:8765/docs
"""
from __future__ import annotations

import logging
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .core import storage
from .core.config import APP_VERSION, settings
from .core.db import init_db
from .routes import jobs as jobs_routes
from .routes import activity, documents, exports, library, system, uploads
from .tools.batch_optimizer.router import router as batch_optimizer
from .tools.colors.router import router as colors
from .tools.favicons.router import router as favicons
from .tools.fonts.router import router as fonts
from .tools.logo_cloud.router import router as logo_cloud
from .tools.logo_prep.router import router as logo_prep
from .tools.responsive_set.router import router as responsive_set
from .tools.social_image.router import router as social_image
from .tools.svg_tools.router import router as svg_tools
from .tools.watermark.router import router as watermark

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

# ---- Register tool routers here when adding a tool (see docs/developer/ADDING_A_TOOL.md)
TOOL_ROUTERS = [
    # Phase 2: images
    batch_optimizer, responsive_set, social_image, watermark,
    # Phase 3: brand
    logo_prep, logo_cloud, favicons, colors, svg_tools, fonts,
]


def _cleanup_loop() -> None:
    while True:
        try:
            storage.cleanup_old()
        except Exception:  # noqa: BLE001
            logging.getLogger("studio").warning("cleanup failed", exc_info=True)
        time.sleep(3600)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_dirs()
    init_db()
    threading.Thread(target=_cleanup_loop, daemon=True, name="cleanup").start()
    yield


app = FastAPI(title="Web Studio Toolkit API", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Studio-Warning", "X-Studio-Transparent", "Content-Disposition"],
)

for r in (system.router, uploads.router, jobs_routes.router, library.router, documents.router, exports.router, activity.router, *TOOL_ROUTERS):
    app.include_router(r)


# ---- Serve the built frontend (npm start). In dev, Vite serves it instead.
@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(404, "Unknown API route")
    dist = settings.frontend_dist
    if not dist.exists():
        raise HTTPException(404, "Frontend not built. Use `npm run dev`, or `npm run build` first.")
    try:
        candidate = storage.resolve_inside(dist, full_path) if full_path else dist / "index.html"
    except ValueError:
        raise HTTPException(404)
    if candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(dist / "index.html")
