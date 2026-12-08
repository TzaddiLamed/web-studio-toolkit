# Favicons & App Icons

Turns one logo into **every icon a website needs**: the browser-tab favicon, the iPhone home-screen icon, Android icons, the web app manifest, and the exact `<head>` code to paste.

**Use it for:** every new site launch.

---

## Step by step

1. **Drop your logo mark**: ideally an **SVG**, or a square PNG at least **512×512**. Use the *symbol* part of the logo, not the full wordmark; it has to be readable at 16 pixels.
2. Adjust the **Icon style** and **Site details**.
3. Click **Generate icons**.
4. Check the previews: a **browser tab**, a **phone home screen**, and each icon size.
5. **Download all (ZIP)** and put the files in your site's **public/root folder**.
6. Copy the **"Paste into &lt;head&gt;"** snippet into your site's `<head>`.

---

## Settings explained

### Icon style

| Setting | What it does |
|---|---|
| **Padding** | Space around the logo inside the icon. Add a little if the logo touches the edges. |
| **Background (favicon & Android)** | Transparent by default. Pick a color for an icon "tile". |
| **Apple icon background** | iPhones can't display transparency (they'd show black), so this color fills it. Usually your brand color or white. |
| **Android "maskable" background** | Android may crop this icon into a circle or rounded shape; the logo is automatically kept inside the safe area. |

### Site details

| Setting | What it does |
|---|---|
| **Site name** | Full name, used when the site is installed as an app. |
| **Short name** | Shown under the home-screen icon. Keep it under ~12 characters. |
| **Theme color** | Tints the browser's address bar on mobile. |
| **Splash background** | Background of the loading screen when launched from the home screen. |
| **Path on your site** | Where the icons live. Usually `/` (the site root). |

---

## What you get

| File | Used by |
|---|---|
| `favicon.ico` | All browsers (16, 32 and 48px inside one file) |
| `icon.svg` | Modern browsers (only when your source was an SVG; stays sharp at any size) |
| `apple-touch-icon.png` (180×180) | iPhone/iPad home screen |
| `android-chrome-192x192.png`, `-512x512.png` | Android / installed web app |
| `maskable-icon-512x512.png` | Android adaptive icons |
| `site.webmanifest` | Web app settings (name, icons, colors) |
| `head.html` | The `<link>`/`<meta>` tags to paste |

This follows the current "minimal modern set" recommendation: a handful of files instead of the 20+ that older generators produced.
