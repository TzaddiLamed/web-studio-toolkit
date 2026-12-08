"""POST /api/tools/colors/extract: palette from an image."""
from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ...core.imaging import ImageError
from .service import extract_palette

TOOL_ID = "colors"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("/extract")
async def extract(
    file: UploadFile = File(...),
    count: int = Form(6, ge=1, le=16),
    ignore_white_black: bool = Form(False),
):
    try:
        colors = extract_palette(await file.read(), count, ignore_white_black)
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    return {"colors": colors}
