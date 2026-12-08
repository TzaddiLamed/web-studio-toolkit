/**
 * Wireframe organisation: folders, pages and subpages, plus links to sitemap
 * pages. Pure functions (tested in tree.test.ts); the UI is WireframeTree.tsx.
 *
 * Storage: every wireframe and folder ("wireframe-folder" document) has a
 * `parent_id` and a `sort_order` (backend/app/routes/documents.py). Folders
 * hold folders and wireframes; a wireframe holds wireframes (its subpages).
 * Sitemap links live in the SITEMAP's data (`page.wireframeId`), so the
 * sitemap and the wireframe tree always agree.
 */
import type { DocSummary } from '../../lib/documents'
import { flatten, normalizeSitemap, type PageNode, type SitemapData } from '../sitemap/model'

export type TreeKind = 'wireframe' | 'wireframe-folder'

export interface TreeItem {
  id: number
  kind: TreeKind
  name: string
  parent_id: number | null
  sort_order: number
  preview?: DocSummary['preview']
  data?: Record<string, unknown>
}

export interface TreeNode {
  item: TreeItem
  depth: number
  children: TreeNode[]
}

export const isFolder = (i: Pick<TreeItem, 'kind'>) => i.kind === 'wireframe-folder'

/** Folders hold anything; wireframes hold only wireframes (subpages). */
export function canContain(parent: Pick<TreeItem, 'kind'> | null, child: Pick<TreeItem, 'kind'>): boolean {
  if (parent === null) return true
  return isFolder(parent) || !isFolder(child)
}

const byOrder = (a: TreeItem, b: TreeItem) => a.sort_order - b.sort_order || a.id - b.id

/** Nested tree in display order. Items whose parent is missing go to the top level. */
export function buildTree(items: TreeItem[]): TreeNode[] {
  const ids = new Set(items.map((i) => i.id))
  const kids = new Map<number | null, TreeItem[]>()
  for (const i of items) {
    const p = i.parent_id !== null && ids.has(i.parent_id) && i.parent_id !== i.id ? i.parent_id : null
    kids.set(p, [...(kids.get(p) ?? []), i])
  }
  const seen = new Set<number>()
  const build = (parent: number | null, depth: number): TreeNode[] =>
    (kids.get(parent) ?? [])
      .sort(byOrder)
      .filter((i) => !seen.has(i.id) && seen.add(i.id))
      .map((item) => ({ item, depth, children: build(item.id, depth + 1) }))
  return build(null, 0)
}

/** Visible rows, top to bottom (children of collapsed items hidden). */
export function visibleRows(tree: TreeNode[], collapsed: ReadonlySet<number>): TreeNode[] {
  const out: TreeNode[] = []
  const walk = (nodes: TreeNode[]) => {
    for (const n of nodes) {
      out.push(n)
      if (!collapsed.has(n.item.id)) walk(n.children)
    }
  }
  walk(tree)
  return out
}

/** Parents of `id`, outermost first (for breadcrumbs). */
export function ancestors(items: TreeItem[], id: number): TreeItem[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const out: TreeItem[] = []
  let p = byId.get(id)?.parent_id ?? null
  while (p !== null && byId.has(p) && out.length < 50) {
    const item = byId.get(p)!
    if (out.includes(item)) break
    out.unshift(item)
    p = item.parent_id
  }
  return out
}

/** True if `id` is `ancestorId` or somewhere inside it. */
export function isInside(items: TreeItem[], id: number, ancestorId: number): boolean {
  return id === ancestorId || ancestors(items, id).some((a) => a.id === ancestorId)
}

export type DropPosition = 'before' | 'inside' | 'after'

/**
 * Where an item lands when dropped relative to `targetId`, or null if that
 * isn't allowed (into itself/its subpages, or a folder into a wireframe).
 */
export function planDrop(items: TreeItem[], dragId: number, targetId: number, pos: DropPosition): { parent_id: number | null; sort_order: number } | null {
  const drag = items.find((i) => i.id === dragId)
  const target = items.find((i) => i.id === targetId)
  if (!drag || !target || isInside(items, targetId, dragId)) return null
  if (pos === 'inside') {
    if (!canContain(target, drag)) return null
    const last = siblingsOf(items, target.id, dragId).at(-1)
    return { parent_id: target.id, sort_order: last ? last.sort_order + 1 : 1 }
  }
  const parentId = target.parent_id !== null && items.some((i) => i.id === target.parent_id) ? target.parent_id : null
  const parent = parentId === null ? null : items.find((i) => i.id === parentId)!
  if (!canContain(parent, drag)) return null
  const sibs = siblingsOf(items, parentId, dragId)
  const at = sibs.findIndex((s) => s.id === target.id)
  const neighbour = pos === 'before' ? sibs[at - 1] : sibs[at + 1]
  const sort_order =
    neighbour === undefined ? target.sort_order + (pos === 'before' ? -1 : 1) : (target.sort_order + neighbour.sort_order) / 2
  return { parent_id: parentId, sort_order }
}

function siblingsOf(items: TreeItem[], parentId: number | null, exclude: number): TreeItem[] {
  return items.filter((i) => i.parent_id === parentId && i.id !== exclude).sort(byOrder)
}

/** sort_order for something added at the end of `parentId`. */
export function endOrder(items: TreeItem[], parentId: number | null): number {
  const last = siblingsOf(items, parentId, -1).at(-1)
  return last ? last.sort_order + 1 : 1
}

/** Valid "Move to…" destinations for `id`: top level + containers, indented, never inside itself. */
export function moveTargets(items: TreeItem[], id: number): { id: number | null; label: string; depth: number }[] {
  const me = items.find((i) => i.id === id)
  if (!me) return []
  const out: { id: number | null; label: string; depth: number }[] = [{ id: null, label: 'Top level', depth: 0 }]
  for (const n of visibleRows(buildTree(items), new Set())) {
    if (isInside(items, n.item.id, id) || !canContain(n.item, me)) continue
    out.push({ id: n.item.id, label: n.item.name, depth: n.depth + 1 })
  }
  return out
}

/* ------------------------------------------------------------ sitemaps */

export interface SitemapDoc {
  id: number
  name: string
  data: unknown
}

export interface SitemapLink {
  sitemapId: number
  sitemapName: string
  pageId: string
  title: string
  path: string
}

/** wireframe id → the sitemap page(s) that link to it. */
export function sitemapLinks(sitemaps: SitemapDoc[]): Map<number, SitemapLink[]> {
  const out = new Map<number, SitemapLink[]>()
  for (const s of sitemaps) {
    for (const r of flatten(normalizeSitemap(s.data).root, true)) {
      const wf = r.node.wireframeId
      if (wf === null || wf === undefined) continue
      out.set(wf, [...(out.get(wf) ?? []), { sitemapId: s.id, sitemapName: s.name, pageId: r.node.id, title: r.node.title || 'Untitled page', path: r.path }])
    }
  }
  return out
}

/** Keep other stored fields (e.g. the list-card `preview`) when writing a sitemap back. */
const keep = (raw: unknown): object => (raw && typeof raw === 'object' ? raw : {})

function mapPages(node: PageNode, fn: (n: PageNode) => PageNode): PageNode {
  return fn({ ...node, children: node.children.map((c) => mapPages(c, fn)) })
}

/**
 * Link `wireframeId` to one page of a sitemap (null = unlink it from this
 * sitemap). A wireframe is linked to at most one page per sitemap. A
 * "Planned" page becomes "Wireframed", like "Create a wireframe" in the Sitemap.
 */
export function setPageLink(raw: unknown, pageId: string | null, wireframeId: number): SitemapData {
  const data = normalizeSitemap(raw)
  const root = mapPages(data.root, (n) => {
    if (n.id === pageId) return { ...n, wireframeId, status: n.status === 'planned' ? 'wireframed' : n.status }
    if (n.wireframeId === wireframeId) return { ...n, wireframeId: null }
    return n
  })
  return { ...keep(raw), ...data, root }
}

export interface ImportStep {
  pageId: string
  title: string
  path: string
  /** Page whose wireframe this one goes inside; null = directly in the sitemap's folder. */
  parentPageId: string | null
  /** Existing wireframe already linked to this page (moved into place, not duplicated). */
  wireframeId: number | null
}

/**
 * Plan for "Build from sitemap": one wireframe per page, in outline order.
 * The home page and its direct children sit side by side in the folder (that's
 * how sites are navigated); deeper pages become subpages. Pages already linked
 * to an existing wireframe reuse it.
 */
export function planImport(raw: unknown, existingWireframes: ReadonlySet<number>): ImportStep[] {
  const rows = flatten(normalizeSitemap(raw).root, true)
  const rootId = rows[0]?.node.id
  const used = new Set<number>()
  return rows.map((r) => {
    const wf = r.node.wireframeId
    // reuse a linked wireframe once; a second page pointing at it gets its own
    const reuse = wf !== null && existingWireframes.has(wf) && !used.has(wf)
    if (reuse) used.add(wf)
    return {
      pageId: r.node.id,
      title: r.node.title || 'Untitled page',
      path: r.path,
      parentPageId: r.parentId === null || r.parentId === rootId ? null : r.parentId,
      wireframeId: reuse ? wf : null,
    }
  })
}

/** Write all links from a finished import into the sitemap (pageId → wireframe id). */
export function applyImportLinks(raw: unknown, links: ReadonlyMap<string, number>): SitemapData {
  const data = normalizeSitemap(raw)
  const root = mapPages(data.root, (n) => {
    const wf = links.get(n.id)
    return wf === undefined ? n : { ...n, wireframeId: wf, status: n.status === 'planned' ? 'wireframed' : n.status }
  })
  return { ...keep(raw), ...data, root }
}
