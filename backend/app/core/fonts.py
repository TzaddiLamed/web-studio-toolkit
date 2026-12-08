"""Font discovery for tools that draw text (Social image templates, Watermark).

Looks for fonts in backend/app/assets/fonts (drop your own .ttf/.otf files
there) and in the operating system's font folders. Falls back to Pillow's
built-in font so text rendering never fails.
"""
from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from PIL import ImageFont

from .config import settings


@dataclass(frozen=True)
class FontFamily:
    id: str
    name: str
    regular: str | None
    bold: str | None


# Well-known families: id -> (display name, regular file candidates, bold file candidates)
_KNOWN: dict[str, tuple[str, list[str], list[str]]] = {
    "segoe-ui": ("Segoe UI", ["segoeui.ttf"], ["segoeuib.ttf"]),
    "arial": ("Arial", ["arial.ttf", "Arial.ttf"], ["arialbd.ttf", "Arial Bold.ttf"]),
    "calibri": ("Calibri", ["calibri.ttf"], ["calibrib.ttf"]),
    "verdana": ("Verdana", ["verdana.ttf", "Verdana.ttf"], ["verdanab.ttf", "Verdana Bold.ttf"]),
    "tahoma": ("Tahoma", ["tahoma.ttf"], ["tahomabd.ttf"]),
    "trebuchet": ("Trebuchet MS", ["trebuc.ttf"], ["trebucbd.ttf"]),
    "georgia": ("Georgia", ["georgia.ttf", "Georgia.ttf"], ["georgiab.ttf", "Georgia Bold.ttf"]),
    "times": ("Times New Roman", ["times.ttf", "Times New Roman.ttf"], ["timesbd.ttf", "Times New Roman Bold.ttf"]),
    "consolas": ("Consolas", ["consola.ttf"], ["consolab.ttf"]),
    "impact": ("Impact", ["impact.ttf"], ["impact.ttf"]),
    "dejavu-sans": ("DejaVu Sans", ["DejaVuSans.ttf"], ["DejaVuSans-Bold.ttf"]),
}
BUILTIN_FONT_ID = "builtin"


def _system_font_dirs() -> list[Path]:
    dirs: list[Path] = []
    if sys.platform.startswith("win"):
        dirs.append(Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts")
        local = os.environ.get("LOCALAPPDATA")
        if local:
            dirs.append(Path(local) / "Microsoft" / "Windows" / "Fonts")
    elif sys.platform == "darwin":
        dirs += [Path("/System/Library/Fonts"), Path("/Library/Fonts"), Path.home() / "Library/Fonts"]
    else:
        dirs += [Path("/usr/share/fonts"), Path.home() / ".fonts"]
    return [d for d in dirs if d.exists()]


@lru_cache(maxsize=1)
def _index_files() -> dict[str, str]:
    """lowercase filename -> full path, for every font file we can see."""
    index: dict[str, str] = {}
    for d in [settings.fonts_dir, *_system_font_dirs()]:
        if not d.exists():
            continue
        for p in d.rglob("*"):
            if p.suffix.lower() in (".ttf", ".otf"):
                index.setdefault(p.name.lower(), str(p))
    return index


@lru_cache(maxsize=1)
def list_families() -> list[FontFamily]:
    files = _index_files()

    def find(cands: list[str]) -> str | None:
        return next((files[c.lower()] for c in cands if c.lower() in files), None)

    families: list[FontFamily] = []
    for fid, (name, regs, bolds) in _KNOWN.items():
        reg = find(regs)
        if reg:
            families.append(FontFamily(fid, name, reg, find(bolds) or reg))
    # Custom fonts dropped into app/assets/fonts appear by file name.
    if settings.fonts_dir.exists():
        for p in sorted(settings.fonts_dir.glob("*")):
            if p.suffix.lower() in (".ttf", ".otf"):
                families.append(FontFamily(f"custom-{p.stem.lower()}", p.stem, str(p), str(p)))
    families.append(FontFamily(BUILTIN_FONT_ID, "Built-in (basic)", None, None))
    return families


def default_family_id() -> str:
    return list_families()[0].id


def load_font(family_id: str | None, size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    """Load a font at a pixel size. Unknown ids fall back to the default family."""
    size = max(1, int(size))
    families = list_families()
    fam = next((f for f in families if f.id == family_id), families[0])
    path = (fam.bold if bold else fam.regular) or fam.regular
    if path:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            pass
    return ImageFont.load_default(size)  # type: ignore[return-value]
