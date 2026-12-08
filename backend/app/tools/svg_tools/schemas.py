from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from ...core.svg import normalize_color


class SvgToolSettings(BaseModel):
    optimize: bool = Field(True, description="Minify with scour (removes editor junk, metadata, extra precision)")
    precision: int = Field(3, ge=1, le=8, description="Significant digits kept in coordinates")
    remove_dimensions: bool = Field(False, description="Remove width/height so the SVG scales with CSS (keeps viewBox)")
    color_map: dict[str, str] = Field(default_factory=dict, description="Replace colors: {'#ff0000': '#111827'}")
    current_color: bool = Field(False, description="Replace every color with currentColor (icons that follow text color)")
    outputs: list[Literal["svg", "jsx", "tsx"]] = Field(default_factory=lambda: ["svg"], min_length=1)
    component_suffix: str = Field("", max_length=40, description="Added to component names, e.g. 'Icon' -> ArrowIcon")

    @field_validator("color_map")
    @classmethod
    def _colors(cls, v: dict[str, str]) -> dict[str, str]:
        out = {}
        for k, val in v.items():
            nk, nv = normalize_color(k), normalize_color(val) if val != "currentColor" else "currentColor"
            if not nk or not nv:
                raise ValueError(f"Invalid color in color_map: {k} -> {val}")
            out[nk] = nv
        return out


class SvgToolRequest(BaseModel):
    upload_id: str
    settings: SvgToolSettings = SvgToolSettings()
    project_id: int | None = None
