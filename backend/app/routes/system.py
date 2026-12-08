"""Health check, capabilities and font list."""
from __future__ import annotations

from fastapi import APIRouter
from PIL import features

from ..core import background, fonts, imaging, svg
from ..core.config import APP_VERSION

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health():
    return {
        "status": "ok",
        "version": APP_VERSION,
        "features": {
            "webp": bool(features.check("webp")),
            "avif": bool(features.check("avif")),
            "heic": imaging.HEIC_SUPPORTED,
            "svg": svg.SVG_RENDER_SUPPORTED,
            "ai_background": background.AI_AVAILABLE,
        },
    }


@router.get("/fonts")
def list_fonts():
    """Fonts available for drawing text (Social templates, Watermark)."""
    return [{"id": f.id, "name": f.name} for f in fonts.list_families()]
