"""Generic export helpers used by the editors (files are generated in the browser).

POST /api/export/zip  {name, files: {path: text}, binary: {path: base64}} -> .zip
POST /api/export/pdf  multipart images[] (PNG/JPG pages), name -> .pdf (one page per image)
"""
from __future__ import annotations

import base64
import binascii
import io
import re
import zipfile

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from PIL import Image
from pydantic import BaseModel, Field

from ..core.storage import safe_relpath

router = APIRouter(prefix="/api/export", tags=["export"])


def _filename(name: str, ext: str) -> str:
    base = re.sub(r"[^A-Za-z0-9 _.-]+", "", name).strip() or "export"
    return f"{base[:100]}.{ext}"


class ZipRequest(BaseModel):
    name: str = Field("export", max_length=200)
    files: dict[str, str] = Field(default_factory=dict)
    binary: dict[str, str] = Field(default_factory=dict, description="path -> base64 (data: URLs accepted)")


@router.post("/zip")
def make_zip(req: ZipRequest):
    if not req.files and not req.binary:
        raise HTTPException(400, "Nothing to export.")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for path, text in req.files.items():
            zf.writestr(safe_relpath(path), text)
        for path, b64 in req.binary.items():
            raw = b64.split(",", 1)[1] if b64.startswith("data:") else b64
            try:
                zf.writestr(safe_relpath(path), base64.b64decode(raw, validate=True))
            except (binascii.Error, ValueError):
                raise HTTPException(422, f"'{path}' isn't valid base64 data.")
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{_filename(req.name, "zip")}"'},
    )


@router.post("/pdf")
async def make_pdf(images: list[UploadFile] = File(...), name: str = Form("export")):
    pages = []
    for f in images:
        try:
            img = Image.open(io.BytesIO(await f.read()))
            img.load()
        except Exception:  # noqa: BLE001
            raise HTTPException(415, f"'{f.filename}' isn't an image.")
        if img.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", img.size, (255, 255, 255))
            rgba = img.convert("RGBA")
            bg.paste(rgba, mask=rgba.getchannel("A"))
            img = bg
        pages.append(img.convert("RGB"))
    buf = io.BytesIO()
    pages[0].save(buf, "PDF", save_all=True, append_images=pages[1:], resolution=144)
    return Response(
        buf.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{_filename(name, "pdf")}"'},
    )
