import type { Page } from '@playwright/test'
import { addFiles, captureDownload, createProject, expect, isZip, readZip, test, toastWith } from './helpers.ts'

async function newDocument(page: Page, tool: string) {
  await page.goto(`/tools/${tool}`)
  await page.getByTestId('new-document').click()
  await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 5000 })
}

test('Handoff Kit bundles one project’s documents, assets and notes into a ZIP', async ({ page }) => {
  // Its own project, so documents made by other tests (in "No project") don't leak in.
  const client = `Handoff Client ${Date.now()}`
  await page.goto('/')
  await createProject(page, client)

  // Two style guides with the same default name + a sitemap
  await newDocument(page, 'style-guide')
  await newDocument(page, 'style-guide')
  await newDocument(page, 'sitemap')

  await page.goto('/tools/handoff-kit')
  await expect(page.getByText(`What to include from “${client}”`)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Untitled style guide' })).toHaveCount(2)
  await expect(page.getByRole('checkbox', { name: 'Untitled sitemap' })).toBeChecked()
  await expect(page.getByText('None in this project.')).toBeVisible() // no wireframes

  await addFiles(page, 'handoff-drop', ['logo.png'])
  await page.getByLabel('Notes for the developer (optional)').fill('Deploy to Netlify by Friday.')
  await expect(page.getByText('3 document(s) + 1 asset(s)')).toBeVisible()

  const zip = await captureDownload(page, () => page.getByTestId('build-kit').click())
  expect(zip.name).toBe(`${client} handoff.zip`)
  await expect(toastWith(page, 'Handoff kit downloaded')).toBeVisible()
  expect(isZip(zip.bytes)).toBe(true)
  const files = readZip(zip.bytes)
  const names = Object.keys(files)
  for (const f of [
    'README.md',
    'style-guide/Untitled style guide/STYLE_GUIDE.md',
    'style-guide/Untitled style guide (2)/tokens.json',
    'sitemap/Untitled sitemap.md',
    'sitemap/Untitled sitemap.svg',
    'assets/logo.png',
  ]) {
    expect(names, f).toContain(f)
  }
  const readme = files['README.md'].toString('utf8')
  expect(readme).toContain(`Project: ${client}`)
  expect(readme).toContain('Deploy to Netlify by Friday.')
  expect(files['assets/logo.png'].subarray(1, 4).toString()).toBe('PNG')
  expect(() => JSON.parse(files['style-guide/Untitled style guide (2)/tokens.json'].toString('utf8'))).not.toThrow()
})

test('Handoff Kit: unticking a document leaves it out', async ({ page }) => {
  const client = `Handoff Untick ${Date.now()}`
  await page.goto('/')
  await createProject(page, client)
  await newDocument(page, 'style-guide')
  await newDocument(page, 'sitemap')

  await page.goto('/tools/handoff-kit')
  await page.getByRole('checkbox', { name: 'Untitled sitemap' }).uncheck()
  await expect(page.getByText('1 document(s) + 0 asset(s)')).toBeVisible()
  const files = readZip((await captureDownload(page, () => page.getByTestId('build-kit').click())).bytes)
  expect(Object.keys(files).some((p) => p.startsWith('sitemap/'))).toBe(false)
  expect(Object.keys(files)).toContain('style-guide/Untitled style guide/STYLE_GUIDE.md')

  // Nothing ticked and no assets: the button is disabled
  await page.getByRole('checkbox', { name: 'Untitled style guide' }).uncheck()
  await expect(page.getByTestId('build-kit')).toBeDisabled()
})
