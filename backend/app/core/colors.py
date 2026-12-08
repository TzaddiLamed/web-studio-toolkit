"""Color parsing helpers shared by tools."""
from __future__ import annotations

import re

_HEX = re.compile(r"^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")


def parse_color(value: str) -> tuple[int, int, int, int]:
    """Parse '#rgb', '#rgba', '#rrggbb', '#rrggbbaa' or 'transparent' into RGBA."""
    value = (value or "").strip()
    if value.lower() == "transparent":
        return (0, 0, 0, 0)
    m = _HEX.match(value)
    if not m:
        raise ValueError(f"Invalid color '{value}'. Use a hex value like #1e293b.")
    h = m.group(1)
    if len(h) in (3, 4):
        h = "".join(c * 2 for c in h)
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    a = int(h[6:8], 16) if len(h) == 8 else 255
    return (r, g, b, a)


def is_valid_color(value: str) -> bool:
    try:
        parse_color(value)
        return True
    except ValueError:
        return False
