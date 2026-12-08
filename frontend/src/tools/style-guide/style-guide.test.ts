import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../../lib/color'
import { allExports, toMarkdown, toTailwindV4, toThemeCss, toTokensJson } from './exporters'
import {
  contrastAudit,
  defaultStyleGuide,
  fontStack,
  generateTypeScale,
  googleFontsUrl,
  normalizeStyleGuide,
  palette,
  previewOf,
  resolveColor,
  resolvedSemantic,
  socialColors,
  spacingTokens,
  typeStyles,
} from './model'

const d = defaultStyleGuide('Acme')

describe('type scale', () => {
  it('follows base × ratio^n and is ordered largest → smallest', () => {
    const s = generateTypeScale(16, 1.25)
    const byId = Object.fromEntries(s.map((t) => [t.id, t.size]))
    expect(byId.body).toBe(16)
    expect(byId.h4).toBe(20)
    expect(byId.h3).toBe(25)
    expect(byId.h1).toBe(39)
    expect(byId.small).toBe(13)
    for (let i = 1; i < s.length; i++) expect(s[i].size).toBeLessThanOrEqual(s[i - 1].size)
  })
  it('never goes below 10px', () => {
    expect(Math.min(...generateTypeScale(10, 1.5).map((t) => t.size))).toBe(10)
  })
  it('auto scale follows base/ratio; manual uses edited styles', () => {
    const auto = typeStyles({ ...d, typography: { ...d.typography, baseSize: 18, ratio: 1.2 } })
    expect(auto.find((t) => t.id === 'body')!.size).toBe(18)
    const edited = d.typography.styles.map((t) => (t.id === 'h1' ? { ...t, size: 99 } : t))
    expect(typeStyles({ ...d, typography: { ...d.typography, autoScale: false, styles: edited } }).find((t) => t.id === 'h1')!.size).toBe(99)
  })
})

describe('colors', () => {
  it('builds 11-step scales, or a single swatch when scale is off', () => {
    const p = palette(d)
    expect(p.find((x) => x.key === 'primary')!.shades).toHaveLength(11)
    const flat = palette({ ...d, colors: [{ ...d.colors[0], scale: false }] })
    expect(flat[0].shades).toHaveLength(1)
  })
  it('resolves refs like "primary.600" and raw hex', () => {
    expect(resolveColor(d, '#FFF')).toBe('#ffffff')
    expect(resolveColor(d, 'primary.600')).toMatch(/^#[0-9a-f]{6}$/)
    expect(resolveColor(d, 'primary')).toBe('#2563eb') // base
    expect(resolveColor(d, 'missing.500')).toBeNull()
  })
  it('defaults pass the important contrast checks', () => {
    const failing = contrastAudit(d).filter((c) => !c.pass)
    expect(failing).toEqual([])
  })
  it('audit catches a bad pairing', () => {
    const bad = { ...d, semantic: { ...d.semantic, textMuted: 'neutral.300' } }
    expect(contrastAudit(bad).find((c) => c.label.startsWith('Muted'))!.pass).toBe(false)
  })
})

describe('helpers', () => {
  it('font stacks and Google Fonts URL', () => {
    expect(fontStack('Inter')).toMatch(/^"Inter", ui-sans-serif/)
    expect(fontStack('', 'mono')).toMatch(/^ui-monospace/)
    const url = googleFontsUrl(d)!
    expect(url).toContain('family=Inter:wght@')
    expect(url).toContain('family=JetBrains+Mono')
    expect(url.match(/family=Inter/g)).toHaveLength(1) // deduplicated
  })
  it('spacing tokens = base × step', () => {
    expect(spacingTokens(d).find((s) => s.step === 4)!.px).toBe(16)
  })
  it('normalize fills missing fields from defaults', () => {
    const n = normalizeStyleGuide({ brand: { name: 'Old' }, colors: [] })
    expect(n.brand.name).toBe('Old')
    expect(n.colors.length).toBeGreaterThan(0)
    expect(n.components.button.radius).toBe('md')
  })
  it('preview and social colors', () => {
    expect(previewOf(d).swatches[0]).toBe('#2563eb')
    const s = socialColors(d)
    expect(contrastRatio(s.text_color, s.color1)).toBeGreaterThan(4.5)
  })
})

describe('exports', () => {
  it('tokens.json is valid DTCG-style JSON', () => {
    const t = JSON.parse(toTokensJson(d))
    expect(t.color.primary['500']).toEqual({ $type: 'color', $value: expect.stringMatching(/^#/) })
    expect(t.color.semantic['text-muted'].$type).toBe('color')
    expect(t.typography.h1.$value.fontSize).toBe('39px')
    expect(t.spacing['4'].$value).toBe('16px')
    expect(t.radius.md.$value).toBe('8px')
  })
  it('theme.css defines every token it uses', () => {
    const css = toThemeCss(d)
    const defined = new Set([...css.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]))
    const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]))
    for (const u of used) expect(defined, `${u} is used but not defined`).toContain(u)
    expect(css).toContain('--color-text-muted:')
    expect(css).toContain('h1, .text-h1 {')
    expect(css).toMatch(/@import url\("https:\/\/fonts.googleapis.com/)
    expect((css.match(/{/g) ?? []).length).toBe((css.match(/}/g) ?? []).length)
  })
  it('tailwind v4 @theme uses Tailwind naming', () => {
    const tw = toTailwindV4(d)
    expect(tw).toContain('@theme {')
    expect(tw).toContain('--color-primary-500:')
    expect(tw).toContain('--text-h1--line-height:')
    expect(tw).toContain('--spacing: 0.25rem;')
    expect(tw).toContain('--breakpoint-md: 48rem;')
  })
  it('markdown has the sections agents need', () => {
    const md = toMarkdown({ ...d, brand: { ...d.brand, tagline: 'We ship', voiceNotes: 'Short sentences.' } })
    for (const h of ['# Acme: Style Guide', '## How to use this guide', '## Colors', '## Typography', '## Spacing', '## Components', '## Accessibility', '## Voice & tone', "## Do / Don't"]) {
      expect(md).toContain(h)
    }
    expect(md).toContain('Always use tokens, never raw values')
    expect(md).toContain('`--color-primary-500`')
    expect(md).toContain('✅ Pass')
  })
  it('exports every file', () => {
    expect(Object.keys(allExports(d)).sort()).toEqual(['STYLE_GUIDE.md', 'tailwind.config.js', 'tailwind.css', 'theme.css', 'tokens.json'])
  })
  it('semantic colors resolve to hex', () => {
    for (const v of Object.values(resolvedSemantic(d))) expect(v).toMatch(/^#[0-9a-f]{6}$/)
  })
})
