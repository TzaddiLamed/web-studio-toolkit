# SVG Tools

Cleans up SVG files and turns them into code: **optimize** (smaller, no editor junk), **recolor** (swap colors or make icons follow the text color), and **convert to React components** (TSX or JSX). Works on one file or a whole icon folder.

**Use it for:** SVGs exported from Illustrator/Figma/Inkscape, building an icon set for a React project, making a white or single-color version of an SVG logo.

---

## Step by step

1. **Add SVGs** (files or a folder).
2. Choose the **Clean up**, **Colors** and **Output** options.
3. Click **Process**.
4. Each file shows: a small preview, size before → after, colors before → after, and the generated code with a **Copy** button. Switch between outputs (SVG / .tsx / .jsx) with the tabs.
5. Download single files or **Download all (ZIP)**.

---

## Settings explained

### Clean up

| Setting | What it does |
|---|---|
| **Optimize** | Removes editor data (Illustrator, Inkscape, Figma, Sketch), comments and metadata; shortens numbers and IDs. Often 30–70% smaller. Keeps `<title>`/`<desc>` for accessibility. |
| **Coordinate precision** | Digits kept in numbers. 3 is safe for icons and logos. If curves look slightly off, raise it. |
| **Remove width & height** | Lets CSS control the size. The viewBox is kept (or created) so proportions stay correct. Recommended for icons and React components. |

### Colors

- **Use currentColor:** every color becomes `currentColor`, so the icon takes the color of the text around it (`color: red` on the parent makes the icon red). The standard approach for icon sets.
- **Color table:** shows every color found in your files (most used first). Change any of them to replace it in **all** files, e.g. turn `#ff0000` into your brand color. **Reset colors** undoes your changes.

### Output

| Option | Result |
|---|---|
| **SVG file** | The cleaned SVG. |
| **React component (.tsx)** | A typed component: `export default function ArrowLeft(props: SVGProps<SVGSVGElement>)`. |
| **React component (.jsx)** | Same, plain JavaScript. |

Component names come from the file name: `arrow-left.svg` → `ArrowLeft`. Add a **suffix** like `Icon` to get `ArrowLeftIcon`.

The components accept any SVG props, so you can do:
```tsx
<ArrowLeftIcon className="size-5 text-blue-600" aria-hidden />
```
Attribute names are converted for React automatically (`stroke-width` → `strokeWidth`, `class` → `className`, inline styles → style objects).
