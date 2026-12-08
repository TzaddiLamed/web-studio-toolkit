# Responsive Set

Turns one image into **every size and format a website needs**, plus a ready-to-paste `<picture>` code snippet. Browsers then download only the size that fits the visitor's screen.

**Use it for:** hero images, blog images, any large image on a site where page speed matters.

---

## Step by step

1. **Add images.** One or many; each image gets its own set and snippet.
2. **Check the settings** (the defaults are good for most sites).
3. Click **Generate sets**.
4. For each image you get:
   - a **`<picture>` snippet**. Click **Copy** and paste it into your HTML/JSX.
   - the list of files created, with sizes.
   - a **blurred placeholder** (LQIP) and **BlurHash** string, if enabled.
5. Click **Download all (ZIP)** and put the files where your URL prefix points (e.g. `/public/images/`).

---

## Settings explained

### Widths
The image widths to create, in pixels. Defaults: 400, 800, 1200, 1600, 2400.
Widths **larger than the original** are skipped (enlarging adds file size without adding detail), and the original width is used instead.

### Formats
Check the formats to create. They're used **in order**: browsers take the first one they support, and the **last checked format is the fallback** `<img>` for very old browsers.

Recommended: **AVIF + WebP + JPG**. Each format has its own **quality**. AVIF looks great at lower numbers (~60).

### URL prefix
The folder path your site will serve the files from, e.g. `/images/` or `/assets/blog/`. It's written into the snippet.

### sizes attribute
Tells the browser how wide the image will display, so it can pick the right file.
- Full-width image: `100vw`
- Half the screen on desktop, full on mobile: `(min-width: 1024px) 50vw, 100vw`
- Fixed 400px card: `400px`

### Alt text
Describes the image for screen readers and SEO. Written into the snippet.

### Lazy load
Adds `loading="lazy"` so the image loads only when scrolled near. **Turn off for images at the top of the page** (hero images), since they should load immediately.

### Blurred placeholder (LQIP)
A tiny (~0.5 KB) blurred version embedded in the snippet as the image's background, so visitors see a soft preview instead of an empty box while the real image loads.

### BlurHash
A short text code some frameworks and CMSs (e.g. Next.js plugins, Sanity) use to draw placeholders. Copy it if your stack uses BlurHash.

---

## What's in the ZIP
```
hero-400w.avif   hero-400w.webp   hero-400w.jpg
hero-800w.avif   ...
picture.html      ← the snippet
```
With several images, each one gets its own folder.
