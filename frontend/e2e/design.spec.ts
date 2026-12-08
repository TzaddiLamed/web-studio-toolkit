import type { Page } from '@playwright/test'
import { answerConfirm, captureDownload, expect, isZip, test, toastWith } from './helpers.ts'

/** Screen position of the n-th element (draggable shape) on the wireframe canvas. */
async function elementCenter(page: Page, n = 0) {
  const canvas = (await page.getByTestId('wf-canvas').boundingBox())!
  const r = await page.evaluate((i) => {
    type Node = { draggable(): boolean; getClassName(): string; getClientRect(): { x: number; y: number; width: number; height: number } }
    const stage = (window as unknown as { __studioStage: { find(fn: (n: Node) => boolean): Node[] } }).__studioStage
    const els = stage.find((node) => node.getClassName() === 'Group' && node.draggable())
    return els[i].getClientRect()
  }, n)
  return { x: canvas.x + r.x + r.width / 2, y: canvas.y + r.y + r.height / 2 }
}

test.describe('Phase 4: design tools', () => {
  test('Style Guide: edit with live preview, autosave, export', async ({ page }) => {
    await page.goto('/tools/style-guide')
    await page.getByTestId('new-document').click()
    const preview = page.getByTestId('style-preview')
    await expect(preview).toBeVisible()

    await page.getByLabel('Brand name').fill('Acme Studio')
    await expect(preview.getByRole('heading', { name: 'Acme Studio' })).toBeVisible() // live preview
    await page.getByRole('button', { name: /Colors/ }).first().click()
    const primary = page.getByTestId('color-token').first()
    await primary.getByRole('textbox').nth(1).fill('#7c3aed')
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })

    // persisted after a reload
    await page.reload()
    await expect(page.getByLabel('Brand name')).toHaveValue('Acme Studio')
    await page.getByRole('button', { name: /Guidelines/ }).click()
    await expect(page.getByTestId('contrast-audit')).toContainText('All pass')

    await page.getByTestId('open-export').click()
    const dialog = page.getByRole('dialog', { name: 'Export style guide' })
    await expect(dialog).toContainText('# Acme Studio: Style Guide')
    await dialog.getByRole('button', { name: /tokens\.json/ }).click()
    await expect(dialog).toContainText('"$type": "color"')
    const zip = await captureDownload(page, () => page.getByTestId('download-style-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
    expect(zip.name).toBe('Untitled style guide.zip') // named after the document

    // listed with its swatches
    await page.goto('/tools/style-guide')
    await expect(page.getByTestId('document-list')).toContainText('Untitled style guide')
  })

  test('Sitemap: keyboard outliner, undo, diagram, wireframe link, export', async ({ page }) => {
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    const outline = page.getByTestId('outline')
    await expect(outline.getByRole('treeitem')).toHaveCount(11)

    // Enter adds a page after "Contact"; type its name; Tab nests it under Contact
    const contact = outline.getByRole('textbox').filter({ has: page.locator('[value="Contact"]') }).or(outline.locator('input[value="Contact"]'))
    await contact.first().click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Locations')
    const row = outline.getByRole('treeitem').filter({ has: page.locator('input[value="Locations"]') })
    await expect(row).toHaveAttribute('aria-level', '2') // sibling of Contact
    await page.keyboard.press('Tab')
    await expect(row).toHaveAttribute('aria-level', '3') // nested under Contact
    await expect(row).toContainText('/contact/locations')
    await page.keyboard.press('Control+z')
    await expect(row).toHaveAttribute('aria-level', '2')
    await expect(row).not.toContainText('/contact/')

    // details panel + create a linked wireframe
    await page.getByTestId('create-wireframe').click()
    await expect(page.getByRole('link', { name: 'Open wireframe' })).toBeVisible()

    await page.getByRole('tab', { name: /Diagram/ }).click()
    await expect(page.getByTestId('diagram').getByRole('button', { name: 'Locations' })).toBeVisible()

    await page.getByTestId('sitemap-export').click()
    const md = await captureDownload(page, () => page.getByRole('button', { name: /Markdown outline/ }).click())
    expect(md.bytes.toString()).toContain('**Locations** `/locations`')
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
  })

  test('Sitemap: delete pages from the outline (row button and toolbar), with undo', async ({ page }) => {
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    const outline = page.getByTestId('outline')
    const items = outline.getByRole('treeitem')
    await expect(items).toHaveCount(11)

    // Row trash button: a page without sub-pages goes straight away
    await outline.locator('input[value="Contact"]').hover()
    await outline.getByRole('button', { name: 'Delete Contact' }).click()
    await expect(items).toHaveCount(10)
    await expect(outline.locator('input[value="Contact"]')).toHaveCount(0)

    // …and Ctrl+Z brings it back
    await outline.locator('input[value="Blog"]').click()
    await page.keyboard.press('Control+z')
    await expect(outline.locator('input[value="Contact"]')).toHaveCount(1)

    // A page with sub-pages asks first; cancelling keeps everything
    await outline.locator('input[value="About"]').hover()
    await outline.getByRole('button', { name: 'Delete About' }).click()
    expect(await answerConfirm(page, false, 'Delete “About”?')).toContain('Its 1 sub-page is deleted too')
    await expect(items).toHaveCount(11)

    // Toolbar Delete works on the selected page; accepting removes the sub-page too
    await outline.locator('input[value="About"]').click()
    await page.getByTestId('delete-selected').click()
    await answerConfirm(page, true, 'Delete “About”?')
    await expect(items).toHaveCount(9)
    // the toast's Undo brings both pages back
    await toastWith(page, 'Deleted “About” and 1 sub-page').getByRole('button', { name: 'Undo' }).click()
    await expect(items).toHaveCount(11)
    await outline.locator('input[value="About"]').click()
    await page.getByTestId('delete-selected').click()
    await answerConfirm(page, true, 'Delete “About”?')
    await expect(items).toHaveCount(9)
    await expect(outline.locator('input[value="Team"]')).toHaveCount(0)

    // The home page can't be deleted
    await outline.getByLabel('Page title (home)').click()
    await expect(page.getByTestId('delete-selected')).toBeDisabled()
    await expect(outline.getByRole('treeitem').first().getByTestId('delete-page-row')).toHaveCount(0)
  })

  test('Wireframes: section library is grouped and can be filtered', async ({ page }) => {
    await page.goto('/tools/wireframes')
    await page.getByTestId('new-document').click()
    const library = page.getByTestId('section-library')
    for (const group of ['General', 'Local business', 'Events', 'Shop', 'Content']) await expect(library.getByRole('region', { name: `${group} sections` })).toBeVisible()
    await library.getByLabel('Filter sections').fill('ecommerce')
    await expect(library.getByRole('button', { name: /^Add .* section$/ })).toHaveCount(4)
    await library.getByLabel('Filter sections').fill('hours of operation')
    await library.getByRole('button', { name: 'Add Opening hours section' }).click()
    await expect(page.getByTestId('inspector').getByLabel('Name', { exact: true })).toHaveValue('Opening hours')
    await library.getByLabel('Filter sections').fill('nothing like this')
    await expect(library).toContainText('No sections match')
  })

  test('Sitemap: holding Backspace on an empty name never deletes pages or steals focus (regression)', async ({ page }) => {
    await page.goto('/tools/sitemap')
    await page.getByTestId('new-document').click()
    const outline = page.getByTestId('outline')
    const items = outline.getByRole('treeitem')
    await expect(items).toHaveCount(11)
    const team = outline.locator('input[value="Team"]')
    await team.click()
    await page.keyboard.press('Control+a')
    for (let i = 0; i < 30; i++) await page.keyboard.press('Backspace') // like holding the key
    await expect(items).toHaveCount(11) // nothing deleted
    await expect(outline.locator('input[value="About"]')).toHaveCount(1) // parent name untouched
    const teamRow = items.nth(2).getByRole('textbox')
    await expect(teamRow).toBeFocused()
    await expect(teamRow).toHaveValue('')

    // clicking away restores the name it had before editing
    const contact = outline.locator('input[value="Contact"]')
    await contact.click()
    await expect(teamRow).toHaveValue('Team')

    // typing in other pages keeps the cursor there (no jumping back)
    await page.keyboard.press('End')
    await page.keyboard.type('Us')
    await expect(outline.locator('input[value="ContactUs"]')).toBeFocused()
    const blog = outline.locator('input[value="Blog"]')
    await blog.click()
    await page.keyboard.press('End')
    await page.keyboard.type(' & news')
    await expect(outline.locator('input[value="Blog & news"]')).toBeFocused()
    await expect(teamRow).toHaveValue('Team')

    // a brand-new page left empty gets a default name
    await page.keyboard.press('Enter')
    await expect(items).toHaveCount(12)
    await page.getByRole('heading', { name: 'Progress' }).or(page.getByText('Progress')).first().click()
    await expect(outline.locator('input[value="Untitled page"]')).toHaveCount(1)
  })

  test('Wireframes: sections, select & nudge, undo, text edit, breakpoints, export', async ({ page }) => {
    await page.goto('/tools/wireframes')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('wf-canvas')).toBeVisible()
    await page.getByRole('button', { name: 'Add Navbar section' }).click()
    await page.getByRole('button', { name: 'Add Hero section' }).click()
    await expect(page.getByTestId('inspector')).toContainText('Section')

    // click the hero headline (element #? : navbar has 6 elements: logo, 4 links, button)
    await page.keyboard.press('Control+0')
    const title = await elementCenter(page, 6)
    await page.mouse.click(title.x, title.y)
    const inspector = page.getByTestId('inspector')
    await expect(inspector.getByRole('heading', { name: 'Text' })).toBeVisible()
    const x = inspector.getByLabel('x', { exact: true })
    const before = Number(await x.inputValue())
    await page.keyboard.press('ArrowRight')
    await expect(x).toHaveValue(String(before + 8)) // nudged one grid step
    await page.keyboard.press('Control+z')
    await expect(x).toHaveValue(String(before))

    // text style comes from the type scale
    await inspector.getByRole('radio', { name: /^H2/ }).click()
    await expect(inspector.getByRole('radio', { name: /^H2/ })).toHaveAttribute('aria-checked', 'true')

    // double-click to edit text in place
    const pos = await elementCenter(page, 6)
    await page.mouse.dblclick(pos.x, pos.y)
    const editor = page.getByLabel('Edit text')
    await expect(editor).toBeVisible()
    await editor.fill('Websites that convert')
    await editor.press('Control+Enter')
    await expect(inspector.getByLabel('Text', { exact: true })).toHaveValue('Websites that convert')

    // autosaved; reload keeps it
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    await page.reload()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('inspector')).toContainText('2 sections')

    // add a mobile breakpoint (sections are rebuilt, text kept)
    await page.getByRole('button', { name: /Mobile 375/ }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('inspector')).toContainText('Mobile')

    await page.getByTestId('wf-export').click()
    const pdf = await captureDownload(page, () => page.getByTestId('export-pdf').click())
    expect(pdf.bytes.subarray(0, 4).toString()).toBe('%PDF')

    // list card shows a thumbnail
    await page.goto('/tools/wireframes')
    await expect(page.getByTestId('document-list').getByRole('img').first()).toBeVisible({ timeout: 10000 })
  })

  test('Wireframes: section resize follows the cursor during the drag, one undo step (regression)', async ({ page }) => {
    await page.goto('/tools/wireframes')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('wf-canvas')).toBeVisible()
    await page.getByRole('button', { name: 'Add Call to action section' }).click()
    await page.keyboard.press('Control+0')
    const height = page.getByTestId('inspector').getByLabel('Height (px)')
    const start = Number(await height.inputValue())

    // The resize handle is the only draggable Rect (the selected section's bottom tab)
    const canvas = (await page.getByTestId('wf-canvas').boundingBox())!
    const handle = await page.evaluate(() => {
      type Node = { draggable(): boolean; getClassName(): string; getClientRect(): { x: number; y: number; width: number; height: number } }
      const stage = (window as unknown as { __studioStage: { find(fn: (n: Node) => boolean): Node[]; scaleX(): number } }).__studioStage
      const r = stage.find((n) => n.getClassName() === 'Rect' && n.draggable())[0].getClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, scale: stage.scaleX() }
    })
    const hx = canvas.x + handle.x
    const hy = canvas.y + handle.y
    const handleY = () =>
      page.evaluate(() => {
        type Node = { draggable(): boolean; getClassName(): string; getClientRect(): { y: number; height: number } }
        const stage = (window as unknown as { __studioStage: { find(fn: (n: Node) => boolean): Node[] } }).__studioStage
        const r = stage.find((n) => n.getClassName() === 'Rect' && n.draggable())[0].getClientRect()
        return r.y + r.height / 2
      })

    await page.mouse.move(hx, hy)
    await page.mouse.down()
    const dy = 160 * handle.scale // 160 frame px down
    for (let i = 1; i <= 8; i++) await page.mouse.move(hx, hy + (dy * i) / 8)
    // Still holding the button: the section has already grown, on the 8px grid…
    await expect.poll(async () => Number(await height.inputValue())).toBeGreaterThanOrEqual(start + 144)
    const mid = Number(await height.inputValue())
    expect(mid % 8).toBe(0)
    // …and the handle sits on the section's bottom edge, not ahead of it
    expect(Math.abs(canvas.y + (await handleY()) - (hy + (mid - start) * handle.scale))).toBeLessThan(2)
    await page.mouse.up()
    await expect(height).toHaveValue(String(mid)) // no jump on release

    // The whole drag is a single undo step
    await page.keyboard.press('Control+z')
    await expect(height).toHaveValue(String(start))
  })

  test('Wireframes use the linked style guide type scale', async ({ page }) => {
    await page.goto('/tools/style-guide')
    await page.getByTestId('new-document').click()
    await page.getByLabel('Brand name').fill('Scale Co')
    await page.getByRole('button', { name: /Typography/ }).click()
    await page.getByLabel('Base size (px)').fill('20')
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })

    await page.goto('/tools/wireframes')
    await page.getByTestId('new-document').click()
    await page.getByLabel('Style guide').selectOption({ label: 'Untitled style guide' })
    await page.getByRole('button', { name: 'Add Hero section' }).click()
    await page.getByRole('tab', { name: 'Elements' }).click()
    await page.getByRole('button', { name: 'Add Text' }).click()
    // Body size now comes from the guide (base 20px)
    await expect(page.getByTestId('inspector').getByRole('radio', { name: /^Body\s*20px/ })).toBeVisible()
  })

  test('Social template can use style guide colors', async ({ page }) => {
    await page.goto('/tools/style-guide')
    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    await page.goto('/tools/social-image')
    await page.getByRole('tab', { name: /Template/ }).click()
    await page.getByLabel('Use a style guide').selectOption({ index: 1 })
    await expect(page.getByText(/Applied “Untitled style guide”/)).toBeVisible()
  })
})
