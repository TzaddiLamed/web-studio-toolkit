from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

SetFormat = Literal["avif", "webp", "jpeg", "png"]


class ResponsiveSettings(BaseModel):
    widths: list[int] = Field(default_factory=lambda: [400, 800, 1200, 1600, 2400], min_length=1, max_length=12)
    # Order matters: browsers use the first <source> they support, the last one is the <img> fallback.
    formats: list[SetFormat] = Field(default_factory=lambda: ["avif", "webp", "jpeg"], min_length=1, max_length=4)
    quality: dict[str, int] = Field(default_factory=lambda: {"avif": 60, "webp": 78, "jpeg": 80, "png": 100})
    base_name: str | None = Field(None, max_length=120, description="Defaults to the uploaded file name")
    url_prefix: str = Field("/images/", max_length=300, description="Prepended to file names in the snippet")
    sizes: str = Field("100vw", max_length=300, description="The HTML sizes attribute")
    alt: str = Field("", max_length=300)
    lazy: bool = True
    include_lqip: bool = True
    include_blurhash: bool = True
    strip_metadata: bool = True

    @field_validator("widths")
    @classmethod
    def _widths(cls, v: list[int]) -> list[int]:
        if any(w < 16 or w > 8000 for w in v):
            raise ValueError("widths must be between 16 and 8000 px")
        return sorted(set(v))

    @field_validator("formats")
    @classmethod
    def _formats(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for f in v:
            if f not in seen:
                seen.append(f)
        return seen

    @field_validator("quality")
    @classmethod
    def _quality(cls, v: dict[str, int]) -> dict[str, int]:
        if any(not 1 <= q <= 100 for q in v.values()):
            raise ValueError("quality values must be 1-100")
        return v


class ResponsiveRequest(BaseModel):
    upload_id: str
    settings: ResponsiveSettings = ResponsiveSettings()
    project_id: int | None = None
