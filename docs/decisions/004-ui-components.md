# 004: Hand-rolled UI components instead of the shadcn CLI

**Context.** The plan mentioned shadcn/ui. The app needs only a small set of primitives (button, inputs, select, slider, toggle, segmented control, panel, notice). The shadcn CLI adds Radix dependencies, path aliases and generated files for each component.

**Decision.** Keep the shadcn *approach* (own the component code, style with Tailwind, a `cn()` helper) but write the few primitives by hand in `frontend/src/components/ui.tsx`. Use `cmdk` for the command palette.

**Consequences.** Fewer dependencies and one small file to read. If complex widgets are needed later (popovers, menus, dialogs with focus trapping), adding individual shadcn/Radix components is still easy and compatible.
