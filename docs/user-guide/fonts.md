# Fonts

Prepares fonts for the web: converts to **WOFF2** (the smallest web format), **subsets** them (removes characters you don't need, often 50–90% smaller), and writes the **@font-face CSS** for you.

**Use it for:** self-hosting brand fonts or fonts bought from a foundry, instead of loading them from a third-party service.

> Check the font's license allows web use / self-hosting before publishing.

---

## Step by step

1. **Add font files**: TTF, OTF, WOFF or WOFF2. Add **every weight and style** of the family at once (Regular, Bold, Italic…) to get one combined CSS file.
2. Choose the settings (the defaults are right for most English/Western-European sites).
3. Click **Convert**.
4. Each font shows its name, weight and style, the size saving, how many characters (glyphs) were kept, and a **live preview** using the converted file. Type your own **Preview text** to check special characters.
5. Copy the **fonts.css** code, **Download all (ZIP)**, and put the font files where your **URL prefix** points.

---

## Settings explained

### Formats
- **WOFF2** (recommended): supported by every modern browser and the smallest.
- **WOFF:** only needed for very old browsers.
- **TTF:** desktop format; rarely needed on the web.

### Characters to keep

| Option | Keeps | Use when |
|---|---|---|
| **Latin** (default) | A–Z, a–z, digits, punctuation, Western-European accents (é ü ñ ç), € ™ “ ” | English, Spanish, French, German, Italian, Portuguese… |
| **Latin Extended** | Latin + Central/Eastern European and Vietnamese letters (ą ł ő ș đ…) | Polish, Czech, Hungarian, Romanian, Turkish, Vietnamese… |
| **Keep every character** | Everything | You need Greek, Cyrillic etc., or aren't sure |
| **Custom characters** | Only what you type | A display font used for one heading or a logo-like word |

**Extra unicode ranges** (advanced): add specific blocks, e.g. `U+2190-21FF` for arrows.

> With **Latin**/**Latin Extended**, the CSS includes a `unicode-range`, so browsers only download the font when a page actually uses those characters.

### Keep kerning & ligatures
Keeps the font's spacing pairs and special letter combinations. Leave on unless you need the very smallest file.

### font-display
How text behaves while the font downloads:
- **swap** (recommended): shows a fallback font immediately, then swaps in yours.
- **optional:** uses your font only if it loads almost instantly (no layout shift, but the fallback may stay on slow connections).
- **block / fallback / auto:** other trade-offs, rarely needed.

### URL prefix / Family name
- **URL prefix:** where the files will live, e.g. `/fonts/`.
- **Family name in CSS:** leave empty to use the font's own name, or set e.g. `Brand Sans` and use that in your CSS.

---

## Using the CSS
```css
/* paste fonts.css into your global stylesheet, then: */
body { font-family: "Inter", system-ui, sans-serif; }
```
Variable fonts are detected automatically (`font-weight: 100 900`).
