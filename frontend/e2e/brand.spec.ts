import type { Locator } from '@playwright/test'
import { addFiles, captureDownload, expect, fixture, isZip, test } from './helpers.ts'

/** Read one pixel of a rendered <img> (after it has loaded). */
async function pixel(img: Locator, x: number, y: number) {
  return img.evaluate(async (el: HTMLImageElement, [px, py]) => {
    await el.decode()
    const c = document.createElement('canvas')
    c.width = el.naturalWidth
    c.height = el.naturalHeight
    const ctx = c.getContext('2d')!
    ctx.drawImage(el, 0, 0)
    const [r, g, b, a] = ctx.getImageData(px, py, 1, 1).data
    return { r, g, b, a }
  }, [x, y] as const)
}

test.describe('Phase 3: brand tools', () => {
  test('Logo Prep: clear background options and a transparency guarantee', async ({ page }) => {
    await page.goto('/tools/logo-prep')
    await addFiles(page, 'logo-drop', ['logo-white.png', 'icon-star.svg'])
    // every background option is explained in the UI, including what "AI" means
    const bg = page.getByRole('radiogroup', { name: 'Background' })
    await expect(bg.getByRole('radio', { name: /Remove background: automatic/ })).toHaveAttribute('aria-checked', 'true')
    await expect(bg.getByRole('radio', { name: /Smart cut-out \(AI\)/ })).toContainText('An AI model finds the logo')
    const preview = page.getByTestId('logo-preview')
    await expect(preview).toBeVisible()
    expect(await pixel(preview, 0, 0)).toMatchObject({ a: 0 }) // corner is transparent
    // the export check confirms it in plain words
    const summary = page.getByTestId('export-summary')
    await expect(summary).toContainText('Background will be removed')
    await expect(summary).toContainText(/Checked on the preview: \d+% of logo-white\.png is transparent/)
    await expect(page.getByTestId('transparency-readout')).toContainText('% of this image is transparent')
    // keeping the background is reported honestly
    await bg.getByRole('radio', { name: /Keep background/ }).click()
    await expect(summary).toContainText('Background kept as is')
    await expect(summary).toContainText('has a solid background, which will be kept')
    await bg.getByRole('radio', { name: /Remove background: automatic/ }).click()

    await page.getByRole('radio', { name: 'Solid color', exact: true }).click()
    await page.getByRole('button', { name: 'White', exact: true }).click()
    await page.getByTestId('run').click()
    await expect(page.getByTestId('job-summary')).toContainText('2 done')
    await expect(page.getByText('✓ Transparent background').first()).toBeVisible()
    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
  })

  test('Logo Prep: Tint renders shades of the chosen color ("goldscale")', async ({ page }) => {
    await page.goto('/tools/logo-prep')
    await addFiles(page, 'logo-drop', ['logo-white.png'])
    await page.getByRole('radio', { name: 'Tint (shades of one color)', exact: true }).click()
    await page.getByRole('button', { name: 'Gold', exact: true }).click()
    const preview = page.getByTestId('logo-preview')
    // the red logo turns gold: center pixel is exactly the chosen gold (#c9a227)
    await expect.poll(async () => {
      const box = await preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
      const c = await pixel(preview, Math.floor(box[0] / 2), Math.floor(box[1] / 2))
      return [c.r, c.g, c.b]
    }).toEqual([0xc9, 0xa2, 0x27])
  })

  test('Logo Cloud: live preview updates as settings change, then export', async ({ page }) => {
    await page.goto('/tools/logo-cloud')
    await addFiles(page, 'cloud-drop', ['logo-white.png', 'wordmark-white.png', 'icon-star.svg'])
    // no button press needed: the preview appears on its own
    const imgs = page.getByTestId('cloud-preview').getByRole('img')
    await expect(imgs).toHaveCount(3)
    await expect(page.getByTestId('preview-status')).toHaveText('Up to date')
    for (const img of await imgs.all()) {
      expect(Number(await img.getAttribute('width'))).toBeLessThanOrEqual(180)
      expect(Number(await img.getAttribute('height'))).toBeLessThanOrEqual(64)
    }
    const square = imgs.nth(0)
    const before = Number(await square.getAttribute('width'))
    // change a setting -> the preview regenerates automatically
    await page.getByLabel('Base size').fill('80')
    await expect.poll(async () => Number(await square.getAttribute('width'))).toBeGreaterThan(before)
    // recolor live, too
    const srcBefore = await square.getAttribute('src')
    await page.getByRole('radio', { name: 'Invert', exact: true }).click()
    await expect.poll(() => square.getAttribute('src')).not.toBe(srcBefore)

    await expect(page.getByText('<ul class="logo-cloud"')).toBeVisible()
    await page.getByRole('tab', { name: 'Tailwind' }).click()
    await expect(page.getByText(/flex flex-wrap items-center justify-center/)).toBeVisible()
    await page.getByTestId('run').click()
    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
  })

  test('Favicons: generates the icon set and head snippet', async ({ page }) => {
    await page.goto('/tools/favicons')
    await page.getByTestId('favicon-drop-input').setInputFiles(fixture('icon-star.svg'))
    await page.getByLabel('Site name').fill('E2E Site')
    await page.getByTestId('run').click()
    await expect(page.getByTestId('tab-preview')).toContainText('E2E Site')
    await expect(page.getByText('<link rel="apple-touch-icon"')).toBeVisible()
    await expect(page.getByText('favicon.ico', { exact: true })).toBeVisible()
    const zip = await captureDownload(page, () => page.getByTestId('download-zip').click())
    expect(isZip(zip.bytes)).toBe(true)
  })

  test('Colors: extract palette → shades → contrast fix', async ({ page }) => {
    await page.goto('/tools/colors')
    await page.getByRole('tab', { name: /Palette from image/ }).click()
    await page.getByTestId('palette-drop-input').setInputFiles(fixture('logo-white.png'))
    await page.getByTestId('extract').click()
    const palette = page.getByTestId('palette')
    await expect(palette.getByText(/^#[0-9a-f]{6}$/).first()).toBeVisible()
    await palette.getByTitle('Make a shade scale').first().click()
    await expect(page.getByTestId('shade-scale').locator('li')).toHaveCount(11)
    await expect(page.getByText('@theme {')).toBeVisible()

    await page.getByRole('tab', { name: /Contrast/ }).click()
    await page.getByLabel('Text / foreground').fill('#aaaaaa')
    await page.getByLabel('Background').fill('#ffffff')
    await expect(page.getByTestId('contrast-ratio')).toHaveText('2.32:1')
    await page.getByRole('button', { name: 'Use', exact: true }).first().click()
    const ratio = parseFloat((await page.getByTestId('contrast-ratio').textContent()) ?? '0')
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  test('SVG Tools: optimize + currentColor + React component', async ({ page }) => {
    await page.goto('/tools/svg-tools')
    await addFiles(page, 'svg-drop', ['icon-star.svg'])
    await expect(page.getByTestId('color-map').locator('input[type=color]')).toHaveCount(2)
    await page.getByRole('switch', { name: 'Use currentColor' }).click()
    await page.getByLabel('React component (TypeScript .tsx)').check()
    await page.getByLabel('Component name suffix').fill('Icon')
    await page.getByTestId('run').click()
    const result = page.getByTestId('svg-result')
    await expect(result).toContainText('icon-star.svg')
    await result.getByRole('tab', { name: 'IconStarIcon.tsx' }).click()
    await expect(result).toContainText('export default function IconStarIcon(props: SVGProps<SVGSVGElement>)')
    await expect(result).toContainText('currentColor')
  })

  test('Fonts: converts to WOFF2 with live preview and CSS', async ({ page }) => {
    await page.goto('/tools/fonts')
    await addFiles(page, 'font-drop', ['E2ESans-Bold.ttf'])
    await page.getByTestId('run').click()
    const card = page.getByTestId('font-result')
    await expect(card).toContainText('E2E Sans')
    await expect(card).toContainText('weight 700')
    await expect(page.getByText('@font-face {')).toBeVisible()
    await expect(page.getByText('font-weight: 700;')).toBeVisible()
    // the preview actually uses the converted font
    await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.startsWith('studio-preview') && f.status === 'loaded'))).toBe(true)
    const woff2 = await captureDownload(page, () => card.getByTitle('Download E2ESans-Bold.woff2').click())
    expect(woff2.bytes.subarray(0, 4).toString()).toBe('wOF2')
  })

  test('Dashboard suggests the Fonts tool for a font file', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('dashboard-drop-input').setInputFiles(fixture('E2ESans-Bold.ttf'))
    await page.getByTestId('suggestions').getByText('Fonts').click()
    await expect(page.getByTestId('file-count')).toContainText('1 file')
  })
})
