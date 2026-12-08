import type { Page } from '@playwright/test'
import { answerConfirm, answerPrompt, createProject, expect, test, toastWith } from './helpers.ts'

/** Each test works in its own project so other specs' wireframes don't show up. */
async function freshProject(page: Page, label: string) {
  const name = `${label} ${Date.now()}`
  await page.goto('/')
  await createProject(page, name)
}

const row = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true })

async function newSitemap(page: Page) {
  await page.goto('/tools/sitemap')
  await page.getByTestId('new-document').click()
  await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
}

test.describe('Wireframes: folders, subpages and sitemap links', () => {
  test('Build from sitemap creates a linked wireframe per page, nested like the sitemap', async ({ page }) => {
    await freshProject(page, 'Tree Import')
    await newSitemap(page) // default template: Home, About, Services › Service detail, …
    await page.goto('/tools/wireframes')
    await page.getByTestId('build-from-sitemap').click()
    const dialog = page.getByRole('dialog', { name: 'Build wireframes from a sitemap' })
    await expect(dialog).toContainText('Creates the folder')
    await dialog.getByTestId('run-import').click()
    await expect(toastWith(page, /^Built \d+ wireframes from “Untitled sitemap”/)).toBeVisible()

    const folder = row(page, 'Untitled sitemap')
    await expect(folder).toHaveAttribute('aria-level', '1')
    await expect(folder.getByTestId('sitemap-badge')).toContainText('Sitemap: Untitled sitemap')
    await expect(row(page, 'Home')).toHaveAttribute('aria-level', '2')
    await expect(row(page, 'Services')).toHaveAttribute('aria-level', '2')
    await expect(row(page, 'Service detail')).toHaveAttribute('aria-level', '3') // subpage
    await expect(row(page, 'Service detail').getByTestId('sitemap-badge')).toContainText('/services/service-detail')
    const count = await page.getByTestId('tree-row').count()

    // Running it again reuses everything (no duplicates)
    await page.getByTestId('build-from-sitemap').click()
    await expect(page.getByRole('dialog')).toContainText('Uses the folder')
    await page.getByTestId('run-import').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(toastWith(page, /\(0 new, \d+ reused\)/)).toBeVisible()
    await expect(page.getByTestId('tree-row')).toHaveCount(count)

    // The sitemap knows the links too: open it from the badge
    await row(page, 'Service detail').getByTestId('sitemap-badge').click()
    await expect(page.getByTestId('save-status')).toBeVisible()
    await expect(page.getByLabel('Has a wireframe').first()).toBeVisible()

    // The editor shows where the wireframe lives and its sitemap page
    await page.goto('/tools/wireframes')
    await row(page, 'Service detail').getByRole('link', { name: /Service detail/ }).click()
    const location = page.getByTestId('wireframe-location')
    await expect(location).toContainText('Untitled sitemap')
    await expect(location).toContainText('Services')
    await expect(location).toContainText('/services/service-detail')
  })

  test('folders, drag into a folder, Move to…, link to a sitemap page, delete keeps contents', async ({ page }) => {
    await freshProject(page, 'Tree Manual')
    await newSitemap(page)
    await page.goto('/tools/wireframes')

    await page.getByTestId('new-folder').click()
    await answerPrompt(page, 'Landing pages', 'New folder')
    await expect(toastWith(page, 'Folder “Landing pages” created')).toBeVisible()
    await expect(row(page, 'Landing pages')).toContainText('Empty')

    await page.getByTestId('new-document').click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    await page.goto('/tools/wireframes')
    const wf = row(page, 'Untitled wireframe')
    await expect(wf).toHaveAttribute('aria-level', '1')

    // Drag the wireframe onto the folder → it goes inside
    await wf.dragTo(row(page, 'Landing pages'))
    await expect(row(page, 'Untitled wireframe')).toHaveAttribute('aria-level', '2')
    await expect(row(page, 'Landing pages')).toContainText('1 item')
    await expect(toastWith(page, 'Moved “Untitled wireframe” into “Landing pages”')).toBeVisible()

    // Move to… (keyboard-friendly) back to the top level
    await row(page, 'Untitled wireframe').getByRole('button', { name: 'More actions for Untitled wireframe' }).click()
    await page.getByRole('menuitem', { name: 'Move to…' }).click()
    const move = page.getByRole('dialog', { name: 'Move “Untitled wireframe”' })
    await move.getByLabel('Move into').selectOption({ label: 'Top level' })
    await move.getByRole('button', { name: 'Move here' }).click()
    await expect(row(page, 'Untitled wireframe')).toHaveAttribute('aria-level', '1')

    // Link it to the sitemap's Contact page
    await row(page, 'Untitled wireframe').getByRole('button', { name: 'More actions for Untitled wireframe' }).click()
    await page.getByRole('menuitem', { name: 'Link to a sitemap page…' }).click()
    const link = page.getByRole('dialog', { name: 'Link “Untitled wireframe” to a sitemap page' })
    await link.getByLabel('Page').selectOption({ label: ' Contact  /contact' })
    await link.getByTestId('save-link').click()
    await expect(row(page, 'Untitled wireframe').getByTestId('sitemap-badge')).toContainText('/contact')

    // Subpage via the row's + button, then delete the parent: the subpage stays
    await row(page, 'Untitled wireframe').getByRole('button', { name: 'New subpage of Untitled wireframe' }).click()
    await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
    await page.goto('/tools/wireframes')
    await expect(page.getByTestId('tree-row').filter({ hasText: 'Untitled wireframe' })).toHaveCount(2)
    const parent = page.locator('[data-testid="tree-row"][aria-level="1"]').filter({ hasText: 'Untitled wireframe' })
    await parent.getByRole('button', { name: 'More actions for Untitled wireframe' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    expect(await answerConfirm(page, true, 'Delete “Untitled wireframe”?')).toContain('1 item inside is kept')
    await expect(page.getByTestId('tree-row').filter({ hasText: 'Untitled wireframe' })).toHaveCount(1)
    await expect(row(page, 'Untitled wireframe')).toHaveAttribute('aria-level', '1')
  })
})
