"""Settings for the Batch Optimizer. The frontend form mirrors these fields."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from ...core.colors import is_valid_color

ResizeMode = Literal["none", "fit", "cover", "contain", "exact", "percent"]
OutputFormat = Literal["original", "jpeg", "png", "webp", "avif"]


class ResizeOptions(BaseModel):
    """
    mode:
      none    - keep the original size
      fit     - shrink to fit inside width x height (either may be empty), keeps aspect ratio
      cover   - fill exactly width x height, cropping the overflow (centered)
      contain - fit inside width x height, then pad to exactly that size with `background`
      exact   - stretch to exactly width x height (may distort)
      percent - scale by `percent`
    """

    mode: ResizeMode = "none"
    width: int | None = Field(None, ge=1, le=20000)
    height: int | None = Field(None, ge=1, le=20000)
    percent: float = Field(100, gt=0, le=1000)
    allow_upscale: bool = False
    background: str = "#ffffff"  # padding color for "contain"; may be "transparent"

    @field_validator("background")
    @classmethod
    def _color(cls, v: str) -> str:
        if not is_valid_color(v):
            raise ValueError("background must be a hex color or 'transparent'")
        return v

    @model_validator(mode="after")
    def _dims(self) -> ResizeOptions:
        if self.mode == "fit" and not (self.width or self.height):
            raise ValueError("'fit' needs a width and/or a height")
        if self.mode in ("cover", "contain", "exact") and not (self.width and self.height):
            raise ValueError(f"'{self.mode}' needs both width and height")
        return self


class BatchSettings(BaseModel):
    resize: ResizeOptions = ResizeOptions()
    format: OutputFormat = "original"
    quality: int = Field(82, ge=1, le=100, description="Quality for JPEG/WebP/AVIF (ignored by PNG)")
    target_kb: int | None = Field(
        None, ge=1, le=100_000, description="Aim for files at or under this size; overrides quality"
    )
    png_colors: int | None = Field(
        None, ge=2, le=256, description="Reduce PNGs to this many colors (lossy, much smaller)"
    )
    strip_metadata: bool = Field(True, description="Remove EXIF (camera, GPS location...)")
    keep_color_profile: bool = Field(True, description="Keep embedded ICC color profile")
    flatten_color: str = Field("#ffffff", description="Background used when transparency must be removed (JPEG)")
    rename_pattern: str = Field(
        "{name}",
        max_length=200,
        description="Tokens: {name} {index} {width} {height} {format}. Extension is added automatically.",
    )

    @field_validator("flatten_color")
    @classmethod
    def _flatten(cls, v: str) -> str:
        if not is_valid_color(v):
            raise ValueError("flatten_color must be a hex color")
        return v


class BatchRequest(BaseModel):
    upload_id: str
    settings: BatchSettings = BatchSettings()
    project_id: int | None = None
