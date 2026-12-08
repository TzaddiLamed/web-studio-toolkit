# Colors

Three color helpers, switchable at the top right:

- **Palette from image:** pull the main colors out of a logo, photo or screenshot.
- **Shade scale:** turn one brand color into a full 50–950 scale (like Tailwind's) and export it as code.
- **Contrast:** check whether text is readable on a background (WCAG accessibility), and get a fixed color if it isn't.

---

## Palette from image

1. Drop an image (a client's logo is perfect).
2. Choose the **Number of colors**. Leave **Skip white & black** on to ignore page backgrounds.
3. Click **Extract palette**.
4. You get a proportion bar (how much of the image each color covers), each color's hex code, and a CSS snippet.
   - 📋 copies the hex code
   - **Layers icon** sends the color to **Shade scale**
   - **Contrast icon** sends it to the **Contrast** checker as the text color

## Shade scale

1. Enter the **Base color** and a **Name** (e.g. `brand`, `primary`, `accent`).
2. The scale appears instantly: 50 (lightest) to 950 (darkest). Your exact color is kept at the step that matches its lightness (marked **BASE**). Use **Put the base color at** to force a specific step, e.g. 600.
3. The table shows each shade's contrast **on white** and **on black**:
   - **AAA** / **AA**: fine for body text
   - **AA large**: only for big text (24px+ or bold 18.66px+) and icons
   - **Fail**: decoration only
4. **Export** as **Tailwind v4** (`@theme`), **CSS variables**, or **Design tokens (JSON)** and copy it into your project.
5. Save brand colors as **presets** to reuse them across projects.

> The scale is built in the OKLCH color space, so steps look evenly spaced to the eye and keep the color's hue. You won't get muddy grays in the middle or neon tints at the ends.

## Contrast

1. Set the **Text / foreground** and **Background** colors (**Swap** flips them).
2. The **Preview** shows real text at different sizes.
3. **Results** show the ratio and pass/fail for each WCAG level:

| Check | Needs | Applies to |
|---|---|---|
| AA normal text | 4.5:1 | Body text: the standard most sites must meet |
| AA large text | 3:1 | 24px+ text, or 18.66px+ bold |
| AAA normal / large | 7:1 / 4.5:1 | Enhanced level |
| UI & icons | 3:1 | Button borders, input outlines, icons, focus rings |

4. If it fails, **Suggested fixes** offers the closest version of your text color (same hue, lighter or darker) that passes AA or AAA. Click **Use** to try it.

Ratios are cut off rather than rounded (4.499 shows as 4.49:1), so a color is never shown as passing when it doesn't.
