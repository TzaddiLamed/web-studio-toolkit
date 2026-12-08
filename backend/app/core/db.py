"""SQLite database (via SQLModel). One file: data/app.db."""
from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import inspect, text
from sqlmodel import Session, SQLModel, create_engine

from .config import settings

settings.ensure_dirs()
engine = create_engine(
    f"sqlite:///{settings.db_path}",
    connect_args={"check_same_thread": False},
)


# Columns added to existing tables after release: (table, column, SQL type).
# create_all() only creates missing *tables*, so older databases get these with
# ALTER TABLE on startup. Only nullable columns without defaults belong here.
ADDED_COLUMNS: list[tuple[str, str, str]] = [
    ("project", "archived_at", "DATETIME"),  # 0.6.0: archive projects
    ("document", "parent_id", "INTEGER"),  # 0.7.0: wireframe folders / subpages
    ("document", "sort_order", "FLOAT"),  # 0.7.0: order among siblings
]


def _migrate(eng=None) -> list[str]:
    """Add any missing ADDED_COLUMNS. Returns what was added (for tests/logs)."""
    eng = eng or engine
    added = []
    insp = inspect(eng)
    tables = set(insp.get_table_names())
    with eng.begin() as conn:
        for table, column, sql_type in ADDED_COLUMNS:
            if table in tables and column not in {c["name"] for c in insp.get_columns(table)}:
                conn.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {sql_type}'))
                added.append(f"{table}.{column}")
    return added


def init_db() -> None:
    from . import models  # noqa: F401  (registers tables)

    SQLModel.metadata.create_all(engine)
    _migrate()


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
