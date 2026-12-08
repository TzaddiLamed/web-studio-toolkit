import { test as base, expect, type Download, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { FIXTURES } from './global-setup.ts'

export const fixture = (name: string) => join(FIXTURES, name)

/**
 * `test` for every spec: fails the test if the app ever shows a native browser
 * dialog (alert/confirm/prompt). The app uses in-app dialogs (lib/dialogs.ts).
 */
export const test = base.extend<{ noNativeDialogs: void }>({
  noNativeDialogs: [
    async ({ page }, use) => {
      const seen: string[] = []
      page.on('dialog', (d) => {
        // "Leave page? Unsaved changes" is the browser's own, and can't be replaced: let navigation continue
        if (d.type() === 'beforeunload') return void d.accept()
        seen.push(`${d.type()}: ${d.message()}`)
        void d.dismiss()
      })
      await use()
      expect(seen, 'the app should use in-app dialogs, not browser alerts').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** The in-app dialog (confirm/prompt) currently on top. */
export const appDialog = (page: Page, title?: string | RegExp) =>
  title ? page.getByRole('dialog', { name: title }) : page.locator('[role=dialog]').filter({ has: page.getByTestId('dialog-confirm') })

/** Type into an in-app prompt and submit it. */
export async function answerPrompt(page: Page, value: string, title?: string | RegExp) {
  const d = appDialog(page, title)
  await d.getByTestId('dialog-input').fill(value)
  await d.getByTestId('dialog-confirm').click()
  await expect(d).toHaveCount(0)
}

/** Confirm (or cancel) the in-app confirmation; returns its text. */
export async function answerConfirm(page: Page, accept: boolean, title?: string | RegExp): Promise<string> {
  const d = appDialog(page, title)
  await expect(d).toBeVisible()
  const text = (await d.textContent()) ?? ''
  await d.getByTestId(accept ? 'dialog-confirm' : 'dialog-cancel').click()
  await expect(d).toHaveCount(0)
  return text
}

/** Create a project through "+ New project…" and check it's now active. */
export async function createProject(page: Page, name: string) {
  const picker = page.getByLabel('Project', { exact: true })
  await picker.selectOption('__new')
  await answerPrompt(page, name, 'New project')
  await expect(picker.locator('option:checked')).toHaveText(name)
}

/** A toast with this text (most recent first). */
export const toastWith = (page: Page, text: string | RegExp) => page.getByTestId('toast').filter({ hasText: text }).last()

/** Wait for a download triggered by `action` and return its bytes + name. */
export async function captureDownload(page: Page, action: () => Promise<void>): Promise<{ name: string; bytes: Buffer; download: Download }> {
  const [download] = await Promise.all([page.waitForEvent('download'), action()])
  const path = await download.path()
  return { name: download.suggestedFilename(), bytes: readFileSync(path), download }
}

/** Magic-byte checks so we know the file really is what it claims. */
export const isZip = (b: Buffer) => b.subarray(0, 2).toString() === 'PK'
export const isPng = (b: Buffer) => b.subarray(1, 4).toString() === 'PNG'
export const isJpeg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8
export const isWebp = (b: Buffer) => b.subarray(8, 12).toString() === 'WEBP'

export async function addFiles(page: Page, testId: string, files: string[]) {
  await page.getByTestId(`${testId}-input`).setInputFiles(files.map(fixture))
  await expect(page.getByTestId('file-count')).toContainText(`${files.length} file`)
}

/**
 * Read a ZIP into {path: contents} (stored or deflated entries, which is all
 * Python's zipfile writes). Small on purpose: avoids a dependency just for tests.
 */
export function readZip(b: Buffer): Record<string, Buffer> {
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (eocd < 0) throw new Error('Not a ZIP file (no end-of-central-directory record).')
  const count = b.readUInt16LE(eocd + 10)
  let p = b.readUInt32LE(eocd + 16)
  const out: Record<string, Buffer> = {}
  for (let i = 0; i < count; i++) {
    const method = b.readUInt16LE(p + 10)
    const size = b.readUInt32LE(p + 20)
    const nameLen = b.readUInt16LE(p + 28)
    const extraLen = b.readUInt16LE(p + 30)
    const commentLen = b.readUInt16LE(p + 32)
    const local = b.readUInt32LE(p + 42)
    const name = b.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28)
    const raw = b.subarray(start, start + size)
    out[name] = method === 8 ? inflateRawSync(raw) : Buffer.from(raw)
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}
