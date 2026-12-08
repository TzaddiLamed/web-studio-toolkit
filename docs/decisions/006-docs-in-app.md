# 006: User guide lives in docs/ and is shown in-app

**Context.** Help text drifts when it lives in two places.

**Decision.** The user guide is plain Markdown in `docs/user-guide/<tool-id>.md`. The frontend imports it at build time (`import.meta.glob`) and shows it in the "How to use" drawer. A Vitest test fails if a ready tool has no guide page.

**Consequences.** One source of truth, readable on disk or GitHub as well as in the app. Doc changes show up after a reload (Vite does this automatically in dev).
