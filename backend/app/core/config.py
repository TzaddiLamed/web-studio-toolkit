"""Central configuration.

Everything configurable lives here and can be overridden with environment
variables (handy for tests, which point STUDIO_DATA_DIR at a temp folder).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
APP_VERSION = "0.11.0"


@dataclass
class Settings:
    data_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("STUDIO_DATA_DIR", PROJECT_ROOT / "data"))
    )
    # Uploads and job outputs older than this are deleted automatically.
    retention_hours: float = field(
        default_factory=lambda: float(os.environ.get("STUDIO_RETENTION_HOURS", "24"))
    )
    # Max files accepted in a single upload request (the frontend sends big
    # folders in chunks, so this is per chunk, not per folder).
    max_files_per_request: int = 500
    frontend_dist: Path = PROJECT_ROOT / "frontend" / "dist"
    fonts_dir: Path = BACKEND_DIR / "app" / "assets" / "fonts"

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def jobs_dir(self) -> Path:
        return self.data_dir / "jobs"

    @property
    def db_path(self) -> Path:
        return self.data_dir / "app.db"

    def ensure_dirs(self) -> None:
        for d in (self.data_dir, self.uploads_dir, self.jobs_dir):
            d.mkdir(parents=True, exist_ok=True)


settings = Settings()
