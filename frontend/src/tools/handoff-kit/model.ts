/**
 * Handoff Kit: pure logic that turns a project's documents + extra assets
 * into the file map sent to `POST /api/export/zip`. No React, no fetch, so
 * it's unit-tested directly (handoff-kit.test.ts).
 */
import type { Doc } from '../../lib/documents'
import { normalizeSitemap, toMarkdown as sitemapMd, toSvg as sitemapSvg } from '../sitemap/model'
import { APP_NAME } from '../../lib/brand'
import { allExports } from '../style-guide/exporters'
import { normalizeStyleGuide } from '../style-guide/model'

/** Make a document name safe as a file/folder name (Windows-safe, never empty, no "." / ".."). */
export function safeName(s: string): string {
  return s.replace(/[<>:"/\\|?*]+/g, '').replace(/^[\s.]+|[\s.]+$/g, '') || 'untitled'
}

/**
 * File names for each document, unique per kind: two style guides both called
 * "Untitled style guide" become "Untitled style guide" and "Untitled style guide (2)"
 * (otherwise the second would silently overwrite the first in the ZIP).
 */
export function uniqueNames(docs: Pick<Doc, 'id' | 'kind' | 'name'>[], folderOf: (id: number) => string = () => ''): Map<number, string> {
  const used = new Map<string, Set<string>>()
  const out = new Map<number, string>()
  for (const d of docs) {
    const key = `${d.kind}|${folderOf(d.id)}` // unique within the same folder
    const taken = used.get(key) ?? new Set<string>()
    used.set(key, taken)
    const base = safeName(d.name)
    let n = base
    for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${base} (${i})`
    taken.add(n.toLowerCase())
    out.set(d.id, n)
  }
  return out
}

export interface KitAsset {
  /** Relative path (keeps folder structure), e.g. "logos/logo.svg". */
  path: string
  /** Base64 or a data: URL. */
  data: string
}

export interface KitInput {
  name: string
  projectName: string
  docs: Doc<unknown>[]
  assets: KitAsset[]
  notes: string
  generatedAt: Date
  /** Folder/parent-page names above each wireframe (from the Wireframes tree), outermost first. */
  wireframeFolders?: ReadonlyMap<number, string[]>
}

export interface KitFiles {
  files: Record<string, string>
  binary: Record<string, string>
}

export function buildKit({ name, projectName, docs, assets, notes, generatedAt, wireframeFolders }: KitInput): KitFiles {
  const files: Record<string, string> = {}
  const binary: Record<string, string> = {}
  const index: string[] = []
  const folder = (id: number) => (wireframeFolders?.get(id) ?? []).map((f) => `${safeName(f)}/`).join('')
  const names = uniqueNames(docs, (id) => (docs.find((d) => d.id === id)?.kind === 'wireframe' ? folder(id) : ''))
  for (const doc of docs) {
    const n = (doc.kind === 'wireframe' ? folder(doc.id) : '') + names.get(doc.id)!
    if (doc.kind === 'style-guide') {
      for (const [file, text] of Object.entries(allExports(normalizeStyleGuide(doc.data)))) files[`style-guide/${n}/${file}`] = text
      index.push(`- **Style guide: ${doc.name}**: \`style-guide/${n}/STYLE_GUIDE.md\` (+ tokens.json, theme.css, Tailwind)`)
    } else if (doc.kind === 'sitemap') {
      const data = normalizeSitemap(doc.data)
      files[`sitemap/${n}.md`] = sitemapMd(data, doc.name)
      files[`sitemap/${n}.svg`] = sitemapSvg(data, doc.name)
      index.push(`- **Sitemap: ${doc.name}**: \`sitemap/${n}.md\` (outline) and \`sitemap/${n}.svg\` (diagram)`)
    } else {
      const data = (doc.data ?? {}) as { preview?: { thumbnail?: string | null } }
      files[`wireframes/${n}.json`] = JSON.stringify({ name: doc.name, ...data, preview: undefined }, null, 2)
      const thumb = data.preview?.thumbnail
      if (thumb) binary[`wireframes/${n}-preview.jpg`] = thumb
      index.push(
        `- **Wireframe: ${doc.name}**: \`wireframes/${n}.json\`${thumb ? ` (preview: \`wireframes/${n}-preview.jpg\`)` : ''}. Export full-size PNG/PDF from the Wireframes tool.`,
      )
    }
  }
  for (const a of assets) binary[`assets/${a.path}`] = a.data
  if (assets.length) index.push(`- **Assets**: ${assets.length} file(s) in \`assets/\``)
  files['README.md'] = [
    `# ${name}`,
    '',
    `Project: ${projectName} · Generated ${generatedAt.toLocaleString()} with ${APP_NAME}`,
    '',
    '## Contents',
    '',
    ...index,
    '',
    ...(notes.trim() ? ['## Notes', '', notes.trim(), ''] : []),
    '## For developers and AI agents',
    '',
    '- Follow `STYLE_GUIDE.md`: use the tokens, never hard-coded values.',
    '- Page structure and URLs are in the sitemap outline.',
  ].join('\n')
  return { files, binary }
}
