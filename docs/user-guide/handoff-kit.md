# Handoff Kit

Bundles everything you made for one client into **one ZIP** you can send to a developer or an AI coding agent: style guides, sitemaps, wireframes, any extra files, and a README that explains what's inside.

---

## Step by step

1. **Pick the project** with the project picker at the top left. The kit only uses documents from that project.
2. Under **1. What to include**, every style guide, sitemap and wireframe in the project is **ticked**. Untick anything you don't want to send.
3. *(Optional)* Under **2. Add assets**, drop extra files: logos from Logo Prep, optimized images, fonts, favicons… Folders keep their structure.
4. *(Optional)* Give the kit a **name** and write **notes for the developer** (hosting, deadlines, contacts…).
5. Click **Download handoff kit (ZIP)**.

The line above the button tells you how many documents and assets will go in. The button stays grey until at least one document or asset is included.

---

## Settings explained

| Setting | What it does |
|---|---|
| **What to include** | One tick box per document, grouped by type. "None in this project." means you haven't made that kind of document for this client yet. |
| **Add assets** | Any files at all. They go into the `assets/` folder of the ZIP, unchanged. Use the **×** next to a file to remove it, or **Clear** to remove them all. |
| **Kit name** | The ZIP's file name and the README's title. Leave it empty to use "*Project name* handoff". |
| **Notes for the developer** | Added to the README under **Notes**. Leave it empty and the section is left out. |

---

## What's inside the ZIP

```
<Kit name>.zip
├── README.md                        index of everything + your notes
├── style-guide/<name>/
│   ├── STYLE_GUIDE.md               written for developers and AI agents
│   ├── tokens.json                  design tokens (DTCG format)
│   ├── theme.css                    CSS variables
│   ├── tailwind.css                 Tailwind v4 @theme
│   └── tailwind.config.js           Tailwind v3 config
├── sitemap/<name>.md                page outline with URLs, types and statuses
├── sitemap/<name>.svg               diagram with a status legend
├── wireframes/<folders>/<name>.json         structure (frames, sections, elements)
├── wireframes/<folders>/<name>-preview.jpg  small preview image
└── assets/…                         your extra files
```

- **Wireframes keep their folders:** a wireframe in *Main site › About* lands at `wireframes/Main site/About/Team.json`. The tick list shows each wireframe's folder.
- **Two documents with the same name** (for example two "Untitled style guide"s, or two wireframes with the same name in one folder) are both kept: the second becomes "Untitled style guide (2)". Renaming documents first makes the kit easier to read.
- Characters that aren't allowed in file names (such as `: / ? *`) are removed from folder and file names.
- **Wireframes:** the kit includes a small preview only. For full-size PNG or PDF, open the wireframe and use its **Export** menu, then add those files as assets.
- The preview image appears once a wireframe has been opened and saved with at least one section.

---

## Works with

- [Style Guide](style-guide.md), [Sitemap Planner](sitemap.md) and [Wireframes](wireframes.md): the documents the kit collects.
- [Logo Prep](logo-prep.md), [Favicons & App Icons](favicons.md), [Fonts](fonts.md), [Batch Optimizer](batch-optimizer.md): download their results, then drop them in as assets.

Something went wrong? See [Troubleshooting](troubleshooting.md).
