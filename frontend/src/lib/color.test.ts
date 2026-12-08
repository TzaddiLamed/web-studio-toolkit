import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  exportCssVars,
  exportTailwind,
  exportTokens,
  fixContrast,
  formatRatio,
  hexToRgb,
  luminance,
  oklchToHex,
  onColor,
  rgbToHex,
  rgbToOklch,
  shadeScale,
  SHADE_STEPS,
  wcag,
} from './color'

describe('hex / rgb', () => {
  it('parses and formats', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255])
    expect(hexToRgb('1E40AF')).toEqual([30, 64, 175])
    expect(hexToRgb('#12')).toBeNull()
    expect(rgbToHex([30, 64, 175])).toBe('#1e40af')
    expect(rgbToHex([300, -5, 127.6])).toBe('#ff0080')
  })
})

describe('WCAG contrast (reference values)', () => {
  it.each([
    ['#000000', '#ffffff', 21],
    ['#ffffff', '#ffffff', 1],
    ['#777777', '#ffffff', 4.48],
    ['#767676', '#ffffff', 4.54],
    ['#0000ff', '#ffffff', 8.59],
    ['#ff0000', '#ffffff', 4.0],
  ])('%s on %s ≈ %s', (fg, bg, expected) => {
    expect(contrastRatio(fg, bg)).toBeCloseTo(expected, 1)
  })

  it('is symmetric and luminance is 0..1', () => {
    expect(contrastRatio('#123456', '#abcdef')).toBeCloseTo(contrastRatio('#abcdef', '#123456'))
    expect(luminance([0, 0, 0])).toBe(0)
    expect(luminance([255, 255, 255])).toBeCloseTo(1)
  })

  it('classifies levels', () => {
    const r = wcag('#767676', '#ffffff')
    expect(r).toMatchObject({ aaNormal: true, aaLarge: true, aaaNormal: false, uiComponents: true })
    expect(wcag('#777777', '#ffffff').aaNormal).toBe(false) // 4.48 fails AA
    expect(formatRatio(4.4799)).toBe('4.47:1') // truncated, never rounded up into a pass
  })

  it('picks readable text color', () => {
    expect(onColor('#ffffff')).toBe('#000000')
    expect(onColor('#1e40af')).toBe('#ffffff')
  })
})

describe('OKLCH', () => {
  it('round-trips sRGB colors', () => {
    for (const hex of ['#1e40af', '#dc2626', '#22c55e', '#000000', '#ffffff', '#808080']) {
      expect(oklchToHex(rgbToOklch(hexToRgb(hex)!))).toBe(hex)
    }
  })
  it('white has L≈1, black L≈0, grays have no chroma', () => {
    expect(rgbToOklch([255, 255, 255])[0]).toBeCloseTo(1, 3)
    expect(rgbToOklch([0, 0, 0])[0]).toBeCloseTo(0, 3)
    expect(rgbToOklch([128, 128, 128])[1]).toBeLessThan(0.001)
  })
  it('maps out-of-gamut colors into sRGB instead of clipping wildly', () => {
    expect(oklchToHex([0.7, 0.5, 145])).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('shade scale', () => {
  it.each(['#1e40af', '#f59e0b', '#10b981', '#6b7280', '#ec4899', '#111111', '#fafafa'])('is a monotonic 50–950 scale for %s', (base) => {
    const shades = shadeScale(base)
    expect(shades.map((s) => s.step)).toEqual([...SHADE_STEPS])
    const lum = shades.map((s) => luminance(hexToRgb(s.hex)!))
    for (let i = 1; i < lum.length; i++) expect(lum[i]).toBeLessThan(lum[i - 1])
  })
  it('keeps the base color exactly, at the closest step', () => {
    const shades = shadeScale('#3B82F6')
    const base = shades.filter((s) => s.isBase)
    expect(base).toHaveLength(1)
    expect(base[0].hex).toBe('#3b82f6')
    expect([400, 500, 600]).toContain(base[0].step)
  })
  it('respects a forced anchor step', () => {
    expect(shadeScale('#3b82f6', 700).find((s) => s.isBase)?.step).toBe(700)
  })
  it('returns [] for invalid input', () => expect(shadeScale('nope')).toEqual([]))
})

describe('fixContrast', () => {
  it('returns the color unchanged when it already passes', () => {
    expect(fixContrast('#000000', '#ffffff')).toBe('#000000')
  })
  it.each([
    ['#ff6666', '#ffffff', 4.5],
    ['#3b82f6', '#ffffff', 7],
    ['#555555', '#000000', 4.5],
    ['#1e40af', '#1e3a8a', 3],
  ])('makes %s pass on %s at %s:1', (fg, bg, target) => {
    const fixed = fixContrast(fg, bg, target)!
    expect(fixed).not.toBeNull()
    expect(contrastRatio(fixed, bg)).toBeGreaterThanOrEqual(target)
  })
  it('returns null when impossible', () => {
    expect(fixContrast('#777777', '#777777', 22)).toBeNull()
  })
})

describe('exports', () => {
  const shades = shadeScale('#1e40af')
  it('css vars / tailwind / tokens', () => {
    expect(exportCssVars('Brand Blue', shades)).toContain('--color-brand-blue-50:')
    expect(exportTailwind('brand', shades)).toMatch(/^@theme \{[\s\S]*--color-brand-950: #[0-9a-f]{6};\n\}$/)
    const tokens = JSON.parse(exportTokens('brand', shades))
    expect(tokens.color.brand['500']).toEqual({ $type: 'color', $value: expect.stringMatching(/^#/) })
    expect(Object.keys(tokens.color.brand)).toHaveLength(11)
  })
})
