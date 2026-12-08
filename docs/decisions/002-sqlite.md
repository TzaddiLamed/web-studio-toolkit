# 002: SQLite (via SQLModel) for presets and projects

**Context.** Image jobs don't need a database, but presets, projects/clients, job history, and the upcoming wireframes/style guides/sitemaps need to persist and be listed/filtered.

**Decision.** One SQLite file at `data/app.db`, accessed through SQLModel (Pydantic + SQLAlchemy). Binary files stay on disk; tool settings are stored as JSON columns.

**Consequences.** Zero setup, a single file to back up. No migration tool yet: new tables are created automatically; column changes need a manual step (see `docs/developer/ARCHITECTURE.md`). Revisit (Alembic) if schema changes become frequent.
