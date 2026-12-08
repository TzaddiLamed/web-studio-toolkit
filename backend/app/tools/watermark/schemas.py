from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from ...core.colors import is_valid_color

Position = Literal[
    "top-left", "top", "top-right",
    "left", "center", "right",
    "bottom-left", "bottom", "bottom-right",
    "tiled",
]


class WatermarkSettings(BaseModel):
    kind: Literal["text", "logo"] = "text"
    text: str = Field("PROOF", max_length=100)
    font: str | None = None
    color: str = "#ffffff"
    outline: bool = Field(True, description="Thin dark outline so text shows on light and dark photos")
    opacity: float = Field(0.4, ge=0.02, le=1)
    scale: float = Field(0.25, ge=0.02, le=1, description="Watermark width as a fraction of the image width")
    position: Position = "bottom-right"
    margin: float = Field(0.03, ge=0, le=0.25, description="Edge spacing as a fraction of the shorter side")
    rotation: float = Field(-30, ge=-90, le=90, description="Rotation in degrees (applies to tiled mode)")
    tile_gap: float = Field(1.0, ge=0.1, le=5, description="Space between tiles, relative to the mark size")
    format: Literal["original", "jpeg", "png", "webp", "avif"] = "original"
    quality: int = Field(85, ge=1, le=100)

    @field_validator("color")
    @classmethod
    def _color(cls, v: str) -> str:
        if not is_valid_color(v):
            raise ValueError("color must be a hex value")
        return v

    @model_validator(mode="after")
    def _text(self) -> WatermarkSettings:
        if self.kind == "text" and not self.text.strip():
            raise ValueError("Enter watermark text (or switch to a logo watermark)")
        return self


class WatermarkRequest(BaseModel):
    upload_id: str
    logo_upload_id: str | None = Field(None, description="Upload holding the logo (first file is used)")
    settings: WatermarkSettings = WatermarkSettings()
    project_id: int | None = None
