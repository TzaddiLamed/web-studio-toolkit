import { describe, expect, it } from 'vitest'
import type { Doc, DocKind } from '../../lib/documents'
import { defaultSitemap } from '../sitemap/model'
import { defaultStyleGuide } from '../style-guide/model'
import { defaultWireframe } from '../wireframes/model'
import { buildKit, safeName, uniqueNames, type KitInput } from './model'

let nextId = 1
function doc(kind: DocKind, name: string, data: unknown): Doc<unknown> {
  return { id: nextId++, kind, name, data, project_id: 1, created_at: '', updated_at: '', parent_id: null, sort_order: nextId }
}

const THUMB = 'data:image/jpeg;base64,/9j/AAAA'
const input = (over: Partial<KitInput> = {}): KitInput => ({
  name: 'Acme handoff',
  projectName: 'Acme',
  docs: [],
  assets: [],
  notes: '',
  generatedAt: new Date(2026, 11, 7, 9, 30),
  ...over,
})

describe('safeName', () => {
  it('removes characters that are invalid in file names', () => {
    expect(safeName('Acme: v2 / "final"?')).toBe('Acme v2  final')
    expect(safeName('a<b>c|d*e\\f')).toBe('abcdef')
  })
  it('never returns an empty, "." or ".." name, and drops trailing dots (Windows)', () => {
    for (const bad of ['', '   ', '///', '.', '..', '...']) expect(safeName(bad)).toBe('untitled')
    expect(safeName('Brand v1.')).toBe('Brand v1')
    expect(safeName('  Brand  ')).toBe('Brand')
  })
})

describe('uniqueNames', () => {
  it('numbers duplicates within a kind (case-insensitive) but not across kinds', () => {
    const docs = [doc('style-guide', 'Untitled', null), doc('style-guide', 'untitled', null), doc('style-guide', 'Untitled', null), doc('sitemap', 'Untitled', null)]
    const names = uniqueNames(docs)
    expect(docs.map((d) => names.get(d.id))).toEqual(['Untitled', 'untitled (2)', 'Untitled (3)', 'Untitled'])
  })
  it('compares after sanitizing ("A/B" and "AB" collide)', () => {
    const docs = [doc('sitemap', 'A/B', null), doc('sitemap', 'AB', null)]
    const names = uniqueNames(docs)
    expect(names.get(docs[1].id)).toBe('AB (2)')
  })
})

describe('buildKit', () => {
  it('exports every style guide file into its own folder', () => {
    const { files } = buildKit(input({ docs: [doc('style-guide', 'Brand', defaultStyleGuide('Acme'))] }))
    for (const f of ['STYLE_GUIDE.md', 'tokens.json', 'theme.css', 'tailwind.css', 'tailwind.config.js']) {
      expect(files[`style-guide/Brand/${f}`], f).toBeTruthy()
    }
    expect(() => JSON.parse(files['style-guide/Brand/tokens.json'])).not.toThrow()
  })

  it('exports a sitemap as a Markdown outline and an SVG diagram', () => {
    const { files } = buildKit(input({ docs: [doc('sitemap', 'Main site', defaultSitemap())] }))
    expect(files['sitemap/Main site.md']).toMatch(/^# Main site/)
    expect(files['sitemap/Main site.svg']).toMatch(/^<svg/)
  })

  it('exports wireframes as JSON without the list preview, plus the thumbnail as a JPEG', () => {
    const wf = defaultWireframe()
    const data = { ...wf, preview: { thumbnail: THUMB, frames: [] } }
    const { files, binary } = buildKit(input({ docs: [doc('wireframe', 'Home', data)] }))
    const json = JSON.parse(files['wireframes/Home.json'])
    expect(json.name).toBe('Home')
    expect(json.frames).toEqual(wf.frames)
    expect(json).not.toHaveProperty('preview')
    expect(binary['wireframes/Home-preview.jpg']).toBe(THUMB)
  })

  it('skips the preview image for wireframes that have none', () => {
    const { binary, files } = buildKit(input({ docs: [doc('wireframe', 'Empty', defaultWireframe())] }))
    expect(binary).toEqual({})
    expect(files['README.md']).not.toContain('-preview.jpg')
  })

  it('keeps documents with the same name apart instead of overwriting', () => {
    const a = defaultStyleGuide('First')
    const b = defaultStyleGuide('Second')
    const { files } = buildKit(input({ docs: [doc('style-guide', 'Untitled style guide', a), doc('style-guide', 'Untitled style guide', b)] }))
    expect(files['style-guide/Untitled style guide/STYLE_GUIDE.md']).toContain('First')
    expect(files['style-guide/Untitled style guide (2)/STYLE_GUIDE.md']).toContain('Second')
    expect(files['README.md']).toContain('`style-guide/Untitled style guide (2)/STYLE_GUIDE.md`')
  })

  it('mirrors the Wireframes tree: folders and parent pages become folders in the ZIP', () => {
    const team = doc('wireframe', 'Team', defaultWireframe())
    const team2 = doc('wireframe', 'Team', defaultWireframe())
    const other = doc('wireframe', 'Team', defaultWireframe())
    const loose = doc('wireframe', 'Loose', defaultWireframe())
    const wireframeFolders = new Map([
      [team.id, ['Main site', 'About']],
      [team2.id, ['Main site', 'About']],
      [other.id, ['Main site', 'Careers: jobs?']],
    ])
    const { files } = buildKit(input({ docs: [team, team2, other, loose], wireframeFolders }))
    expect(Object.keys(files).filter((p) => p.startsWith('wireframes/')).sort()).toEqual([
      'wireframes/Loose.json',
      'wireframes/Main site/About/Team (2).json', // unique within its folder
      'wireframes/Main site/About/Team.json',
      'wireframes/Main site/Careers jobs/Team.json', // same name, different folder: no suffix; unsafe characters removed
    ])
    expect(files['README.md']).toContain('`wireframes/Main site/About/Team.json`')
  })

  it('puts assets under assets/ keeping their folders', () => {
    const assets = [
      { path: 'logo.svg', data: 'PHN2Zy8+' },
      { path: 'fonts/Inter.woff2', data: 'AAAA' },
    ]
    const { binary, files } = buildKit(input({ assets }))
    expect(binary).toEqual({ 'assets/logo.svg': 'PHN2Zy8+', 'assets/fonts/Inter.woff2': 'AAAA' })
    expect(files['README.md']).toContain('2 file(s) in `assets/`')
  })

  it('writes a README index with project, contents and notes', () => {
    const { files } = buildKit(
      input({
        docs: [doc('style-guide', 'Brand', defaultStyleGuide()), doc('sitemap', 'Site', defaultSitemap())],
        notes: '  Hosting: Netlify\nDeadline: Friday  ',
      }),
    )
    const readme = files['README.md']
    expect(readme).toMatch(/^# Acme handoff\n/)
    expect(readme).toContain('Project: Acme')
    expect(readme).toContain(new Date(2026, 11, 7, 9, 30).toLocaleString())
    expect(readme).toContain('- **Style guide: Brand**')
    expect(readme).toContain('- **Sitemap: Site**')
    expect(readme).toContain('## Notes\n\nHosting: Netlify\nDeadline: Friday\n')
    expect(readme).toContain('## For developers and AI agents')
  })

  it('leaves the Notes section out when there are no notes', () => {
    expect(buildKit(input({ notes: '   ' })).files['README.md']).not.toContain('## Notes')
  })

  it('every path is relative and stays inside the kit', () => {
    const docs = [doc('style-guide', '../../etc', defaultStyleGuide()), doc('sitemap', '..', defaultSitemap()), doc('wireframe', 'C:\\x', defaultWireframe())]
    const { files, binary } = buildKit(input({ docs }))
    for (const p of [...Object.keys(files), ...Object.keys(binary)]) {
      expect(p).not.toMatch(/(^|\/)\.\.?(\/|$)|^\/|\\|:/)
    }
  })

  it('handles documents with missing or old data', () => {
    const docs = [doc('style-guide', 'Old', null), doc('sitemap', 'Old', {}), doc('wireframe', 'Old', null)]
    const { files } = buildKit(input({ docs }))
    expect(files['style-guide/Old/STYLE_GUIDE.md']).toBeTruthy()
    expect(files['sitemap/Old.md']).toBeTruthy()
    expect(JSON.parse(files['wireframes/Old.json']).name).toBe('Old')
  })
})
