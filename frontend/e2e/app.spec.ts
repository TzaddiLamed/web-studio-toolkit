import { addFiles, answerConfirm, captureDownload, createProject, expect, fixture, isJpeg, isPng, isWebp, isZip, test, toastWith } from './helpers.ts'

test.describe('shell & navigation', () => {
  test('dashboard shows tools and the backend is connected', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'What are we working on?' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Tools' }).getByText('Batch Optimizer')).toBeVisible()
    await expect(page.getByText(/Backend offline/)).toHaveCount(0)
  })

  test('Ctrl+K opens the palette and navigates to a tool', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Control+k')
    await page.getByPlaceholder(/Type a tool/).fill('watermark')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/tools\/watermark/)
    await expect(page.getByRole('heading', { name: 'Watermark', exact: true })).toBeVisible()
  })

  test('How to use opens the guide for the current tool', async ({ page }) => {
    await page.goto('/tools/responsive-set')
    await page.getByRole('button', { name: 'How to use' }).click()
    await expect(page.getByRole('dialog', { name: 'How to use' }).getByRole('heading', { name: 'Responsive Set' })).toBeVisible()
  })

  test('dashboard drop suggests tools and hands files over', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('dashboard-drop-input').setInputFiles([fixture('photo.jpg')])
    await page.getByTestId('suggestions').getByText('Batch Optimizer').click()
    await expect(page.getByTestId('file-count')).toContainText('1 file')
  })

  test('the app has its own favicon (globe + bolt), not the Vite logo', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg')
    const svg = await (await page.request.get('/favicon.svg')).text()
    expect(svg).toContain('<title>Web Studio Toolkit</title>')
    expect(svg).not.toContain('#863bff') // Vite's purple
    for (const path of ['/favicon.ico', '/apple-touch-icon.png']) expect((await page.request.get(path)).ok(), path).toBe(true)
  })

  test('projects can be created and selected', async ({ page }) => {
    await page.goto('/')
    await createProject(page, 'E2E Client')
    await expect(page.getByLabel('Project', { exact: true })).toHaveValue(/\d+/)
    await expect(toastWith(page, 'Project “E2E Client” created')).toBeVisible()
  })

  test('projects can be archived (hidden from the picker), restored and deleted', async ({ page }) => {
    const name = `Archive Me ${Date.now()}`
    const picker = page.getByLabel('Project', { exact: true })
    await page.goto('/')
    await createProject(page, name)

    // give it a document so the delete warning has something to name
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })

    await picker.selectOption('__manage')
    const dialog = page.getByRole('dialog', { name: 'Manage projects' })
    const row = dialog.getByTestId('project-row').filter({ hasText: name })
    await expect(row).toContainText('1 document')
    await expect(row).toContainText('Current')

    // Archive: gone from the picker, active project falls back to "No project"
    await row.getByRole('button', { name: `Archive ${name}` }).click()
    await expect(dialog.getByTestId('archived-projects')).toContainText(name)
    await expect(picker).toHaveValue('')
    await expect(picker.getByRole('option', { name })).toHaveCount(0)

    // Restore: back in the picker
    await dialog.getByRole('button', { name: `Restore ${name}` }).click()
    await expect(picker.getByRole('option', { name })).toHaveCount(1)

    // Delete: asks first (cancel keeps it), then removes it for good
    await dialog.getByRole('button', { name: `Delete ${name}` }).click()
    expect(await answerConfirm(page, false, `Delete “${name}”?`)).toContain('1 document')
    await expect(dialog.getByText(name)).toBeVisible()
    await dialog.getByRole('button', { name: `Delete ${name}` }).click()
    await answerConfirm(page, true, `Delete “${name}”?`)
    await expect(dialog.getByText(name)).toHaveCount(0)
    await expect(toastWith(page, `Deleted “${name}”`)).toBeVisible()
    await expect(picker.getByRole('option', { name })).toHaveCount(0)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('switching projects clears the tool page: no files, results or job from the other project (regression)', async ({ page }) => {
    const a = `Scope A ${Date.now()}`
    const b = `Scope B ${Date.now()}`
    await page.goto('/')
    await createProject(page, a)

    // Finish a job in project A
    await page.goto('/tools/batch-optimizer')
    await addFiles(page, 'batch-drop', ['photo.jpg', 'photo2.png'])
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('2 done')
    await expect(page).toHaveURL(/\?job=/)

    // Switch to project B: the page starts empty
    await createProject(page, b)
    await expect(page).toHaveURL(/\/tools\/batch-optimizer$/)
    await expect(page.getByTestId('job-summary')).toHaveCount(0)
    await expect(page.getByTestId('file-count')).toHaveCount(0)
    await expect(page.getByTestId('download-zip')).toHaveCount(0)

    // Same for another image tool
    await page.goto('/tools/watermark')
    await addFiles(page, 'watermark-drop', ['photo.jpg'])
    await page.getByLabel('Project', { exact: true }).selectOption({ label: a })
    await expect(page.getByTestId('file-count')).toHaveCount(0)

    // A's job is still reachable in A, through its Jobs list
    await page.getByRole('button', { name: /^Jobs/ }).click()
    await page.getByRole('link', { name: /Batch Optimizer · 2 files/ }).click()
    await expect(page.getByTestId('job-summary')).toContainText('2 done')

    // …but its link doesn't show it inside B
    const jobUrl = page.url()
    await page.getByLabel('Project', { exact: true }).selectOption({ label: b })
    await page.goto(jobUrl)
    await expect(page.getByTestId('job-summary')).toHaveCount(0)
  })

  test('a document from another project is not opened inside the current one', async ({ page }) => {
    const a = `Doc A ${Date.now()}`
    const b = `Doc B ${Date.now()}`
    await page.goto('/')
    await createProject(page, a)
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    const docUrl = page.url()

    // Switching while the editor is open goes to project B's (empty) list
    await createProject(page, b)
    await expect(page).toHaveURL(/\/tools\/sitemap$/)
    await expect(page.getByText('No sitemaps yet')).toBeVisible()

    // Opening A's sitemap by its URL shows a notice instead of the editor
    await page.goto(docUrl)
    const notice = page.getByTestId('other-project')
    await expect(notice).toContainText(`belongs to ${a}`)
    await expect(page.getByTestId('save-status')).toHaveCount(0)
    await notice.getByRole('button', { name: `Switch to ${a}` }).click()
    await expect(page.getByTestId('save-status')).toBeVisible()
    await expect(page.getByLabel('Project', { exact: true }).locator('option:checked')).toHaveText(a)
    expect(page.url()).toBe(docUrl)
  })

  test('Activity: the project’s log of jobs and actions, newest first, per project', async ({ page }) => {
    const a = `Log A ${Date.now()}`
    const b = `Log B ${Date.now()}`
    await page.goto('/')
    await createProject(page, a)

    // a document, a job and an export in project A
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    await page.goto('/tools/watermark')
    await addFiles(page, 'watermark-drop', ['photo.jpg'])
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('1 done')
    await page.goto('/tools/handoff-kit')
    await captureDownload(page, () => page.getByTestId('build-kit').click())

    await page.getByRole('link', { name: 'Activity' }).click()
    await expect(page).toHaveURL(/\/activity$/)
    const log = page.getByTestId('activity-log')
    const rows = log.getByTestId('activity-row')
    await expect(rows.first()).toContainText(`Downloaded the handoff kit “${a} handoff.zip”`)
    await expect(log.getByRole('region', { name: 'Today' })).toBeVisible()
    await expect(log).toContainText('Watermark: 1 file done')
    await expect(log).toContainText('Created the sitemap “Untitled sitemap”')
    await expect(rows.last()).toContainText(`Created the project “${a}”`)

    // filter, then open the job's results from the log
    await page.getByRole('tab', { name: 'Jobs', exact: true }).click()
    await expect(rows).toHaveCount(1)
    await rows.first().getByRole('link', { name: 'Open results' }).click()
    await expect(page).toHaveURL(/\/tools\/watermark\?job=/)
    await expect(page.getByTestId('job-summary')).toContainText('1 done')

    // project B has its own, separate log
    await createProject(page, b)
    await page.goto('/activity')
    await expect(page.getByTestId('activity-row')).toHaveCount(1)
    await expect(page.getByTestId('activity-row')).toContainText(`Created the project “${b}”`)
  })

  test('the sidebar shows the app icon and name; the Jobs tray counts this session', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle('Web Studio Toolkit')
    await expect(page.getByTestId('app-logo')).toHaveAttribute('src', '/favicon.svg')
    await expect(page.getByRole('navigation', { name: 'Tools' })).toContainText('Web Studio Toolkit')
    await expect(page.getByRole('button', { name: /^Jobs · this session/ })).toBeVisible()
    await page.getByRole('button', { name: /^Jobs · this session/ }).click()
    await page.getByRole('link', { name: 'All activity for this project →' }).click()
    await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()
  })

  test('jobs only show in the project they were run in', async ({ page }) => {
    const clientA = `Jobs Client A ${Date.now()}`
    const clientB = `Jobs Client B ${Date.now()}`
    await page.goto('/')
    await createProject(page, clientA)

    // Run a job inside client A
    await page.goto('/tools/watermark')
    await addFiles(page, 'watermark-drop', ['photo.jpg'])
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('1 done')

    const recent = page.getByRole('heading', { name: 'Recent jobs' })
    await page.goto('/')
    await expect(recent).toBeVisible()

    // Switch to a different project: the job must not be listed
    await createProject(page, clientB)
    await expect(recent).toHaveCount(0)
    await page.getByRole('button', { name: /^Jobs/ }).click()
    await expect(page.getByText('No jobs for this project yet this session.')).toBeVisible()

    // Back to A: it's there again
    await page.getByLabel('Project').selectOption({ label: clientA })
    await expect(recent).toBeVisible()
  })
})

test.describe('Batch Optimizer', () => {
  test('converts images to WebP, shows savings, downloads a ZIP', async ({ page }) => {
    await page.goto('/tools/batch-optimizer')
    await addFiles(page, 'batch-drop', ['photo.jpg', 'photo2.png'])
    await page.getByLabel('Resize').selectOption('fit')
    await page.getByLabel('Max width (px)').fill('800')
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('2 done')
    await expect(page.getByRole('cell', { name: /^photo\.webp/ })).toBeVisible()
    await expect(page.getByText('WEBP · 800×500')).toBeVisible()
    // a toast reports the result, with a shortcut to the ZIP
    const done = toastWith(page, 'Batch Optimizer finished')
    await expect(done).toContainText('2 files done.')
    await expect(done.getByRole('button', { name: 'Download all (ZIP)' })).toBeVisible()

    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(zip.name).toMatch(/\.zip$/)
    expect(isZip(zip.bytes)).toBe(true)

    // Re-run with different settings without re-adding files
    await page.getByLabel('Output format').selectOption('jpeg')
    await page.getByTestId('run').click()
    await expect(page.getByText('JPG · 800×500')).toBeVisible()
  })

  test('saves and reloads a preset', async ({ page }) => {
    await page.goto('/tools/batch-optimizer')
    await page.getByLabel('Output format').selectOption('avif')
    await page.getByText('+ Save current settings as preset').click()
    await page.getByLabel('Preset name').fill('E2E AVIF')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.reload()
    await expect(page.getByLabel('Output format')).toHaveValue('webp')
    await page.getByLabel('Saved presets').selectOption({ label: 'E2E AVIF' })
    await expect(page.getByLabel('Output format')).toHaveValue('avif')
  })
})

test.describe('Responsive Set', () => {
  test('generates a picture snippet and ZIP', async ({ page }) => {
    await page.goto('/tools/responsive-set')
    await addFiles(page, 'responsive-drop', ['photo.jpg'])
    await page.getByTestId('run').click()
    const result = page.getByTestId('responsive-result')
    await expect(result).toContainText('<picture>')
    await expect(result).toContainText('/images/photo-400w.avif 400w')
    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
  })
})

test.describe('Social / OG Image', () => {
  test('crop mode: crop, preview, export 1200x630', async ({ page }) => {
    await page.goto('/tools/social-image')
    await page.getByTestId('social-drop-input').setInputFiles(fixture('photo.jpg'))
    await expect(page.getByRole('slider', { name: /Crop area/ })).toBeVisible()
    await expect(page.getByTestId('link-card').getByRole('img')).toBeVisible()
    await page.getByRole('button', { name: 'Smart' }).click()
    // Creating the image is a job, like every other tool: results with downloads, counted in Jobs
    await page.getByTestId('export-crop').click()
    await expect(page.getByTestId('job-summary')).toContainText('1 done')
    await expect(page.getByRole('cell', { name: /^social-1200x630\.jpg/ })).toBeVisible()
    await expect(page).toHaveURL(/\?job=/)
    await expect(toastWith(page, 'Social / OG Image finished')).toBeVisible()
    await page.getByRole('button', { name: /^Jobs/ }).click()
    await expect(page.getByRole('link', { name: /Social \/ OG Image · 1 file/ }).first()).toBeVisible()
    const file = await captureDownload(page, () => page.getByRole('button', { name: 'Download social-1200x630.jpg' }).click())
    expect(file.name).toBe('social-1200x630.jpg')
    expect(isJpeg(file.bytes)).toBe(true)
    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
  })

  test('crop image renders when handed over from the Dashboard (regression)', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('dashboard-drop-input').setInputFiles([fixture('photo.jpg')])
    await page.getByTestId('suggestions').getByText('Social / OG Image').click()
    const source = page.getByRole('img', { name: 'Source' })
    await expect(source).toBeVisible()
    await page.waitForTimeout(1500) // longer than the delayed revoke, to prove the URL stays alive
    await expect.poll(() => source.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1600)
    // Reloading the image element would fail if the blob URL had been revoked
    const stillValid = await source.evaluate(async (img: HTMLImageElement) => (await fetch(img.src)).ok)
    expect(stillValid).toBe(true)
  })

  test('template mode: live preview and export', async ({ page }) => {
    await page.goto('/tools/social-image')
    await page.getByRole('tab', { name: /Template/ }).click()
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Launch week is here')
    await expect(page.getByTestId('template-preview')).toBeVisible()
    await page.getByTestId('export-template').click()
    await expect(page.getByTestId('job-summary')).toContainText('1 done')
    await expect(page.getByRole('cell', { name: 'Template: Launch week is here' })).toBeVisible()
    const png = await captureDownload(page, () => page.getByRole('button', { name: 'Download social-card-1200x630.png' }).click())
    expect(isPng(png.bytes)).toBe(true)
    // reopening it from the Jobs list shows the same result
    await page.goto('/tools/batch-optimizer')
    await page.getByRole('button', { name: /^Jobs/ }).click()
    await page.getByRole('link', { name: /Social \/ OG Image · 1 file/ }).first().click()
    await expect(page.getByRole('cell', { name: /^social-card-1200x630\.png/ })).toBeVisible()
  })
})

test.describe('Watermark', () => {
  test('text watermark: preview, run, download', async ({ page }) => {
    await page.goto('/tools/watermark')
    await addFiles(page, 'watermark-drop', ['photo.jpg', 'photo2.png'])
    await expect(page.getByTestId('watermark-preview')).toBeVisible()
    await page.getByRole('button', { name: 'Tiled' }).click()
    await page.getByLabel('Output format').selectOption('webp')
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('2 done')
    const one = await captureDownload(page, () => page.getByTitle('Download this file').first().click())
    expect(isWebp(one.bytes)).toBe(true)
  })

  test('logo watermark requires a logo', async ({ page }) => {
    await page.goto('/tools/watermark')
    await addFiles(page, 'watermark-drop', ['photo.jpg'])
    await page.getByRole('tab', { name: 'Logo' }).click()
    await expect(page.getByTestId('run')).toBeDisabled()
    await page.getByTestId('watermark-logo-input').setInputFiles(fixture('logo.png'))
    await expect(page.getByTestId('run')).toBeEnabled()
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('1 done')
  })
})
