import { describe, expect, it } from 'vitest'
import { userGuide } from '../app/docs'
import { DEFAULT_SETTINGS, validate } from './batch-optimizer/settings'
import { CATEGORIES, components, suggestTools, TOOLS } from './registry'
import { addWidth, toggleFormat } from './responsive-set/settings'
import { SIZE_PRESETS, TEMPLATE_DEFAULTS } from './social-image/settings'
import { changedColors, mergeColors, toggleOutput } from './svg-tools/settings'

describe('tool registry integrity', () => {
  it('has unique ids and valid categories', () => {
    const ids = TOOLS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    const cats = new Set(CATEGORIES.map((c) => c.id))
    for (const t of TOOLS) expect(cats.has(t.category)).toBe(true)
  })

  it('every ready tool has a page component', () => {
    for (const t of TOOLS.filter((x) => x.status === 'ready')) {
      expect(components[t.id], `missing component for ${t.id}`).toBeDefined()
    }
  })

  it('every ready tool has a user-guide page (docs/user-guide/<id>.md)', () => {
    for (const t of TOOLS.filter((x) => x.status === 'ready')) {
      expect(userGuide[t.id], `missing docs/user-guide/${t.id}.md`).toBeTruthy()
    }
    expect(userGuide['README']).toBeTruthy()
  })

  it('has a description, accent color and keywords for every tool', () => {
    for (const t of TOOLS) {
      expect(t.description.length).toBeGreaterThan(10)
      expect(t.accent).toMatch(/^#[0-9a-f]{6}$/i)
      expect(t.keywords.length).toBeGreaterThan(0)
    }
  })

  it('accent colors are distinct so tools are easy to tell apart', () => {
    const accents = TOOLS.map((t) => t.accent.toLowerCase())
    expect(new Set(accents).size).toBe(accents.length)
  })

  it('suggests tools for dropped files', () => {
    const forImages = suggestTools(['image']).map((t) => t.id)
    expect(forImages).toEqual(expect.arrayContaining(['batch-optimizer', 'responsive-set', 'social-image', 'watermark']))
    expect(suggestTools(['other'])).toEqual([])
    expect(suggestTools(['image', 'font'])).toEqual([])
  })

  it('suggests brand tools for SVGs and fonts', () => {
    expect(suggestTools(['svg']).map((t) => t.id)).toEqual(expect.arrayContaining(['logo-prep', 'logo-cloud', 'favicons', 'svg-tools']))
    expect(suggestTools(['font']).map((t) => t.id)).toEqual(['fonts'])
    // a mix of PNG + SVG logos still gets the logo tools
    expect(suggestTools(['image', 'svg']).map((t) => t.id)).toEqual(expect.arrayContaining(['logo-prep', 'logo-cloud']))
  })
})

describe('batch optimizer settings', () => {
  it('defaults are valid', () => expect(validate(DEFAULT_SETTINGS)).toBeNull())
  it('requires dimensions for sized modes', () => {
    const r = (resize: Partial<typeof DEFAULT_SETTINGS.resize>) => validate({ ...DEFAULT_SETTINGS, resize: { ...DEFAULT_SETTINGS.resize, ...resize } })
    expect(r({ mode: 'fit' })).toMatch(/width/)
    expect(r({ mode: 'fit', height: 300 })).toBeNull()
    expect(r({ mode: 'cover', width: 300 })).toMatch(/both/)
    expect(r({ mode: 'contain', width: 300, height: 300 })).toBeNull()
  })
})

describe('responsive set settings', () => {
  it('keeps formats in modern → fallback order', () => {
    expect(toggleFormat(['jpeg'], 'avif')).toEqual(['avif', 'jpeg'])
    expect(toggleFormat(['avif', 'webp', 'jpeg'], 'webp')).toEqual(['avif', 'jpeg'])
    expect(toggleFormat(['png'], 'webp')).toEqual(['webp', 'png'])
  })
  it('adds widths sorted and unique, ignoring bad values', () => {
    expect(addWidth([400, 1200], 800)).toEqual([400, 800, 1200])
    expect(addWidth([400], 400)).toEqual([400])
    expect(addWidth([400], 5)).toEqual([400])
    expect(addWidth([400], null)).toEqual([400])
  })
})

describe('social image settings', () => {
  it('includes the standard 1200×630 Open Graph size first', () => {
    expect(SIZE_PRESETS[0]).toMatchObject({ width: 1200, height: 630 })
    expect(TEMPLATE_DEFAULTS).toMatchObject({ width: 1200, height: 630 })
  })
})

describe('svg tools settings', () => {
  it('merges colors across files by frequency', () => {
    expect(mergeColors([['#000000', '#ff0000'], ['#ff0000'], ['#ff0000', '#00ff00']])[0]).toBe('#ff0000')
    expect(new Set(mergeColors([['#a'], ['#a', '#b']]))).toEqual(new Set(['#a', '#b']))
  })
  it('only sends real color changes', () => {
    expect(changedColors({ '#ff0000': '#FF0000', '#000000': '#111111' })).toEqual({ '#000000': '#111111' })
  })
  it('always keeps at least one output', () => {
    expect(toggleOutput(['svg'], 'svg')).toEqual(['svg'])
    expect(toggleOutput(['svg'], 'tsx')).toEqual(['svg', 'tsx'])
    expect(toggleOutput(['svg', 'tsx'], 'svg')).toEqual(['tsx'])
  })
})
