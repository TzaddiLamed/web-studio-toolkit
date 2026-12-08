from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from ...core.colors import is_valid_color


class FaviconSettings(BaseModel):
    padding: float = Field(0.0, ge=0, le=0.4, description="Empty space around the logo on each side (fraction of the icon)")
    background: str = Field("transparent", description="Background of favicon/Android icons")
    apple_background: str = Field("#ffffff", description="iOS can't show transparency; this fills it")
    maskable_background: str = Field("#ffffff", description="Background of the Android 'maskable' icon")
    app_name: str = Field("My Website", max_length=100)
    short_name: str = Field("Website", max_length=30)
    theme_color: str = "#ffffff"
    background_color: str = "#ffffff"
    path_prefix: str = Field("/", max_length=200, description="Where the icons will live on your site")

    @field_validator("background", "apple_background", "maskable_background", "theme_color", "background_color")
    @classmethod
    def _color(cls, v: str) -> str:
        if not is_valid_color(v):
            raise ValueError("must be a hex color (or 'transparent')")
        return v

    @field_validator("path_prefix")
    @classmethod
    def _prefix(cls, v: str) -> str:
        v = v.strip() or "/"
        return v if v.endswith("/") else v + "/"


class FaviconRequest(BaseModel):
    upload_id: str
    settings: FaviconSettings = FaviconSettings()
    project_id: int | None = None
