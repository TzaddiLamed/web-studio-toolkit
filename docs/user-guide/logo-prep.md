# Logo Prep

Cleans up client logos: **removes backgrounds**, **recolors** (grayscale, all-white, all-black, any single color, invert), and **trims** empty space. Works on single files or whole folders. **SVGs stay SVG** (sharp at any size).

**Use it for:** logos sent as JPGs with white boxes, white versions for dark footers/heroes, gray versions for "trusted by" rows, tidying a folder of partner logos.

---

## Step by step

1. **Add logos**: PNG, JPG, WebP, SVG… (files or folders).
2. Watch the **Preview**. It updates as you change settings. The **checkerboard** means transparent; switch to **Light / Dark** to see the logo on real backgrounds. Under the preview it tells you how much of the image is transparent. With several files, choose which one to preview from the dropdown.
3. Pick a **Background** option and a **Color** (each option explains itself in the panel).
4. Check the **export check** box above the Process button. It says in plain words whether the export will have a transparent background, confirmed on the preview.
5. Click **Process**, then download files one by one or **Download all (ZIP)**. The results table shows **✓ Transparent background** for every file that has one.

> **Tip:** for a logo cloud (several logos shown together), use the **Logo Cloud** tool instead. It does all of this, balances the sizes, and previews live.

---

## Settings explained

### Background

| Option | What it does | Best for |
|---|---|---|
| **Remove background: automatic** (recommended) | Finds the solid color around the edges (usually white) and makes it transparent. | Flat logos on a plain background: most client logos. |
| **Remove a specific color** | Makes the color you pick transparent. | Logos sitting on a colored box. |
| **Smart cut-out (AI)** | An AI model (a program trained on millions of images) recognises the logo or subject and cuts it out, even when the background isn't one flat color. | Photos, gradients, textured or busy backgrounds. Slower; the first use downloads a ~170 MB model. |
| **Keep background** | Leaves the image as it is. | SVGs and PNGs that are already transparent, or when you want the background. |

**Will my export be transparent?** Yes, whenever you choose any **Remove** option or **Smart cut-out**. PNG, WebP and SVG all keep transparency, and the export check box plus the preview readout confirm it before you export. With **Keep background**, files that are already transparent stay transparent, and files with a solid background keep it.

**Fine-tune the removal** (click to open, for the two Remove options):
- **Tolerance:** how close a pixel's color must be to the background to be removed. Raise it if specks of background remain (common with JPGs); lower it if light parts of the logo disappear.
- **Edge softness:** keeps edges smooth and removes the white "halo" you'd otherwise see on dark backgrounds. 0 = hard pixel edges.
- **Only remove background around the outside:** keeps the background color where it's *inside* the logo. Example: a red badge with white text on a white page. With this on, the page white is removed but the white text stays.

### Color

Each option has a small preview chip.

| Option | Result |
|---|---|
| **Original** | Colors unchanged. |
| **Gray** | Shades of gray. Classic "trusted by" style. |
| **Tint** | Like grayscale, but in **shades of your color** ("goldscale"). The logo's main color becomes *exactly* your color; darker parts become darker shades and lighter parts lighter tints, so detail and shading are kept. A one-color logo comes out exactly in your color. Quick picks: Gold, Navy, Slate, Sepia. |
| **Solid** | Every visible part becomes **one flat color**, with no shading. Perfect for all-white logos on dark sections. Quick picks: Black, White, Gray, Light gray. |
| **Invert** | Flips colors (dark ↔ light). Handy for dark-mode versions of simple logos. |

**Opacity** makes the whole logo see-through (e.g. 60% for subtle logo rows).

> ⚠ **Tint** and **Solid** recolor everything that isn't transparent. If the background wasn't removed, it gets colored too. You'll see a warning when that happens.

### Output

- **Trim empty space:** crops tightly around the logo so it lines up properly in layouts.
- **Padding:** transparent space to add around it afterwards (in pixels).
- **Format:**
  - **Auto** (recommended): SVGs stay SVG; everything else becomes a transparent PNG.
  - **PNG / WebP:** force a pixel format (SVGs are rendered at the **SVG export size** you choose).
  - **SVG:** only possible for SVG inputs. A pixel image can't be turned into a real vector; you'll get a PNG and a warning.

---

## Good to know

- SVG recoloring rewrites the colors inside the file, so the result is still a clean, editable vector.
- Background removal doesn't apply to SVGs (they're almost always transparent already). Choose PNG output if you really need it.
- Folder structure is kept in the ZIP.
