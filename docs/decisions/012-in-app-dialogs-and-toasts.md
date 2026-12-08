# 012: In-app dialogs and toasts instead of browser alerts

**Context.** Confirmations and name prompts used `window.confirm` / `window.prompt`: unstyled, blocking, impossible to explain things in (no formatting, no validation messages), and they look like a different app. Most actions also gave no feedback at all (did the project get created? did the job have problems?).

**Decisions.**
- **Promise-based `confirmDialog()` / `promptDialog()`** (`lib/dialogs.ts`) backed by a small Zustand queue and one `DialogHost` in `AppShell`. They're drop-in for `confirm`/`prompt` in event handlers (`if (!(await confirmDialog(...))) return`), work outside React components, and queue if two are asked at once. Prompts validate (`nameError`) and show the reason inline; empty values can't be submitted.
- **Safe defaults:** destructive confirmations (`danger: true`) use a red button and put the focus on **Cancel**, so a stray Enter never deletes.
- **One `Modal` with a stack.** Confirmations can open over other dialogs (delete inside *Manage projects*). Escape closes only the top dialog (capture-phase listener + module-level stack), and focus returns to the element that had it, which matters in the sitemap outline.
- **Toasts** (`lib/toast.ts`, `components/Toaster.tsx`): homegrown, about 100 lines, so no new dependency. Bottom-right, at most 4, auto-dismiss by tone (errors stay longest), paused on hover/focus, `role=alert` for errors and a polite live region for the rest. Identical toasts replace each other instead of stacking.
- **Job result toasts come from `useJob`**, not each tool: when a polled job goes from running to finished, `describeJob()` builds the message. Warnings in `results[].warnings` are the tools' "special statements" and are shown as *finished with notes*. Only jobs seen running toast (reopening an old job from the Jobs tray doesn't), and `useToolJob` seeds the cache with the started job so very fast jobs still count.
- **Undo in toasts is guarded:** it only calls the editor's undo if the document is still exactly the state the delete produced; otherwise it says to use Ctrl/⌘+Z. A late click therefore never undoes some other edit.
- **Enforced in tests:** a Playwright auto fixture fails any test in which a native dialog appears (except the browser's own `beforeunload` "leave page?" prompt, which pages can't replace).

**Consequences.** New code must use these helpers (CLAUDE.md, ADDING_A_TOOL.md). Toasts are in-memory: a full page reload clears them. Background jobs only toast while some page is polling them; a global "job finished while you were elsewhere" notifier would need the Jobs tray to poll running jobs.
