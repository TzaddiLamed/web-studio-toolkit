"""Social / OG images.

Two modes:
  * crop     - take an uploaded image and crop/resize it to e.g. 1200x630
  * template - draw a branded card (background + title + logo)

Pure functions (Pillow only); router.py handles HTTP.
"""
from __future__ import annotations

import io
from collections.abc import Callable
from dataclasses import dataclass

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageStat

from ...core.colors import parse_color
from ...core.fonts import load_font
from ...core.imaging import encode, load_image
from .schemas import Box, CropSettings, TemplateSettings

LANCZOS = Image.Resampling.LANCZOS


# --------------------------------------------------------------------------- crop
def default_box(src_w: int, src_h: int, out_w: int, out_h: int) -> Box:
    """Largest centered box with the output aspect ratio."""
    ratio = out_w / out_h
    if src_w / src_h > ratio:
        h = src_h
        w = h * ratio
    else:
        w = src_w
        h = w / ratio
    return Box(x=(src_w - w) / 2, y=(src_h - h) / 2, width=w, height=h)


def suggest_box(img: Image.Image, out_w: int, out_h: int) -> Box:
    """'Smart' crop: slide the largest box along the free axis and keep the
    position with the most detail (edge energy). Busy areas (faces, products,
    text) usually beat empty sky or walls."""
    base = default_box(img.width, img.height, out_w, out_h)
    free_x = img.width - base.width
    free_y = img.height - base.height
    if free_x < 1 and free_y < 1:
        return base
    scale = 200 / max(img.width, img.height)
    small = img.convert("L").resize(
        (max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.Resampling.BILINEAR
    )
    edges = small.filter(ImageFilter.FIND_EDGES)
    bw, bh = base.width * scale, base.height * scale
    steps = 24
    best, best_score = base, -1.0
    for i in range(steps + 1):
        t = i / steps
        x = free_x * t if free_x >= 1 else base.x
        y = free_y * t if free_y >= 1 else base.y
        sx, sy = x * scale, y * scale
        region = edges.crop((round(sx), round(sy), round(sx + bw), round(sy + bh)))
        score = ImageStat.Stat(region).mean[0]
        # Slight preference for the center so flat images don't jump to an edge.
        score *= 1 - 0.15 * abs(t - 0.5)
        if score > best_score:
            best_score, best = score, Box(x=x, y=y, width=base.width, height=base.height)
    return best


def clamp_box(box: Box, src_w: int, src_h: int) -> Box:
    w = min(box.width, src_w)
    h = min(box.height, src_h)
    x = min(max(0, box.x), src_w - w)
    y = min(max(0, box.y), src_h - h)
    return Box(x=x, y=y, width=w, height=h)


@dataclass
class CropResult:
    data: bytes
    box: Box
    upscaled: bool


def crop_to_size(data: bytes, s: CropSettings) -> CropResult:
    img = load_image(data).image
    box = clamp_box(s.box, img.width, img.height) if s.box else suggest_box(img, s.width, s.height)
    region = img.crop((round(box.x), round(box.y), round(box.x + box.width), round(box.y + box.height)))
    # If the box ratio isn't exact, fill the output without distortion (center crop).
    out = ImageOps.fit(region, (s.width, s.height), LANCZOS)
    upscaled = box.width < s.width or box.height < s.height
    return CropResult(encode(out, s.format, s.quality), box, upscaled)


# ----------------------------------------------------------------------- template
FontLoader = Callable[[int], ImageFont.FreeTypeFont]


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: float) -> list[str]:
    """Greedy word wrap. Words longer than a line are broken by characters."""
    lines: list[str] = []
    for paragraph in text.split("\n"):
        current = ""
        for word in paragraph.split():
            trial = f"{current} {word}".strip()
            if draw.textlength(trial, font=font) <= max_width:
                current = trial
                continue
            if current:
                lines.append(current)
            # break very long words
            while draw.textlength(word, font=font) > max_width and len(word) > 1:
                cut = len(word)
                while cut > 1 and draw.textlength(word[:cut], font=font) > max_width:
                    cut -= 1
                lines.append(word[:cut])
                word = word[cut:]
            current = word
        lines.append(current)
    return [ln for ln in lines if ln] or [""]


@dataclass
class TextBlock:
    size: int
    lines: list[str]
    line_height: int
    width: int
    height: int


def fit_text(
    text: str,
    loader: FontLoader,
    max_width: float,
    max_height: float,
    max_size: int,
    min_size: int = 14,
    line_spacing: float = 1.15,
) -> TextBlock:
    """Largest font size (<= max_size) at which the wrapped text fits the box."""
    draw = ImageDraw.Draw(Image.new("L", (1, 1)))
    size = max_size
    while True:
        font = loader(size)
        lines = wrap_text(draw, text, font, max_width)
        lh = round(size * line_spacing)
        width = max((draw.textlength(ln, font=font) for ln in lines), default=0)
        height = lh * len(lines)
        if (height <= max_height and width <= max_width) or size <= min_size:
            return TextBlock(size, lines, lh, round(width), height)
        size = max(min_size, int(size * 0.92))


def _gradient(size: tuple[int, int], c1, c2, direction: str) -> Image.Image:
    w, h = size
    # Build 256-step ramps then stretch them: fast and smooth.
    vertical = Image.linear_gradient("L").resize((w, h), Image.Resampling.BICUBIC)  # top -> bottom
    horizontal = Image.linear_gradient("L").transpose(Image.Transpose.TRANSPOSE).resize((w, h), Image.Resampling.BICUBIC)
    if direction == "horizontal":
        mask = horizontal
    elif direction == "vertical":
        mask = vertical
    else:  # diagonal: top-left -> bottom-right
        mask = ImageChops.add(horizontal, vertical, scale=2.0)
    a = Image.new("RGB", (w, h), c1[:3])
    b = Image.new("RGB", (w, h), c2[:3])
    return Image.composite(b, a, mask)


def _background(s: TemplateSettings, bg_data: bytes | None) -> Image.Image:
    size = (s.width, s.height)
    c1, c2 = parse_color(s.color1), parse_color(s.color2)
    if s.background == "image" and bg_data:
        img = ImageOps.fit(load_image(bg_data).image.convert("RGB"), size, LANCZOS)
        if s.overlay_opacity > 0:
            overlay = Image.new("RGB", size, c1[:3])
            img = Image.blend(img, overlay, s.overlay_opacity)
        return img
    if s.background == "gradient":
        return _gradient(size, c1, c2, s.gradient_direction)
    return Image.new("RGB", size, c1[:3])


@dataclass
class TemplateLayout:
    """Where things went - returned for tests and debugging."""

    text_box: tuple[int, int, int, int]  # x0, y0, x1, y1 of the text area
    title: TextBlock
    title_origin: tuple[int, int]


def render_template(
    s: TemplateSettings, bg_data: bytes | None = None, logo_data: bytes | None = None
) -> tuple[Image.Image, TemplateLayout]:
    W, H, pad = s.width, s.height, s.padding
    canvas = _background(s, bg_data if s.layout != "split" else None).convert("RGBA")
    text_rgba = parse_color(s.text_color)
    accent = parse_color(s.accent_color)

    # Text area
    x0, x1 = pad, W - pad
    if s.layout == "split":
        x1 = W // 2 - pad // 2
        right = (W // 2, 0, W, H)
        if bg_data:
            photo = ImageOps.fit(load_image(bg_data).image.convert("RGB"), (right[2] - right[0], H), LANCZOS)
            canvas.paste(photo, right[:2])
        else:
            ImageDraw.Draw(canvas).rectangle(right, fill=parse_color(s.color2))
    logo_img = None
    logo_reserved = 0
    if logo_data:
        logo_img = load_image(logo_data).image.convert("RGBA")
        ratio = s.logo_height / logo_img.height
        logo_img = logo_img.resize((max(1, round(logo_img.width * ratio)), s.logo_height), LANCZOS)
        logo_reserved = s.logo_height + pad // 2
    y0 = pad + (logo_reserved if s.logo_position.startswith("top") else 0)
    y1 = H - pad - (logo_reserved if s.logo_position.startswith("bottom") else 0)
    box_w, box_h = x1 - x0, max(10, y1 - y0)

    def loader_bold(size: int):
        return load_font(s.font, size, bold=True)

    def loader_regular(size: int):
        return load_font(s.font, size, bold=False)

    draw = ImageDraw.Draw(canvas)
    eyebrow_size = max(14, round(s.title_max_size * 0.32))
    eyebrow_h = round(eyebrow_size * 1.9) if s.eyebrow else 0
    sub_block = None
    if s.subtitle:
        sub_block = fit_text(s.subtitle, loader_regular, box_w, box_h * 0.35, max(14, round(s.title_max_size * 0.42)))
    sub_h = (sub_block.height + round(s.title_max_size * 0.35)) if sub_block else 0
    title = fit_text(s.title or " ", loader_bold, box_w, max(10, box_h - eyebrow_h - sub_h), s.title_max_size)
    total_h = eyebrow_h + title.height + sub_h
    cy = y0 + max(0, (box_h - total_h) // 2)
    centered = s.layout == "centered"

    def line_x(width: float) -> int:
        return round(x0 + (box_w - width) / 2) if centered else x0

    if s.eyebrow:
        f = load_font(s.font, eyebrow_size, bold=True)
        text = s.eyebrow.upper()
        draw.text((line_x(draw.textlength(text, font=f)), cy), text, font=f, fill=accent)
        cy += eyebrow_h
    title_origin = (line_x(title.width), cy)
    f = loader_bold(title.size)
    for ln in title.lines:
        draw.text((line_x(draw.textlength(ln, font=f)), cy), ln, font=f, fill=text_rgba)
        cy += title.line_height
    if sub_block:
        cy += round(s.title_max_size * 0.35)
        f = loader_regular(sub_block.size)
        sub_color = text_rgba[:3] + (int(text_rgba[3] * 0.82),)
        for ln in sub_block.lines:
            draw.text((line_x(draw.textlength(ln, font=f)), cy), ln, font=f, fill=sub_color)
            cy += sub_block.line_height

    if logo_img is not None:
        lw, lh = logo_img.size
        right_edge = (W // 2 - pad // 2) if s.layout == "split" else W - pad
        lx = pad if s.logo_position.endswith("left") else right_edge - lw
        ly = pad if s.logo_position.startswith("top") else H - pad - lh
        canvas.alpha_composite(logo_img, (max(0, lx), max(0, ly)))

    return canvas.convert("RGB"), TemplateLayout((x0, y0, x1, y1), title, title_origin)


def render_template_bytes(
    s: TemplateSettings, bg_data: bytes | None = None, logo_data: bytes | None = None, preview: bool = False
) -> bytes:
    img, _ = render_template(s, bg_data, logo_data)
    if preview:
        img.thumbnail((800, 800), LANCZOS)
        return encode(img, "jpeg", 80)
    return encode(img, s.format, s.quality)


def image_size(data: bytes) -> tuple[int, int]:
    with Image.open(io.BytesIO(data)) as im:
        return ImageOps.exif_transpose(im).size
