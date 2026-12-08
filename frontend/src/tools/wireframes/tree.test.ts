import { describe, expect, it } from 'vitest'
import { flatten, newPage, type SitemapData } from '../sitemap/model'
import {
  ancestors,
  applyImportLinks,
  buildTree,
  canContain,
  endOrder,
  isInside,
  moveTargets,
  planDrop,
  planImport,
  setPageLink,
  sitemapLinks,
  visibleRows,
  type TreeItem,
} from './tree'

const F = (id: number, name: string, parent: number | null, order: number): TreeItem => ({ id, kind: 'wireframe-folder', name, parent_id: parent, sort_order: order })
const W = (id: number, name: string, parent: number | null, order: number): TreeItem => ({ id, kind: 'wireframe', name, parent_id: parent, sort_order: order })

/*  Site (1)            folder
 *    Home (2)
 *    About (3)
 *      Team (4)        subpage
 *    Legal (5)         folder
 *      Privacy (6)
 *  Loose (7)                                                      */
const items = (): TreeItem[] => [
  W(7, 'Loose', null, 2),
  F(1, 'Site', null, 1),
  W(3, 'About', 1, 2),
  W(2, 'Home', 1, 1),
  W(4, 'Team', 3, 1),
  F(5, 'Legal', 1, 3),
  W(6, 'Privacy', 5, 1),
]
const names = (rows: { item: TreeItem; depth: number }[]) => rows.map((r) => `${'-'.repeat(r.depth)}${r.item.name}`)

describe('tree structure', () => {
  it('builds the nested tree in sort order', () => {
    expect(names(visibleRows(buildTree(items()), new Set()))).toEqual(['Site', '-Home', '-About', '--Team', '-Legal', '--Privacy', 'Loose'])
  })
  it('hides children of collapsed items', () => {
    expect(names(visibleRows(buildTree(items()), new Set([3, 5])))).toEqual(['Site', '-Home', '-About', '-Legal', 'Loose'])
  })
  it('puts items whose parent is missing (or itself) at the top level, never loses or repeats any', () => {
    const odd = [W(1, 'Orphan', 99, 1), W(2, 'Self', 2, 2)]
    expect(names(visibleRows(buildTree(odd), new Set()))).toEqual(['Orphan', 'Self'])
  })
  it('breaks sort_order ties by id', () => {
    expect(names(visibleRows(buildTree([W(9, 'B', null, 1), W(3, 'A', null, 1)]), new Set()))).toEqual(['A', 'B'])
  })
  it('ancestors / isInside', () => {
    expect(ancestors(items(), 4).map((a) => a.name)).toEqual(['Site', 'About'])
    expect(ancestors(items(), 1)).toEqual([])
    expect(isInside(items(), 4, 1)).toBe(true)
    expect(isInside(items(), 4, 5)).toBe(false)
    expect(isInside(items(), 3, 3)).toBe(true)
  })
  it('ancestors stops on a cycle instead of looping forever', () => {
    expect(ancestors([W(1, 'A', 2, 1), W(2, 'B', 1, 1)], 1).length).toBeLessThanOrEqual(2)
  })
  it('folders hold anything; wireframes hold only wireframes', () => {
    expect(canContain(null, F(0, '', null, 0))).toBe(true)
    expect(canContain(F(0, '', null, 0), F(0, '', null, 0))).toBe(true)
    expect(canContain(W(0, '', null, 0), W(0, '', null, 0))).toBe(true)
    expect(canContain(W(0, '', null, 0), F(0, '', null, 0))).toBe(false)
  })
  it('endOrder appends after the last child', () => {
    expect(endOrder(items(), 1)).toBe(4)
    expect(endOrder(items(), 4)).toBe(1)
  })
})

describe('planDrop', () => {
  it('drops inside a container at the end', () => {
    expect(planDrop(items(), 7, 5, 'inside')).toEqual({ parent_id: 5, sort_order: 2 })
    expect(planDrop(items(), 7, 2, 'inside')).toEqual({ parent_id: 2, sort_order: 1 }) // becomes a subpage
  })
  it('drops before/after between siblings', () => {
    expect(planDrop(items(), 7, 3, 'before')).toEqual({ parent_id: 1, sort_order: 1.5 })
    expect(planDrop(items(), 7, 3, 'after')).toEqual({ parent_id: 1, sort_order: 2.5 })
    expect(planDrop(items(), 7, 2, 'before')).toEqual({ parent_id: 1, sort_order: 0 })
    expect(planDrop(items(), 2, 1, 'after')).toEqual({ parent_id: null, sort_order: 1.5 }) // between Site and Loose
  })
  it('reordering ignores the dragged item itself as a neighbour', () => {
    // Home (1) dropped after About (2): About's next sibling is Legal (3)
    expect(planDrop(items(), 2, 3, 'after')).toEqual({ parent_id: 1, sort_order: 2.5 })
  })
  it('refuses dropping into itself or its own subpages', () => {
    expect(planDrop(items(), 1, 4, 'inside')).toBeNull()
    expect(planDrop(items(), 3, 4, 'before')).toBeNull()
    expect(planDrop(items(), 3, 3, 'inside')).toBeNull()
  })
  it('refuses putting a folder inside or next to a page under a wireframe', () => {
    expect(planDrop(items(), 5, 2, 'inside')).toBeNull()
    expect(planDrop(items(), 5, 4, 'before')).toBeNull() // Team's parent is a wireframe
    expect(planDrop(items(), 5, 7, 'after')).toEqual({ parent_id: null, sort_order: 3 })
  })
  it('unknown ids are refused', () => {
    expect(planDrop(items(), 99, 1, 'inside')).toBeNull()
    expect(planDrop(items(), 1, 99, 'inside')).toBeNull()
  })
})

describe('moveTargets', () => {
  it('lists top level + valid containers, never the item or its insides', () => {
    expect(moveTargets(items(), 3).map((t) => t.label)).toEqual(['Top level', 'Site', 'Home', 'Legal', 'Privacy', 'Loose'])
  })
  it('folders can only move into folders', () => {
    expect(moveTargets(items(), 5).map((t) => t.label)).toEqual(['Top level', 'Site'])
  })
  it('indents by depth', () => {
    expect(moveTargets(items(), 7).find((t) => t.label === 'Team')?.depth).toBe(3)
  })
})

/* -------------------------------------------------------------- sitemaps */

const sitemap = (): SitemapData => ({
  version: 1,
  root: newPage('Home', {
    id: 'home',
    wireframeId: 2,
    children: [
      newPage('About', { id: 'about', wireframeId: 3, status: 'designed', children: [newPage('Team', { id: 'team' })] }),
      newPage('Contact', { id: 'contact' }),
    ],
  }),
})

describe('sitemap links', () => {
  it('maps wireframes to the pages that link to them, with URL paths', () => {
    const links = sitemapLinks([{ id: 10, name: 'Main site', data: sitemap() }])
    expect(links.get(2)).toEqual([{ sitemapId: 10, sitemapName: 'Main site', pageId: 'home', title: 'Home', path: '/' }])
    expect(links.get(3)?.[0].path).toBe('/about')
    expect(links.has(4)).toBe(false)
  })

  it('setPageLink links one page, moves an existing link, and marks Planned pages Wireframed', () => {
    const linked = setPageLink(sitemap(), 'team', 3)
    const rows = Object.fromEntries(flatten(linked.root, true).map((r) => [r.node.id, r.node]))
    expect(rows.team.wireframeId).toBe(3)
    expect(rows.team.status).toBe('wireframed')
    expect(rows.about.wireframeId).toBeNull() // one page per wireframe in a sitemap
    expect(rows.home.wireframeId).toBe(2) // others untouched
  })
  it('setPageLink keeps a later status and can unlink', () => {
    const relinked = setPageLink(sitemap(), 'about', 9)
    expect(flatten(relinked.root, true).find((r) => r.node.id === 'about')!.node.status).toBe('designed')
    const unlinked = setPageLink(sitemap(), null, 3)
    expect(flatten(unlinked.root, true).some((r) => r.node.wireframeId === 3)).toBe(false)
  })
  it('keeps other stored fields (like the list preview) when writing back', () => {
    const out = setPageLink({ ...sitemap(), preview: { pages: 4 } }, 'team', 3) as SitemapData & { preview?: unknown }
    expect(out.preview).toEqual({ pages: 4 })
  })
})

describe('build from sitemap', () => {
  it('plans one wireframe per page: home + top pages side by side, deeper pages as subpages', () => {
    const steps = planImport(sitemap(), new Set([2, 3]))
    expect(steps.map((s) => [s.title, s.parentPageId, s.wireframeId])).toEqual([
      ['Home', null, 2],
      ['About', null, 3],
      ['Team', 'about', null],
      ['Contact', null, null],
    ])
    expect(steps[2].path).toBe('/about/team')
  })
  it("doesn't reuse a wireframe that no longer exists", () => {
    expect(planImport(sitemap(), new Set([3]))[0].wireframeId).toBeNull()
  })
  it('reuses a wireframe linked from two pages only once', () => {
    const data = sitemap()
    data.root.children[1].wireframeId = 3 // Contact also points at About's wireframe
    expect(planImport(data, new Set([2, 3])).map((s) => s.wireframeId)).toEqual([2, 3, null, null])
  })
  it('writes every new link back into the sitemap', () => {
    const out = applyImportLinks(sitemap(), new Map([['team', 40], ['contact', 41]]))
    const rows = Object.fromEntries(flatten(out.root, true).map((r) => [r.node.id, r.node]))
    expect([rows.team.wireframeId, rows.contact.wireframeId, rows.about.wireframeId]).toEqual([40, 41, 3])
    expect(rows.team.status).toBe('wireframed')
    expect(rows.about.status).toBe('designed')
  })
})
