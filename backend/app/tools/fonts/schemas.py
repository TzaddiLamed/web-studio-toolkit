from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class FontSettings(BaseModel):
    formats: list[Literal["woff2", "woff", "ttf"]] = Field(default_factory=lambda: ["woff2"], min_length=1)
    subset: Literal["none", "latin", "latin-ext", "custom"] = Field(
        "latin", description="Which characters to keep. Fewer characters = much smaller files."
    )
    custom_text: str = Field("", max_length=20000, description="Characters to keep when subset = custom")
    custom_unicodes: str = Field("", max_length=2000, description="Extra unicode ranges, e.g. U+2190-21FF")
    keep_features: bool = Field(True, description="Keep OpenType features (kerning, ligatures, alternates)")
    font_display: Literal["swap", "block", "fallback", "optional", "auto"] = "swap"
    url_prefix: str = Field("/fonts/", max_length=300)
    family_override: str = Field("", max_length=100, description="Use this font-family name in the CSS")

    @model_validator(mode="after")
    def _custom(self) -> FontSettings:
        if self.subset == "custom" and not (self.custom_text.strip() or self.custom_unicodes.strip()):
            raise ValueError("Custom subset needs some characters or unicode ranges")
        self.formats = list(dict.fromkeys(self.formats))
        return self


class FontRequest(BaseModel):
    upload_id: str
    settings: FontSettings = FontSettings()
    project_id: int | None = None
