# Troubleshooting

### "Backend offline - is npm run dev running?"
The Python part of the app isn't running.
1. Look at the terminal where you ran `npm run dev`. Is there a red error?
2. Stop it (`Ctrl + C`) and run `npm run dev` again.
3. If the error mentions a **missing module/package**, see the next item.

### "ModuleNotFoundError" / a Python package is missing
Python packages live in a *virtual environment* (`backend/.venv`). **Activate it first, then install.** Never install packages globally.

```powershell
cd backend
.venv\Scripts\Activate.ps1          # your prompt should now start with (.venv)
pip install -r requirements-dev.txt
cd ..
npm run dev
```

If PowerShell says *"running scripts is disabled"*, run this once, then try again:
```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### "Port 5173 (or 8765) is already in use" or "Found another Vite dev process for this project"
The app is already running somewhere else, e.g. in another terminal window. Either use that one (just open http://localhost:5173) or close it with `Ctrl + C` and start again.

If you can't find the other window, this PowerShell command shows what's holding the ports:
```powershell
Get-NetTCPConnection -LocalPort 5173,8765 -State Listen | Select-Object LocalPort, OwningProcess
```
Then stop it with `taskkill /PID <OwningProcess> /T /F` (replace `<OwningProcess>` with the number shown). Restarting your computer also works.

### "Upload not found (it may have expired)"
Uploaded files are deleted after 24 hours or when the data folder is cleared. Remove the files from the list and add them again.

### "Those results are no longer available"
Job results are kept in memory and cleared when the app restarts. Run the tool again.

### My HEIC (iPhone) photo won't show in the Social Image cropper
Browsers can't display HEIC. Convert it to JPG with the **Batch Optimizer** first (format: JPG), then use the converted file.

### "Couldn't reach N KB" warning
The image can't be compressed that small at an acceptable quality. Try resizing it smaller, using WebP/AVIF, or raising the target.

### Fonts I expect aren't in the font list
Only fonts installed on this computer (or placed in `backend/app/assets/fonts/`) appear. Add the `.ttf`/`.otf` file there and restart the app.

### The AI background option is slow the first time / says it isn't installed
The first AI run downloads a ~170 MB model (one time, saved in your user folder under `.u2net`), so give it a minute. If the app says AI isn't installed, activate the venv and reinstall: `pip install -r requirements.txt` (inside `backend/`). The **Auto** and **Pick color** options don't need AI and are faster for flat logos.

### A tool says my file isn't supported
Each tool only accepts the file types it can use: images and SVGs for the logo tools, `.svg` for SVG Tools, `.ttf/.otf/.woff/.woff2` for Fonts. Other files are skipped with a "skipped" notice.

### Something else
- Open http://localhost:8765/docs to check that the backend responds.
- Run the automated checks with `npm test` to see if something is broken (see `docs/developer/TESTING.md`).
