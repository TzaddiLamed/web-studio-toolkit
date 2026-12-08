# Wireframes

Throw together page mockups fast: stack **ready-made sections** (navbar, hero, features, pricing…) that are already laid out on a column grid, then adjust details with **snap-to-grid** and **smart alignment guides**. Text sizes come from a **type scale** (your linked style guide's), so you never fiddle with font sizes. Export PNG/PDF for approval. Organise them like the site: **folders**, **pages and subpages**, each linked to its **sitemap page**.

---

## Step by step

1. Click **New wireframe** (or **Create a wireframe for this page** in the Sitemap Planner).
2. In **Sections** (left), click sections to add them. Each one goes **below the selected section** and they **stack automatically**: no positioning needed. The previews show exactly what you'll get. Sections are grouped by kind of site (see below); type in **Filter** to find one, e.g. *hours*, *shop* or *agenda*.
3. Click things on the canvas to edit them in the **inspector** (right). **Esc** steps out to the parent (element → section → frame).
4. Optional: in the inspector with nothing selected, link a **Style guide** (from the same project) so text uses its fonts and type scale.
5. Add **breakpoints** (Tablet, Mobile): your sections are rebuilt for that width and **your text is kept**.
6. **Export** PNG, PDF (one page per breakpoint) or JSON. Everything **saves automatically**, and the list shows a thumbnail.

---

## Organising: folders, pages and subpages

The Wireframes page lists the current project's wireframes as a **tree**, like files on your computer.

| Do this | How |
|---|---|
| New folder | **New folder** at the top, or **⋯ → New folder inside** on a folder. Folders can hold folders and wireframes. |
| New subpage | The **+** on a row (or **⋯ → New subpage**). A subpage sits under its page, e.g. *About › Team*. On a folder, **+** adds a wireframe inside it. |
| Reorder or nest | **Drag** a row: drop on the **top or bottom edge** of another row to place it before/after, or on the **middle** to put it inside. While dragging, a box at the bottom moves it to the top level. |
| Without a mouse | **⋯ → Move to…** and pick the destination. |
| Collapse a branch | The arrow at the left of a row. |
| Delete a folder or page | **⋯ → Delete**. What's inside is **never deleted**: it moves up one level into its place. |

Rules: folders can go inside folders, but not inside a wireframe; you can't move something into itself.

When a wireframe is open, the top bar shows where it lives (e.g. *Main site › Services ›*) with links back.

---

## Linking to a sitemap

Links make it clear which wireframe shows which page of the site. A linked row shows a purple badge with the sitemap and page URL (e.g. *Main site · /about/team*). Click it to open the sitemap.

- **Link one wireframe:** **⋯ → Link to a sitemap page…**, pick the sitemap and the page. The page is marked *Wireframed* in the Sitemap Planner and links back here. A wireframe links to one page; linking again moves the link. **Unlink** removes it.
- **Build from sitemap** (top of the page): makes a folder named after the sitemap and one wireframe per page, nested like the sitemap (the home page and the main pages side by side, deeper pages as subpages), all linked. Pages that already have a wireframe reuse it (it's moved into place, not copied), so you can **run it again** after adding pages to the sitemap.
- **Link a folder:** **⋯ → Link to a sitemap…** on a folder marks it as that sitemap's folder. *Create a wireframe for this page* in the Sitemap Planner then puts new wireframes in it.

> Linking saves into the sitemap. If that sitemap is open in another browser tab, close it first, or its next autosave will undo the new links.

---

## Section library

| Group | Sections |
|---|---|
| **General** | Navbar, Hero, Logo row, Features, Content + image, Testimonial, Pricing, Gallery, FAQ, Call to action, Contact form, Footer, Blank section |
| **Local business** | **Opening hours** (days and times, with a note), **Location & map** (map, address, phone, directions button), **Menu / price list** (items with prices in two columns, for restaurants, salons, services), **Team** (4 people with roles) |
| **Events** | **Event schedule** (day tabs and a timed agenda), **Event details** (date badge, venue, countdown, *Get tickets*), **Speakers** (4 speakers with their talks) |
| **Shop** | **Product carousel** (a row of products with ‹ › arrows and dots), **Product grid** (category filters, sort, 2 rows of products, *Load more*), **Product detail** (image gallery, price, rating, size options, quantity, *Add to cart*), **Categories** ("Shop by category" tiles) |
| **Content** | **Blog posts** (3 latest articles), **Stats** (4 key numbers) |

Every section is laid out for desktop, tablet and mobile: add a breakpoint and it's rebuilt for that width, keeping your text.

---

## Working on the canvas

| Do this | How |
|---|---|
| Select | Click. Section backgrounds select the section; frame names select the frame. |
| Move | Drag. Pink **smart guides** appear when edges or centers line up with other elements, the section center, the layout margins or the grid columns; otherwise it snaps to the grid. |
| Resize | Drag the handles (sizes snap to the grid). Text only resizes in width; its height follows the text. |
| Edit text | Double-click it (or select it and press Enter). Ctrl/⌘+Enter or click outside to finish, Esc to cancel. |
| Resize a section | Select it and drag the blue handle at its bottom edge. The section grows or shrinks as you drag (in 8px grid steps) and the sections below move with it. It can't get shorter than 64px or cut off its content. One drag is one undo step. |
| Reorder sections | Select a section and press **Alt + ↑/↓** (or Up/Down in the inspector). |
| Pan / zoom | Drag empty space or scroll to pan; **Ctrl/⌘ + wheel** zooms at the cursor; **Ctrl/⌘ + 0** fits everything. |

### Keyboard

| Key | Action |
|---|---|
| Arrows | Nudge by one grid step (Alt = 1px) |
| Ctrl/⌘ + D | Duplicate element or section |
| Delete / Backspace | Remove |
| Ctrl/⌘ + Z · + Shift | Undo · Redo |
| Esc | Select the parent / deselect |
| Ctrl/⌘ + = / − / 0 | Zoom in / out / fit |

---

## Inspector

- **Nothing selected:** link a style guide, grid settings (snap, layout columns overlay, pixel grid, grid size), list of frames, add breakpoints, keyboard shortcuts.
- **Frame:** name, width, add breakpoint, delete frame.
- **Section:** name, background (Light / Muted / Dark), height, move, duplicate, delete.
- **Element:** text, **text style** (Display, H1–H4, Body large, Body, Small, Caption, with sizes from the type scale), alignment, button style, position & size, **Align in frame** (left margin / center / right margin), duplicate, delete.

**Elements** (left panel, second tab) adds text, buttons, images, boxes, inputs, icons, avatars and dividers into the selected section.

---

## Good to know
- **Layout columns** (pink stripes) show the grid used by the sections: 12 columns on desktop, 8 on tablet, 4 on mobile. Toggle them in the inspector; they're never exported.
- Wireframes are deliberately grayscale. They're about structure and content, not visual design.
- Adding a breakpoint rebuilds *template* sections for that width (keeping their text); custom/blank sections are scaled proportionally. After that, each frame is edited independently.
