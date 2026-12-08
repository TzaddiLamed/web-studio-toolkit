# Style Guide

Build a brand's design system in one place (colors, typography, spacing, shape, components and rules) with a **live preview**, then export it as files developers and **AI coding agents** can follow: `STYLE_GUIDE.md`, design tokens, CSS variables and a Tailwind theme.

**Use it for:** kicking off a build, handing off to a developer or agent, keeping a client's brand consistent across projects.

---

## Step by step

1. Click **New style guide**. It starts with sensible, accessible defaults. Style guides are saved per **project** (pick the client at the top left first).
2. Rename it by clicking the name at the top.
3. Work through the sections on the left: **Brand → Colors → Typography → Spacing & shape → Components → Guidelines**. The preview on the right **scrolls to the section you're editing** and updates as you type.
4. Everything **saves automatically**. The status at the top shows *Unsaved changes → Saving… → Saved*.
5. Click **Export** to copy any file or **Download all (ZIP)**.

---

## Sections explained

### Brand
Name, tagline, description (context for developers/agents), **voice** adjectives (press Enter after each) and voice notes.

### Colors
- **Palette:** each color has a name (used in code, e.g. `primary` → `--color-primary-500`), a role, a hex value and a short "used for" note. With **Generate 50–950 shades** on, you get a full scale (made in OKLCH, so steps look even). Reorder with the arrows. **Import from Colors tool** adds colors you saved there as presets.
- **Semantic colors:** what each color is *for* (background, surface, text, muted text, border, action, text on action, focus ring). Pick any palette shade or a custom color. Components use these, so changing them re-themes everything.
- Tip: click any swatch in the preview to copy its hex code.

### Typography
- Heading, body and code fonts (any font name). **Load fonts from Google Fonts** shows the real fonts in the preview and adds the `@import` to `theme.css`; turn it off for self-hosted fonts.
- **Base size** and **Scale ratio** generate the whole type scale (Display → Caption) mathematically. You can still edit any size, line height or weight; **Reset to scale** brings back the generated values.

### Spacing & shape
Spacing base unit (4px or 8px), corner radii, shadows (CSS values) and breakpoints.

### Components
Button (radius, padding, weight), input (radius, height) and card (radius, shadow, padding). The preview shows each with your tokens, including focus and disabled states.

### Guidelines
Do's and don'ts (press Enter for a new line), accessibility and content rules. The preview includes an automatic **contrast audit** that checks your key color pairs against WCAG AA. A red number appears next to **Guidelines** in the sidebar if any pair fails.

---

## The exports

| File | What it's for |
|---|---|
| `STYLE_GUIDE.md` | Plain-language rules and every token. Give it to developers and AI agents (e.g. put it next to `CLAUDE.md`). It starts with "how to use this guide" rules: always use tokens, prefer semantic colors, only use the listed type styles. |
| `tokens.json` | W3C Design Tokens format: imports into Figma Tokens Studio, Style Dictionary and similar tools. |
| `theme.css` | CSS variables (`--color-*`, `--text-*`, `--space-*`, `--radius-*`, `--shadow-*`) plus base typography (`h1`, `.text-body`…) and focus styles. Works in any project. |
| `tailwind.css` | Tailwind v4 `@theme` block. Paste after `@import "tailwindcss";` to get classes like `bg-primary-600`, `text-h1`, `font-heading`. |
| `tailwind.config.js` | The same for Tailwind v3 (`theme.extend`). |

---

## Works with
- **Wireframes:** link a style guide to a wireframe and its text uses this type scale and fonts.
- **Social / OG Image → Template:** "Use a style guide" fills in the brand colors.
- **Colors:** save colors there as presets, then import them here.
