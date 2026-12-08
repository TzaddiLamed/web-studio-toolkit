import { describe, expect, it } from 'vitest'
import { generateTypeScale } from '../style-guide/model'
import {
  MIN_SECTION_HEIGHT,
  resizedSectionHeight,
  clampElement,
  cloneSection,
  columnsFor,
  defaultWireframe,
  estimateTextHeight,
  frameOffsets,
  insertSection,
  moveSection,
  normalizeWireframe,
  removeSection,
  sectionTops,
  typeScaleFor,
  updateElement,
  type WfElement,
} from './model'
import { snapMove, snapSize } from './snapping'
import { adaptSection, createSection, filterTemplates, TEMPLATE_GROUPS, TEMPLATES } from './templates'

const types = typeScaleFor(generateTypeScale(16, 1.25))

describe('column grid', () => {
  it.each([
    [1440, 12],
    [1024, 12],
    [768, 8],
    [375, 4],
  ])('%ipx has %i columns that fill the content width exactly', (w, cols) => {
    const g = columnsFor(w)
    expect(g.columns).toBe(cols)
    expect(g.x(g.columns - 1) + g.colW).toBeCloseTo(w - g.margin)
    expect(g.span(g.columns)).toBeCloseTo(g.content)
  })
})

describe('section templates', () => {
  it.each(TEMPLATES.map((t) => t.id))('"%s" fits inside every breakpoint and snaps to 8px', (kind) => {
    for (const width of [1440, 768, 375]) {
      const s = createSection(kind, width, types)
      expect(s.height % 8).toBe(0)
      for (const e of s.elements) {
        expect(e.x, `${kind}@${width} x`).toBeGreaterThanOrEqual(0)
        expect(e.x + e.w, `${kind}@${width} right edge`).toBeLessThanOrEqual(width + 0.5)
        expect(e.y + e.h, `${kind}@${width} bottom edge`).toBeLessThanOrEqual(s.height)
        expect(e.x % 8).toBe(0)
        expect(e.y % 8).toBe(0)
      }
    }
  })
  it('hero puts text beside the image on desktop and stacks it on mobile', () => {
    const desk = createSection('hero', 1440, types)
    const mob = createSection('hero', 375, types)
    const img = (els: WfElement[]) => els.find((e) => e.role === 'image')!
    const title = (els: WfElement[]) => els.find((e) => e.role === 'title')!
    expect(img(desk.elements).x).toBeGreaterThan(title(desk.elements).x + title(desk.elements).w - 1)
    expect(img(mob.elements).y).toBeGreaterThan(title(mob.elements).y)
  })
  it('text heights follow the type scale', () => {
    const s = createSection('hero', 1440, types)
    const t = s.elements.find((e) => e.role === 'title')!
    expect(t.textStyle).toBe('display')
    expect(t.h).toBeGreaterThanOrEqual(types.display.size * types.display.lineHeight)
  })
  it('adapting to mobile keeps your edited text', () => {
    const desk = createSection('hero', 1440, types)
    const edited = { ...desk, elements: desk.elements.map((e) => (e.role === 'title' ? { ...e, text: 'Our custom headline' } : e)) }
    const mob = adaptSection(edited, 1440, 375, types)
    expect(mob.elements.find((e) => e.role === 'title')!.text).toBe('Our custom headline')
    expect(mob.elements.every((e) => e.x + e.w <= 375)).toBe(true)
    expect(mob.id).not.toBe(desk.id)
  })
  it('blank sections scale proportionally when adapted', () => {
    const blank = { ...createSection('blank', 1440, types), elements: [{ id: 'a', type: 'box' as const, x: 720, y: 0, w: 720, h: 80 }] }
    const m = adaptSection(blank, 1440, 720, types)
    expect(m.elements[0]).toMatchObject({ x: 360, w: 360 })
  })
})

describe('section templates: layout quality', () => {
  type R = { x: number; y: number; w: number; h: number; role?: string }
  const inside = (a: R, b: R) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
  const overlap = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

  it.each(TEMPLATES.map((t) => t.id))('"%s": elements never partly overlap at any breakpoint', (kind) => {
    for (const width of [1440, 1024, 768, 375]) {
      const els = createSection(kind, width, types).elements
      for (let i = 0; i < els.length; i++)
        for (let j = i + 1; j < els.length; j++) {
          const [a, b] = [els[i], els[j]]
          if (overlap(a, b) && !inside(a, b) && !inside(b, a)) {
            throw new Error(`${kind}@${width}: "${a.role}" and "${b.role}" overlap`)
          }
        }
    }
  })

  it('every template belongs to a library group and has a unique id', () => {
    const groups = new Set(TEMPLATE_GROUPS.map((g) => g.id))
    for (const t of TEMPLATES) expect(groups.has(t.group), t.id).toBe(true)
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
  })

  it('filterTemplates matches names, descriptions and keywords, every word', () => {
    expect(filterTemplates('').length).toBe(TEMPLATES.length)
    expect(filterTemplates('hours of operation').map((t) => t.id)).toEqual(['hours'])
    expect(filterTemplates('ECOMMERCE').map((t) => t.group)).toEqual(['shop', 'shop', 'shop', 'shop'])
    expect(filterTemplates('carousel').map((t) => t.id)).toEqual(['productCarousel'])
    expect(filterTemplates('agenda').map((t) => t.id)).toEqual(['schedule'])
    expect(filterTemplates('zzz')).toEqual([])
  })
})

describe('document operations', () => {
  const base = () => {
    let d = defaultWireframe()
    const f = d.frames[0]
    d = insertSection(d, f.id, { ...createSection('navbar', 1440, types), id: 'nav' }, null)
    d = insertSection(d, f.id, { ...createSection('footer', 1440, types), id: 'foot' }, null)
    d = insertSection(d, f.id, { ...createSection('hero', 1440, types), id: 'hero' }, 'nav')
    return { d, f: d.frames[0] }
  }
  it('sections stack automatically in order', () => {
    const { d } = base()
    const f = d.frames[0]
    expect(f.sections.map((s) => s.id)).toEqual(['nav', 'hero', 'foot'])
    const tops = sectionTops(f)
    expect(tops[1]).toBe(f.sections[0].height)
    expect(tops[2]).toBe(f.sections[0].height + f.sections[1].height)
  })
  it('moves and removes sections', () => {
    const { d, f } = base()
    expect(moveSection(d, f.id, 'foot', -1).frames[0].sections.map((s) => s.id)).toEqual(['nav', 'foot', 'hero'])
    expect(moveSection(d, f.id, 'nav', -1)).toEqual(d)
    expect(removeSection(d, f.id, 'hero').frames[0].sections.map((s) => s.id)).toEqual(['nav', 'foot'])
  })
  it('updates one element without touching others', () => {
    const { d, f } = base()
    const el = d.frames[0].sections[1].elements[0]
    const u = updateElement(d, f.id, 'hero', el.id, (e) => ({ ...e, x: 999 }))
    expect(u.frames[0].sections[1].elements[0].x).toBe(999)
    expect(u.frames[0].sections[0]).toBe(d.frames[0].sections[0])
  })
  it('clones sections with new ids', () => {
    const s = createSection('features', 1440, types)
    const c = cloneSection(s)
    expect(c.id).not.toBe(s.id)
    expect(c.elements.map((e) => e.id)).not.toContain(s.elements[0].id)
    expect(c.elements.length).toBe(s.elements.length)
  })
  it('clamps elements inside their section', () => {
    expect(clampElement({ id: 'a', type: 'box', x: -40, y: 900, w: 200, h: 100 }, 1440, 400)).toMatchObject({ x: 0, y: 300 })
  })
  it('lays frames side by side', () => {
    const xs = frameOffsets([{ id: 'a', name: 'D', width: 1440, sections: [] }, { id: 'b', name: 'M', width: 375, sections: [] }])
    expect(xs[0]).toBe(0)
    expect(xs[1]).toBeGreaterThan(1440)
  })
  it('normalizes old data and estimates text height', () => {
    expect(normalizeWireframe({ grid: { size: 4 } }).grid).toMatchObject({ size: 4, snap: true })
    expect(estimateTextHeight('short', 16, 1.5, 400)).toBe(24)
    expect(estimateTextHeight('word '.repeat(100), 16, 1.5, 200)).toBeGreaterThan(200)
  })
})

describe('snapping', () => {
  const opts = { threshold: 6, grid: 8, snapToGrid: true }
  it('snaps to the grid when nothing is near', () => {
    expect(snapMove({ x: 13, y: 21, w: 50, h: 50 }, [], opts)).toMatchObject({ x: 16, y: 24, guides: [] })
  })
  it('aligns left edges with a nearby element and shows a guide', () => {
    const r = snapMove({ x: 103, y: 300, w: 80, h: 40 }, [{ x: 100, y: 100, w: 200, h: 40 }], opts)
    expect(r.x).toBe(100)
    expect(r.guides[0]).toMatchObject({ orientation: 'v', pos: 100 })
    expect(r.guides[0].from).toBe(100)
    expect(r.guides[0].to).toBe(344) // y also snapped to the grid: 300 -> 304, +40 tall
  })
  it('aligns centers', () => {
    const r = snapMove({ x: 158, y: 0, w: 80, h: 40 }, [{ x: 100, y: 200, w: 200, h: 40 }], opts) // center 198 vs 200
    expect(r.x + 40).toBe(200)
  })
  it('uses extra targets like the section center', () => {
    const r = snapMove({ x: 678, y: 50, w: 80, h: 40 }, [], { ...opts, extraX: [720] })
    expect(r.x + 40).toBe(720)
  })
  it('ignores targets beyond the threshold', () => {
    expect(snapMove({ x: 120, y: 0, w: 10, h: 10 }, [{ x: 100, y: 0, w: 10, h: 10 }], opts).x).toBe(120)
  })
  it('grid snapping can be turned off', () => {
    expect(snapMove({ x: 13, y: 21, w: 5, h: 5 }, [], { ...opts, snapToGrid: false })).toMatchObject({ x: 13, y: 21 })
  })
  it('snaps sizes', () => {
    expect(snapSize(101, 3, 8, true)).toEqual({ w: 104, h: 8 })
    expect(snapSize(101, 3, 8, false)).toEqual({ w: 101, h: 8 })
  })
})

describe('section resize', () => {
  const el = (y: number, h: number) => ({ y, h })
  it('snaps the dragged bottom edge to the grid', () => {
    expect(resizedSectionHeight({ elements: [] }, 203, 8)).toBe(200)
    expect(resizedSectionHeight({ elements: [] }, 205, 8)).toBe(208)
  })
  it('never goes below the minimum height', () => {
    expect(resizedSectionHeight({ elements: [] }, 10, 8)).toBe(MIN_SECTION_HEIGHT)
    expect(resizedSectionHeight({ elements: [] }, -50, 8)).toBe(MIN_SECTION_HEIGHT)
  })
  it('never cuts off an element', () => {
    const section = { elements: [el(40, 100), el(120, 60)] } as unknown as Parameters<typeof resizedSectionHeight>[0]
    expect(resizedSectionHeight(section, 96, 8)).toBe(180)
    expect(resizedSectionHeight(section, 400, 8)).toBe(400)
  })
})
