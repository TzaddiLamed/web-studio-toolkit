"""Shared image helpers: loading (incl. HEIC + EXIF rotation), encoding,
flattening transparency and hitting a target file size.

Tools should use these instead of calling Pillow's open/save directly so that
behaviour (rotation, color profiles, metadata) is consistent everywhere.
"""
from __future__ import annotations

import io
from dataclasses import dataclass

from PIL import Image, ImageOps

try:  # HEIC/HEIF (iPhone photos) support
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIC_SUPPORTED = True
except Exception:  # noqa: BLE001
    HEIC_SUPPORTED = False

from .colors import parse_color

# Output formats the app can write. Keys are what the API/UI use.
FORMATS: dict[str, dict] = {
    "jpeg": {"pil": "JPEG", "ext": "jpg", "mime": "image/jpeg", "alpha": False, "lossy": True},
    "png": {"pil": "PNG", "ext": "png", "mime": "image/png", "alpha": True, "lossy": False},
    "webp": {"pil": "WEBP", "ext": "webp", "mime": "image/webp", "alpha": True, "lossy": True},
    "avif": {"pil": "AVIF", "ext": "avif", "mime": "image/avif", "alpha": True, "lossy": True},
}

# Pillow format name -> our key, for "keep original format".
_PIL_TO_KEY = {"JPEG": "jpeg", "MPO": "jpeg", "PNG": "png", "WEBP": "webp", "AVIF": "avif"}

INPUT_EXTENSIONS = {
    ".jpg", ".jpeg", ".jfif", ".png", ".webp", ".avif", ".gif", ".bmp",
    ".tif", ".tiff", ".heic", ".heif", ".svg",
}


class ImageError(ValueError):
    """Raised for files that can't be read or processed; shown to the user."""


@dataclass
class LoadedImage:
    image: Image.Image
    source_format: str | None  # Pillow's name, e.g. "JPEG", "HEIF"
    exif: bytes | None
    icc_profile: bytes | None

    @property
    def has_alpha(self) -> bool:
        return has_alpha(self.image)

    def original_format_key(self) -> str:
        """Best output format when the user picks "keep original"."""
        key = _PIL_TO_KEY.get(self.source_format or "")
        if key:
            return key
        # GIF/BMP/TIFF/HEIC aren't output formats: use PNG if transparent, else JPEG.
        return "png" if self.has_alpha else "jpeg"


def has_alpha(img: Image.Image) -> bool:
    """True only if the image has at least one pixel that isn't fully opaque."""
    if img.mode in ("RGBA", "LA", "PA"):
        return img.getchannel("A").getextrema()[0] < 255
    if img.mode == "P" and "transparency" in img.info:
        return True
    return False


def load_image(data: bytes, svg_size: int | None = None) -> LoadedImage:
    """Open image bytes, apply EXIF rotation and normalise to RGB/RGBA.

    SVGs are rendered to pixels: at their own size, or with the longer side
    scaled to `svg_size` when given."""
    from . import svg as svgmod

    if svgmod.is_svg(data):
        try:
            return LoadedImage(svgmod.render(data, svg_size), "SVG", None, None)
        except svgmod.SvgError as exc:
            raise ImageError(str(exc)) from exc
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:  # noqa: BLE001
        raise ImageError("Not a readable image file") from exc
    source_format = img.format
    icc = img.info.get("icc_profile")
    img = ImageOps.exif_transpose(img) or img  # fix phone-photo rotation
    exif_obj = img.getexif()
    exif = None
    if len(exif_obj):
        exif_obj[0x0112] = 1  # orientation already applied
        exif = exif_obj.tobytes()
    img = normalize_mode(img)
    return LoadedImage(img, source_format, exif, icc)


def normalize_mode(img: Image.Image) -> Image.Image:
    if img.mode in ("I;16", "I;16B", "I;16L", "I"):
        img = img.point(lambda v: v / 256).convert("L")
    transparent = img.mode in ("RGBA", "LA", "PA") or (
        img.mode == "P" and "transparency" in img.info
    )
    target = "RGBA" if transparent else "RGB"
    return img if img.mode == target else img.convert(target)


def flatten(img: Image.Image, background: str = "#ffffff") -> Image.Image:
    """Place a transparent image on a solid background color (for JPEG)."""
    if img.mode != "RGBA":
        return img.convert("RGB")
    r, g, b, _ = parse_color(background if background != "transparent" else "#ffffff")
    bg = Image.new("RGB", img.size, (r, g, b))
    bg.paste(img, mask=img.getchannel("A"))
    return bg


def encode(
    img: Image.Image,
    fmt: str,
    quality: int = 82,
    *,
    exif: bytes | None = None,
    icc_profile: bytes | None = None,
    background: str = "#ffffff",
    png_colors: int | None = None,
) -> bytes:
    """Encode an image to bytes in one of FORMATS."""
    if fmt not in FORMATS:
        raise ImageError(f"Unsupported output format '{fmt}'")
    spec = FORMATS[fmt]
    if not spec["alpha"] and img.mode == "RGBA":
        img = flatten(img, background)
    params: dict = {}
    if fmt == "jpeg":
        img = img.convert("RGB") if img.mode not in ("RGB", "L") else img
        params = {"quality": quality, "optimize": True, "progressive": True}
    elif fmt == "png":
        if png_colors:
            # Lossy palette reduction (like TinyPNG). FASTOCTREE supports alpha.
            img = img.quantize(
                colors=png_colors,
                method=Image.Quantize.FASTOCTREE,
                dither=Image.Dither.FLOYDSTEINBERG,
            )
        params = {"optimize": True}
    elif fmt == "webp":
        params = {"quality": quality, "method": 4}
    elif fmt == "avif":
        params = {"quality": quality, "speed": 6}
    if exif:
        params["exif"] = exif
    if icc_profile:
        params["icc_profile"] = icc_profile
    buf = io.BytesIO()
    img.save(buf, spec["pil"], **params)
    return buf.getvalue()


@dataclass
class EncodeResult:
    data: bytes
    quality: int | None
    target_met: bool = True


def encode_to_target(
    img: Image.Image,
    fmt: str,
    target_bytes: int,
    max_quality: int = 90,
    min_quality: int = 10,
    **kwargs,
) -> EncodeResult:
    """Find the highest quality whose output is <= target_bytes (binary search).

    PNG is lossless, so for PNG we try normal optimisation first and then
    palette reduction (256 -> 64 colors). target_met=False means even the
    smallest attempt was too big; the smallest attempt is returned."""
    spec = FORMATS[fmt]
    if not spec["lossy"]:
        kwargs.pop("png_colors", None)
        best = encode(img, fmt, **kwargs)
        if len(best) <= target_bytes:
            return EncodeResult(best, None, True)
        for colors in (256, 128, 64):
            data = encode(img, fmt, png_colors=colors, **kwargs)
            if len(data) < len(best):
                best = data
            if len(data) <= target_bytes:
                return EncodeResult(data, None, True)
        return EncodeResult(best, None, False)

    lo, hi = min_quality, max(min_quality, max_quality)
    found: EncodeResult | None = None
    smallest: EncodeResult | None = None
    while lo <= hi:
        q = (lo + hi) // 2
        data = encode(img, fmt, q, **kwargs)
        if smallest is None or len(data) < len(smallest.data):
            smallest = EncodeResult(data, q, False)
        if len(data) <= target_bytes:
            found = EncodeResult(data, q, True)
            lo = q + 1
        else:
            hi = q - 1
    return found or smallest  # type: ignore[return-value]


def thumbnail_bytes(data: bytes, max_size: int = 800) -> tuple[bytes, str]:
    """Small browser-friendly preview (handles HEIC/TIFF that browsers can't show)."""
    img = load_image(data, svg_size=max_size).image
    img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    if img.mode == "RGBA":
        return encode(img, "png"), "image/png"
    return encode(img, "jpeg", 85), "image/jpeg"


def sniff_format(data: bytes) -> str | None:
    """Detect the real format of encoded bytes (used by tests and sanity checks)."""
    from . import svg as svgmod

    if svgmod.is_svg(data):
        return "svg"
    try:
        with Image.open(io.BytesIO(data)) as im:
            fmt = im.format or ""
            return _PIL_TO_KEY.get(fmt, fmt.lower() or None)
    except Exception:  # noqa: BLE001
        return None
