# Social / OG Image

Creates the image that appears when a page is shared on social media, Slack, iMessage, etc. (the **Open Graph** or "OG" image). The standard size is **1200×630**.

There are two modes. Switch between them with the toggle at the top right.

---

## Mode 1: Upload & Crop

Use this when you already have a photo or graphic and just need it at the right size.

1. **Drop an image** (or *Choose file*).
2. A **crop box** appears on the image, already sized to the right shape.
   - **Drag** the box to reposition it (or click it and use the arrow keys; hold Shift to move faster).
   - **Zoom** slider: makes the crop tighter (zooms in on part of the image).
   - **Smart**: finds the most detailed area (faces, products, text) automatically.
   - **Center** / **Max**: re-center the box, or reset to the biggest possible crop.
3. Check the **Link preview** below. It shows roughly how the link will look when shared. You can type a title, description and domain to see it in context.
4. Choose **Format** (JPG for photos, PNG for graphics with text) and click **Create 1200×630 image**.
5. The **Results** panel appears below with the file's size and a **Download** button (and *Download all (ZIP)*). Like every other tool, it's saved as a job in the current project: you'll get a notification when it's ready, and you can reopen it later from **Jobs** (bottom left).

**Output size:** Open Graph 1200×630 (default; works for Facebook, LinkedIn, Slack, iMessage…), X/Twitter 1200×600, Square 1200×1200, or **Custom**.

> ⚠ If you see *"will be enlarged"* (before creating, or as a note on the result), the area you selected has fewer pixels than the output, so it may look soft. Zoom out or use a bigger image.

> **HEIC/TIFF files** can't be shown by browsers. Convert them to JPG with the Batch Optimizer first.

---

## Mode 2: Template

Use this to design a branded card from scratch: background, headline, logo.

1. Fill in **Content**:
   - **Small label**: optional, e.g. your site name (shown in the accent color, uppercase).
   - **Title**: the headline. It **shrinks automatically** to fit, so long titles never overflow.
   - **Subtitle**: optional supporting line.
   - **Logo**: optional; a transparent PNG works best. Choose its corner and size.
2. Adjust **Design**:
   - **Layout**: *Left* (text left-aligned), *Centered*, or *Split* (text left, photo on the right half).
   - **Background**: *Solid* color, *Gradient* (two colors + direction) or *Photo* (with a **Darken** slider so text stays readable).
   - **Colors**, **Font**, **Max title size** and **Padding**.
3. The **Preview** updates as you type.
4. Click **Create card**. The finished card appears under **Results** with a **Download** button, and is saved in **Jobs** like any other result.

**Save your brand look as a preset.** Set up colors, font and logo position, then click **+ Save current settings as preset**. Next time, load it and just change the title.

**Fonts:** the list shows fonts installed on your computer. To add a brand font, put its `.ttf` or `.otf` file in `backend/app/assets/fonts/` and restart the app.

---

## Using the image on your site
Put the downloaded file in your site's public folder and add to the page's `<head>`:
```html
<meta property="og:image" content="https://yoursite.com/og/home.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
```
