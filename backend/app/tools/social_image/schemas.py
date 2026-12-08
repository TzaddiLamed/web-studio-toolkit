from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from ...core.colors import is_valid_color

ImageFormat = Literal["png", "jpeg", "webp"]


class Box(BaseModel):
    """A rectangle in *source image pixels*."""

    x: float = Field(ge=0)
    y: float = Field(ge=0)
    width: float = Field(gt=0)
    height: float = Field(gt=0)


class CropSettings(BaseModel):
    width: int = Field(1200, ge=100, le=4000)
    height: int = Field(630, ge=100, le=4000)
    box: Box | None = Field(None, description="Area to keep; omitted = smart auto-crop")
    format: ImageFormat = "jpeg"
    quality: int = Field(85, ge=1, le=100)


class TemplateSettings(BaseModel):
    width: int = Field(1200, ge=100, le=4000)
    height: int = Field(630, ge=100, le=4000)
    layout: Literal["left", "centered", "split"] = "left"
    background: Literal["solid", "gradient", "image"] = "gradient"
    color1: str = "#0f172a"
    color2: str = "#1e40af"
    gradient_direction: Literal["horizontal", "vertical", "diagonal"] = "diagonal"
    overlay_opacity: float = Field(0.55, ge=0, le=1, description="Darkens image backgrounds so text is readable")
    eyebrow: str = Field("", max_length=80, description="Small label above the title, e.g. site name")
    title: str = Field("Your headline goes here", max_length=200)
    subtitle: str = Field("", max_length=300)
    text_color: str = "#ffffff"
    accent_color: str = "#38bdf8"
    font: str | None = None
    title_max_size: int = Field(76, ge=16, le=200)
    padding: int = Field(80, ge=0, le=400)
    logo_position: Literal["top-left", "top-right", "bottom-left", "bottom-right"] = "bottom-left"
    logo_height: int = Field(56, ge=8, le=400)
    format: ImageFormat = "png"
    quality: int = Field(90, ge=1, le=100)

    @model_validator(mode="after")
    def _colors(self) -> TemplateSettings:
        for name in ("color1", "color2", "text_color", "accent_color"):
            if not is_valid_color(getattr(self, name)):
                raise ValueError(f"{name} must be a hex color")
        return self

    @field_validator("title", "subtitle", "eyebrow")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()
