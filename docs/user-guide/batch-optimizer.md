# Batch Optimizer

Resize, convert and compress **many images at once**: a handful of files or an entire folder (subfolders included).

**Use it for:** shrinking client photos before upload, converting everything to WebP/AVIF, making thumbnails, converting iPhone HEIC photos to JPG.

---

## Step by step

1. **Add images.** Drag files or folders onto the drop area, or use **Choose files** / **Choose folder**.
   Supported: JPG, PNG, WebP, AVIF, HEIC (iPhone), GIF, TIFF, BMP. Other files are skipped automatically.
2. **Choose settings** on the right (explained below), or load a **preset**.
3. Click **Optimize**.
4. Review the results table:
   - **Size** shows before → after for each file, and **Saved** shows the reduction.
   - Click 👁 to **compare before/after** with a slider.
   - Click ⬇ to download one file, or **Download all (ZIP)** at the top.

> **Tip:** Want to try different settings? Just change them and click **Optimize** again. Your files don't need to be re-added or re-uploaded.

---

## Settings explained

### Resize

| Option | What it does | Good for |
|---|---|---|
| **Keep original size** | No resizing. | Just converting/compressing. |
| **Fit inside (max width/height)** | Shrinks images so they fit within the box and keeps proportions. Leave one box empty to only limit that side. | "Make everything at most 2000px wide." |
| **Fill & crop (exact size)** | Makes every image exactly W×H and crops the overflow from the center. | Thumbnails, grid images, team photos. |
| **Fit & pad (exact size)** | Fits inside W×H and fills the leftover space with a color (or transparency). | Product images that must be square without cropping. |
| **Stretch (exact size)** | Forces W×H even if it distorts. | Rarely. |
| **Scale by percent** | e.g. 50% halves the size. | Quick downsizing. |

**Allow enlarging small images:** off by default. Enlarging makes images blurry, so small images are left at their size unless you turn this on.

### Output format

| Format | When to use it |
|---|---|
| **WebP** | The best default for websites. Small files, supports transparency, works in all modern browsers. |
| **AVIF** | Even smaller than WebP. Slower to create. Great for big hero images. |
| **JPG** | Maximum compatibility (email, older systems). No transparency. |
| **PNG** | Lossless. Logos, screenshots, graphics with sharp edges or transparency. Files are larger. |
| **Keep original** | Keeps each file's format (HEIC/TIFF/BMP/GIF become JPG, or PNG if they have transparency). |

### Quality
75–85 is the sweet spot for the web. Lower = smaller files and more visible compression.

### Target file size (optional)
Enter e.g. `200` and each image is compressed just enough to land **at or under 200 KB**, using the highest quality that fits. If a file can't get that small, you'll see a ⚠ warning and get the smallest version possible.

### PNG colors (optional)
Reduces PNGs to a limited palette (e.g. 128 colors), often **60–80% smaller**. Looks perfect for logos, icons and flat graphics, but not for photos.

### Background for transparent areas (JPG only)
JPG can't be transparent, so transparent areas are filled with this color.

### Remove metadata
Strips camera details and **GPS location** from photos. Recommended, especially for client photos.

### Keep color profile
Keeps colors accurate for photos from modern cameras/phones. Leave on.

### File names
Controls output names. The extension is added for you.

| Token | Becomes |
|---|---|
| `{name}` | original file name |
| `{width}` / `{height}` | final pixel size |
| `{index}` | 1, 2, 3… |
| `{format}` | webp, jpeg, … |

Example: `{name}-{width}w` turns `hero.jpg` into `hero-1600w.webp`.

---

## Good to know

- Folder structure is kept in the ZIP.
- Photos taken sideways on a phone are automatically rotated correctly.
- If two files would end up with the same name (e.g. `logo.png` and `logo.jpg` → WebP), the second becomes `logo-1.webp`.
- A broken/unreadable file shows ✖ with the reason; the rest of the batch still completes.
