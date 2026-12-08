import { describe, expect, it } from 'vitest'
import { createHistory, pushState, redoState, undoState } from '../../lib/history'
import {
  addAfter,
  addChild,
  countPages,
  defaultSitemap,
  find,
  flatten,
  indent,
  layoutTree,
  move,
  newPage,
  NODE_W,
  normalizeSitemap,
  outdent,
  removeNode,
  slugify,
  statusCounts,
  STATUSES,
  toMarkdown,
  toSvg,
  updateNode,
  type PageNode,
} from './model'

const tree = (): PageNode =>
  newPage('Home', {
    id: 'home',
    children: [newPage('About', { id: 'about', children: [newPage('Team', { id: 'team' })] }), newPage('Blog', { id: 'blog' }), newPage('Contact', { id: 'contact' })],
  })
const titles = (root: PageNode) => flatten(root, true).map((r) => `${'-'.repeat(r.depth)}${r.node.title}`)

describe('sitemap tree', () => {
  it('flattens with depth and URL paths', () => {
    const rows = flatten(tree())
    expect(rows.map((r) => r.path)).toEqual(['/', '/about', '/about/team', '/blog', '/contact'])
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 1, 1])
  })
  it('custom slugs override the title', () => {
    const t = updateNode(tree(), 'about', (n) => ({ ...n, slug: 'who-we-are' }))
    expect(flatten(t).map((r) => r.path)).toContain('/who-we-are/team')
  })
  it('slugify handles accents and symbols', () => {
    expect(slugify('Café & Bar — Menü!')).toBe('cafe-bar-menu')
  })
  it('collapsed pages hide children (but not in "all" mode)', () => {
    const t = updateNode(tree(), 'about', (n) => ({ ...n, collapsed: true }))
    expect(flatten(t).map((r) => r.node.id)).not.toContain('team')
    expect(flatten(t, true).map((r) => r.node.id)).toContain('team')
  })
  it('adds siblings after a page and children at the end', () => {
    const a = addAfter(tree(), 'about', newPage('Services', { id: 'services' }))
    expect(titles(a.root)).toEqual(['Home', '-About', '--Team', '-Services', '-Blog', '-Contact'])
    expect(a.id).toBe('services')
    const c = addChild(tree(), 'blog', newPage('Post'))
    expect(titles(c.root)).toContain('--Post')
  })
  it('Enter on Home adds the first top-level page', () => {
    const r = addAfter(tree(), 'home', newPage('First'))
    expect(r.root.children[0].title).toBe('First')
  })
  it('indents under the previous sibling and outdents back', () => {
    const i = indent(tree(), 'blog')
    expect(titles(i)).toEqual(['Home', '-About', '--Team', '--Blog', '-Contact'])
    const o = outdent(i, 'blog')
    expect(titles(o)).toEqual(['Home', '-About', '--Team', '-Blog', '-Contact'])
    expect(indent(tree(), 'about')).toEqual(tree()) // first child can't indent
    expect(outdent(tree(), 'about')).toEqual(tree()) // top level can't outdent
  })
  it('moves among siblings and stops at the ends', () => {
    expect(titles(move(tree(), 'blog', -1))).toEqual(['Home', '-Blog', '-About', '--Team', '-Contact'])
    expect(move(tree(), 'about', -1)).toEqual(tree())
    expect(move(tree(), 'contact', 1)).toEqual(tree())
  })
  it('removes pages (with children) but never Home', () => {
    const r = removeNode(tree(), 'about')
    expect(find(r, 'team')).toBeNull()
    expect(removeNode(tree(), 'home')).toEqual(tree())
  })
  it('updates keep untouched branches identical (cheap re-renders)', () => {
    const t = tree()
    const u = updateNode(t, 'team', (n) => ({ ...n, title: 'People' }))
    expect(u.children[1]).toBe(t.children[1])
    expect(u.children[0]).not.toBe(t.children[0])
  })
  it('counts pages and statuses', () => {
    expect(countPages(tree())).toBe(5)
    const t = updateNode(tree(), 'blog', (n) => ({ ...n, status: 'built' }))
    expect(statusCounts(t)).toEqual({ planned: 4, wireframed: 0, designed: 0, built: 1 })
  })
  it('works with undo/redo history', () => {
    let h = createHistory(tree())
    h = pushState(h, indent(h.present, 'blog'))
    h = pushState(h, removeNode(h.present, 'contact'))
    expect(countPages(h.present)).toBe(4)
    h = undoState(undoState(h))
    expect(titles(h.present)).toEqual(titles(tree()))
    h = redoState(h)
    expect(titles(h.present)).toContain('--Blog')
  })
  it('normalizes old/partial data', () => {
    const n = normalizeSitemap({ root: { title: 'Root', children: [{ title: 'A' }] } })
    expect(n.root.children[0].id).toBeTruthy()
    expect(n.root.children[0].status).toBe('planned')
    expect(normalizeSitemap(null).root.title).toBe('Home')
  })
})

describe('diagram & exports', () => {
  it('layout: parents are centered over children; nodes never overlap', () => {
    const { nodes } = layoutTree(tree())
    const pos = Object.fromEntries(nodes.map((n) => [n.row.node.id, n]))
    const kids = ['about', 'blog', 'contact'].map((id) => pos[id].x)
    expect(pos.home.x).toBeCloseTo((kids[0] + kids[2]) / 2)
    const sameRow = nodes.filter((n) => n.y === pos.about.y).sort((a, b) => a.x - b.x)
    for (let i = 1; i < sameRow.length; i++) expect(sameRow[i].x - sameRow[i - 1].x).toBeGreaterThanOrEqual(NODE_W)
    expect(pos.team.y).toBeGreaterThan(pos.about.y)
  })
  it('SVG export is well-formed and labelled', () => {
    const svg = toSvg(defaultSitemap(), 'Acme <site>')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('Acme &lt;site&gt;')
    expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length) // every group is closed
    expect(svg.trim().endsWith('</svg>')).toBe(true)
    expect(svg).toContain('/services/service-detail')
  })
  it('SVG export has a status legend and is wide enough to show it for tiny sitemaps', () => {
    const svg = toSvg({ version: 1, root: newPage('Home') }, 'One page')
    for (const s of STATUSES) {
      expect(svg).toContain(`>${s.label}</text>`)
      expect(svg).toContain(`fill="${s.color}"`)
    }
    const width = Number(svg.match(/<svg[^>]* width="(\d+(?:\.\d+)?)"/)![1])
    expect(width).toBeGreaterThanOrEqual(STATUSES.length * 112) // every legend item fits
  })
  it('markdown outline', () => {
    const md = toMarkdown({ version: 1, root: tree() }, 'Acme')
    expect(md).toContain('# Acme')
    expect(md).toContain('    - **Team** `/about/team` · Planned')
  })
})
