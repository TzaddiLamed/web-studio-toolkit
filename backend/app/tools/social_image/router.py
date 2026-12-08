"""Social / OG image endpoints.

- `/crop-job` and `/template-job` create the final image as a **job** (like
  every other tool): it's counted in the Jobs tray and history, tagged with the
  project, and its result is shown with download buttons.
- `/crop` and `/template` return the image directly; the UI uses `/template`
  with `preview=true` for the live preview (and both stay for API users).
"""
from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from ...core.imaging import FORMATS, ImageError, load_image
from ...core.jobs import Job, jobs
from ..common import parse_settings, write_output
from .schemas import CropSettings, TemplateSettings
from .service import crop_to_size, render_template_bytes, suggest_box

TOOL_ID = "social-image"
router = APIRouter(prefix=f"/api/tools/{TOOL_ID}", tags=[TOOL_ID])


@router.post("/suggest-crop")
async def suggest_crop(file: UploadFile = File(...), width: int = Form(1200), height: int = Form(630)):
    """Returns the suggested crop box (in source pixels) for the given output size."""
    try:
        img = load_image(await file.read()).image
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    box = suggest_box(img, max(1, width), max(1, height))
    return {"source": {"width": img.width, "height": img.height}, "box": box.model_dump()}


@router.post("/crop")
async def crop(file: UploadFile = File(...), settings: str | None = Form(None)):
    s = parse_settings(CropSettings, settings)
    try:
        res = crop_to_size(await file.read(), s)
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    headers = {"Content-Disposition": f'attachment; filename="social-{s.width}x{s.height}.{FORMATS[s.format]["ext"]}"'}
    if res.upscaled:
        headers["X-Studio-Warning"] = "The selected area is smaller than the output size, so it was enlarged and may look soft."
    return Response(res.data, media_type=FORMATS[s.format]["mime"], headers=headers)


@router.post("/template")
async def template(
    settings: str | None = Form(None),
    background: UploadFile | None = File(None),
    logo: UploadFile | None = File(None),
    preview: bool = Form(False),
):
    s = parse_settings(TemplateSettings, settings)
    try:
        data = render_template_bytes(
            s,
            await background.read() if background else None,
            await logo.read() if logo else None,
            preview=preview,
        )
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    fmt = "jpeg" if preview else s.format
    return Response(
        data,
        media_type=FORMATS[fmt]["mime"],
        headers={"Content-Disposition": f'attachment; filename="social-card.{FORMATS[fmt]["ext"]}"'},
    )


# --------------------------------------------------------------------- jobs
UPSCALE_WARNING = "The selected area is smaller than the output size, so it was enlarged and may look soft."


def _start_single(project_id: int | None, input_path: str, input_bytes: int, render: Callable[[], tuple[bytes, list[str]]], out_name: str, fmt: str, width: int, height: int) -> dict:
    """One output image as a job: same results shape as the Batch Optimizer."""
    job = jobs.create(TOOL_ID, project_id)

    def one(_item) -> dict:
        data, warnings = render()
        write_output(job.output_dir, out_name, data)
        return {
            "index": 0, "input_path": input_path, "input_bytes": input_bytes,
            "output_path": out_name, "output_bytes": len(data),
            "width": width, "height": height, "format": fmt, "warnings": warnings,
        }

    def run(job: Job) -> None:
        jobs.map_items(job, [0], one)
        job.finish_zip()

    jobs.start(job, run)
    return job.to_dict()


@router.post("/crop-job", status_code=202)
async def crop_job(file: UploadFile = File(...), settings: str | None = Form(None), project_id: int | None = Form(None)):
    """Crop to the chosen size as a job. Warnings (e.g. upscaled) are in the result."""
    s = parse_settings(CropSettings, settings)
    data = await file.read()
    try:
        load_image(data)  # reject non-images right away, with a clear message
    except ImageError as exc:
        raise HTTPException(415, str(exc))
    ext = FORMATS[s.format]["ext"]

    def render():
        res = crop_to_size(data, s)
        return res.data, [UPSCALE_WARNING] if res.upscaled else []

    return _start_single(project_id, file.filename or "image", len(data), render, f"social-{s.width}x{s.height}.{ext}", s.format, s.width, s.height)


@router.post("/template-job", status_code=202)
async def template_job(
    settings: str | None = Form(None),
    background: UploadFile | None = File(None),
    logo: UploadFile | None = File(None),
    project_id: int | None = Form(None),
):
    """Render the template card as a job."""
    s = parse_settings(TemplateSettings, settings)
    bg = await background.read() if background else None
    logo_data = await logo.read() if logo else None
    for name, blob in (("background", bg), ("logo", logo_data)):
        if blob is not None:
            try:
                load_image(blob)
            except ImageError as exc:
                raise HTTPException(415, f"The {name} image can't be used: {exc}")
    ext = FORMATS[s.format]["ext"]
    label = (s.title or "Social card").strip()[:80] or "Social card"

    def render():
        return render_template_bytes(s, bg, logo_data, preview=False), []

    return _start_single(project_id, f"Template: {label}", 0, render, f"social-card-{s.width}x{s.height}.{ext}", s.format, s.width, s.height)
