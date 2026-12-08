# Logo Cloud

Makes a set of logos **look balanced side by side**, the "Trusted by" / "Our clients" row. It removes backgrounds, recolors them all the same way, trims them, and **sizes each logo so they carry the same visual weight**. Then it gives you the files plus a ready-made HTML/Tailwind snippet.

**Why not just make them all the same height?** A wide wordmark at 48px tall looks huge next to a square icon at 48px. This tool gives every logo the same *area* instead, and gives thin, airy logos a little extra room so they don't look smaller than bold ones.

---

## Step by step

1. **Add all the logos** for the row (PNG, JPG or SVG). White backgrounds are removed automatically.
2. The **Live preview** appears on its own, at the **real display size**. Switch **Light / Dark** to match your section; hover a logo to see its size.
3. Adjust the **Look** and **Sizing**. The preview **updates automatically** about half a second after each change ("Updating…" → "Up to date"). The first preview takes a moment while the logos are prepared; after that, sizing changes are near-instant.
4. Copy the **HTML** or **Tailwind** snippet from under the preview.
5. Click **Export logo files**, then **Download ZIP**. Put the images where your **URL prefix** points.

---

## Settings explained

### Look
Same options as **Logo Prep** (background removal and color). See that guide for details. Defaults: background **automatic**, color **Gray**. Try **Tint** for brand-colored rows (e.g. all logos in shades of gold) or **Solid → White** for dark sections.

### Sizing

| Setting | What it does |
|---|---|
| **Base size** | How tall a *square* logo is shown. Every other logo gets the same visual area. Start around 40–56px. |
| **Max width / Max height** | Hard limits so very wide or very tall logos don't dominate. |
| **Balance light & bold logos** | Gives thin/outlined logos slightly more room than solid, heavy ones. Usually leave on. |
| **Gap between logos** | Spacing used in the snippet. |

### Export

| Setting | What it does |
|---|---|
| **Format** | Auto keeps SVGs as SVG and saves others as PNG (or choose PNG/WebP). |
| **Pixel density** | 2× (default) exports images at double size so they look sharp on retina screens; the snippet still displays them at the normal size. |
| **URL prefix** | Folder path used in the snippet, e.g. `/images/logos/`. |

---

## What's in the ZIP
- One image per logo (named after the original file)
- `logo-cloud.html`: plain HTML/CSS snippet
- `logo-cloud.tailwind.html`: Tailwind version

Alt text is generated from the file names (e.g. `acme-corp_logo.png` → "Acme Corp"). Check it in the snippet.
