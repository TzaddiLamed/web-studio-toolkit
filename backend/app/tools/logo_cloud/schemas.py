from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from ..logo_prep.schemas import LogoLook


class LogoCloudSettings(LogoLook):
    recolor: Literal["none", "grayscale", "tint", "mono", "invert"] = "grayscale"
    color: str = "#6b7280"
    base_size: int = Field(48, ge=8, le=400, description="Display height (px) of a square logo; others get the same visual area")
    max_width: int = Field(180, ge=8, le=2000, description="No logo is displayed wider than this (px)")
    max_height: int = Field(64, ge=8, le=1000, description="No logo is displayed taller than this (px)")
    density_compensation: bool = Field(True, description="Enlarge thin/light logos a little so they don't look smaller than solid ones")
    retina: Literal[1, 2, 3] = Field(2, description="Export pixel density (2 = sharp on retina screens)")
    format: Literal["auto", "png", "webp", "svg"] = "auto"
    url_prefix: str = Field("/images/logos/", max_length=300)
    gap: int = Field(48, ge=0, le=400, description="Space between logos in the snippet (px)")

    @model_validator(mode="after")
    def _limits(self) -> LogoCloudSettings:
        if self.max_height < 8 or self.max_width < 8:
            raise ValueError("max sizes are too small")
        return self


class LogoCloudRequest(BaseModel):
    upload_id: str
    settings: LogoCloudSettings = LogoCloudSettings()
    project_id: int | None = None
