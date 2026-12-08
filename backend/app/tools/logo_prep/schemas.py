"""Settings for Logo Prep. Shared with Logo Cloud (LogoLook)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from ...core.colors import is_valid_color

BackgroundMode = Literal["keep", "auto", "color", "ai"]
RecolorMode = Literal["none", "grayscale", "tint", "mono", "invert"]


class LogoLook(BaseModel):
    """Background + color treatment, reused by Logo Prep and Logo Cloud."""

    background: BackgroundMode = Field(
        "auto",
        description="keep = leave as is; auto = detect the edge color and remove it; "
        "color = remove key_color; ai = AI background removal",
    )
    key_color: str = "#ffffff"
    tolerance: int = Field(12, ge=0, le=100, description="How close to the background color a pixel must be to be removed")
    softness: int = Field(35, ge=0, le=100, description="Soft edge width (anti-aliasing, no halos)")
    edges_only: bool = Field(False, description="Only remove background touching the image edges")
    recolor: RecolorMode = "none"
    color: str = Field("#000000", description="Color for tint (shades of the color) or mono (solid color)")
    opacity: float = Field(1.0, ge=0.05, le=1)

    @field_validator("key_color", "color")
    @classmethod
    def _hex(cls, v: str) -> str:
        if not is_valid_color(v) or v == "transparent":
            raise ValueError("must be a hex color like #ffffff")
        return v


class LogoPrepSettings(LogoLook):
    trim: bool = Field(True, description="Crop away empty space around the logo")
    padding: int = Field(0, ge=0, le=1000, description="Transparent space to add around it (px)")
    format: Literal["auto", "png", "webp", "svg"] = Field(
        "auto", description="auto = SVG stays SVG, everything else becomes PNG"
    )
    svg_raster_size: int = Field(1024, ge=32, le=4096, description="Longer side (px) when an SVG is turned into PNG/WebP")


class LogoPrepRequest(BaseModel):
    upload_id: str
    settings: LogoPrepSettings = LogoPrepSettings()
    project_id: int | None = None
