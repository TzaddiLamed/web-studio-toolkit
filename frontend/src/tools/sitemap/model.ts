/**
 * Sitemap = a tree of pages. All operations are pure (they return a new tree)
 * so undo/redo is trivial. See sitemap.test.ts.
 */

export type PageType = 'page' | 'landing' | 'blog' | 'post' | 'shop' | 'legal' | 'utility' | 'external'
export type PageStatus = 'planned' | 'wireframed' | 'designed' | 'built'

export interface PageNode {
  id: string
  title: string
  slug: string // '' = derived from the title
  type: PageType
  status: PageStatus
  notes: string
  wireframeId: number | null
  collapsed: boolean
  children: PageNode[]
}

export interface SitemapData {
  version: 1
  root: PageNode
}

export const PAGE_TYPES: { value: PageType; label: string }[] = [
  { value: 'page', label: 'Page' },
  { value: 'landing', label: 'Landing page' },
  { value: 'blog', label: 'Blog / listing' },
  { value: 'post', label: 'Article / detail' },
  { value: 'shop', label: 'Shop / product' },
  { value: 'legal', label: 'Legal' },
  { value: 'utility', label: 'Utility (login, 404…)' },
  { value: 'external', label: 'External link' },
]

export const STATUSES: { value: PageStatus; label: string; color: string }[] = [
  { value: 'planned', label: 'Planned', color: '#94a3b8' },
  { value: 'wireframed', label: 'Wireframed', color: '#f59e0b' },
  { value: 'designed', label: 'Designed', color: '#8b5cf6' },
  { value: 'built', label: 'Built', color: '#10b981' },
]

let n = 0
export const newId = () => `p-${Date.now().toString(36)}-${(n++).toString(36)}`

export function newPage(title = '', extra: Partial<PageNode> = {}): PageNode {
  return { id: newId(), title, slug: '', type: 'page', status: 'planned', notes: '', wireframeId: null, collapsed: false, children: [], ...extra }
}

export function defaultSitemap(): SitemapData {
  return {
    version: 1,
    root: newPage('Home', {
      children: [
        newPage('About', { children: [newPage('Team')] }),
        newPage('Services', { children: [newPage('Service detail', { type: 'post' })] }),
        newPage('Work', { type: 'blog', children: [newPage('Case study', { type: 'post' })] }),
        newPage('Blog', { type: 'blog', children: [newPage('Article', { type: 'post' })] }),
        newPage('Contact'),
        newPage('Privacy policy', { type: 'legal' }),
      ],
    }),
  }
}

export function normalizeSitemap(raw: unknown): SitemapData {
  const r = raw as Partial<SitemapData> | null
  const fix = (p: Partial<PageNode>): PageNode => ({ ...newPage(), ...p, id: p.id ?? newId(), children: (p.children ?? []).map(fix) })
  return { version: 1, root: r?.root ? fix(r.root) : defaultSitemap().root }
}

export function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/* ------------------------------------------------------------- queries */

export interface FlatRow {
  node: PageNode
  depth: number
  parentId: string | null
  path: string // URL path, e.g. /services/web-design
  index: number // position among siblings
  siblings: number
}

/** Visible rows in outline order (children of collapsed pages are hidden unless `all`). */
export function flatten(root: PageNode, all = false): FlatRow[] {
  const out: FlatRow[] = []
  const walk = (node: PageNode, depth: number, parentId: string | null, parentPath: string, index: number, siblings: number) => {
    const isRoot = parentId === null
    const seg = node.slug || slugify(node.title)
    const path = isRoot ? '/' : `${parentPath === '/' ? '' : parentPath}/${seg}`
    out.push({ node, depth, parentId, path, index, siblings })
    if (all || !node.collapsed) node.children.forEach((c, i) => walk(c, depth + 1, node.id, path, i, node.children.length))
  }
  walk(root, 0, null, '', 0, 1)
  return out
}

export function find(root: PageNode, id: string): PageNode | null {
  if (root.id === id) return root
  for (const c of root.children) {
    const f = find(c, id)
    if (f) return f
  }
  return null
}

function findParent(root: PageNode, id: string): PageNode | null {
  for (const c of root.children) {
    if (c.id === id) return root
    const f = findParent(c, id)
    if (f) return f
  }
  return null
}

export function countPages(root: PageNode): number {
  return 1 + root.children.reduce((s, c) => s + countPages(c), 0)
}

export function statusCounts(root: PageNode): Record<PageStatus, number> {
  const counts: Record<PageStatus, number> = { planned: 0, wireframed: 0, designed: 0, built: 0 }
  flatten(root, true).forEach((r) => counts[r.node.status]++)
  return counts
}

/* ----------------------------------------------------------- mutations */

/** Return a new tree with `fn` applied to the node `id` (structural sharing). */
export function updateNode(root: PageNode, id: string, fn: (n: PageNode) => PageNode): PageNode {
  if (root.id === id) return fn(root)
  let changed = false
  const children = root.children.map((c) => {
    const u = updateNode(c, id, fn)
    if (u !== c) changed = true
    return u
  })
  return changed ? { ...root, children } : root
}

export function addChild(root: PageNode, parentId: string, page = newPage('New page')): { root: PageNode; id: string } {
  return { root: updateNode(root, parentId, (p) => ({ ...p, collapsed: false, children: [...p.children, page] })), id: page.id }
}

/** New sibling right after `id` (or first child, if `id` is the root). */
export function addAfter(root: PageNode, id: string, page = newPage('')): { root: PageNode; id: string } {
  if (root.id === id) return { root: { ...root, collapsed: false, children: [page, ...root.children] }, id: page.id }
  const parent = findParent(root, id)!
  return {
    root: updateNode(root, parent.id, (p) => {
      const i = p.children.findIndex((c) => c.id === id)
      return { ...p, children: [...p.children.slice(0, i + 1), page, ...p.children.slice(i + 1)] }
    }),
    id: page.id,
  }
}

export function removeNode(root: PageNode, id: string): PageNode {
  if (root.id === id) return root // the home page can't be removed
  const parent = findParent(root, id)
  if (!parent) return root
  return updateNode(root, parent.id, (p) => ({ ...p, children: p.children.filter((c) => c.id !== id) }))
}

/** Make `id` the last child of its previous sibling (Tab). */
export function indent(root: PageNode, id: string): PageNode {
  const parent = findParent(root, id)
  if (!parent) return root
  const i = parent.children.findIndex((c) => c.id === id)
  if (i <= 0) return root
  const node = parent.children[i]
  const prev = parent.children[i - 1]
  return updateNode(root, parent.id, (p) => ({
    ...p,
    children: p.children.filter((c) => c.id !== id).map((c) => (c.id === prev.id ? { ...c, collapsed: false, children: [...c.children, node] } : c)),
  }))
}

/** Move `id` out one level, right after its parent (Shift+Tab). */
export function outdent(root: PageNode, id: string): PageNode {
  const parent = findParent(root, id)
  if (!parent || parent.id === root.id) return root // already top level
  const grand = findParent(root, parent.id)!
  const node = parent.children.find((c) => c.id === id)!
  const withoutNode = updateNode(root, parent.id, (p) => ({ ...p, children: p.children.filter((c) => c.id !== id) }))
  return updateNode(withoutNode, grand.id, (g) => {
    const i = g.children.findIndex((c) => c.id === parent.id)
    return { ...g, children: [...g.children.slice(0, i + 1), node, ...g.children.slice(i + 1)] }
  })
}

/** Move among siblings (Alt+↑ / Alt+↓). */
export function move(root: PageNode, id: string, dir: -1 | 1): PageNode {
  const parent = findParent(root, id)
  if (!parent) return root
  const i = parent.children.findIndex((c) => c.id === id)
  const j = i + dir
  if (j < 0 || j >= parent.children.length) return root
  return updateNode(root, parent.id, (p) => {
    const c = [...p.children]
    ;[c[i], c[j]] = [c[j], c[i]]
    return { ...p, children: c }
  })
}

/* -------------------------------------------------------------- export */

export function toMarkdown(data: SitemapData, title: string): string {
  const lines = [`# ${title}`, '']
  for (const r of flatten(data.root, true)) {
    const status = STATUSES.find((s) => s.value === r.node.status)!.label
    const type = r.node.type !== 'page' ? ` · ${PAGE_TYPES.find((t) => t.value === r.node.type)!.label}` : ''
    lines.push(`${'  '.repeat(r.depth)}- **${r.node.title || 'Untitled'}** \`${r.path}\`${type} · ${status}${r.node.notes ? `: ${r.node.notes.replace(/\n/g, ' ')}` : ''}`)
  }
  return lines.join('\n') + '\n'
}

/* -------------------------------------------------------------- layout */

export const NODE_W = 168
export const NODE_H = 58
const GAP_X = 24
const GAP_Y = 56

export interface LaidOutNode {
  row: FlatRow
  x: number
  y: number
}

/**
 * Top-down tree layout: leaves are placed left to right, each parent is
 * centered over its children. Respects collapsed pages.
 */
export function layoutTree(root: PageNode): { nodes: LaidOutNode[]; edges: [LaidOutNode, LaidOutNode][]; width: number; height: number } {
  const rows = new Map(flatten(root).map((r) => [r.node.id, r]))
  const nodes: LaidOutNode[] = []
  const edges: [LaidOutNode, LaidOutNode][] = []
  let cursor = 0
  let maxDepth = 0
  const place = (node: PageNode, depth: number): LaidOutNode => {
    maxDepth = Math.max(maxDepth, depth)
    const kids = node.collapsed ? [] : node.children
    let x: number
    const placedKids = kids.map((k) => place(k, depth + 1))
    if (placedKids.length) x = (placedKids[0].x + placedKids[placedKids.length - 1].x) / 2
    else {
      x = cursor
      cursor += NODE_W + GAP_X
    }
    const me = { row: rows.get(node.id)!, x, y: depth * (NODE_H + GAP_Y) }
    nodes.push(me)
    placedKids.forEach((k) => edges.push([me, k]))
    return me
  }
  place(root, 0)
  return { nodes, edges, width: Math.max(NODE_W, cursor - GAP_X), height: (maxDepth + 1) * (NODE_H + GAP_Y) - GAP_Y }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Standalone SVG of the diagram (used for the SVG/PNG export). */
export function toSvg(data: SitemapData, title: string): string {
  const { nodes, edges, width, height } = layoutTree(data.root)
  const pad = 32
  const top = 76 // title + status legend
  const legendItemW = 112
  const W = Math.max(width + pad * 2, STATUSES.length * legendItemW + pad * 2)
  const H = height + pad * 2 + top
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, system-ui, sans-serif">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<text x="${pad}" y="${pad + 8}" font-size="18" font-weight="700" fill="#0f172a">${esc(title)}</text>`,
    // Legend: what the colored bar on each page means
    `<g transform="translate(${pad},${pad + 32})">`,
    ...STATUSES.map(
      (s, i) =>
        `<g transform="translate(${i * legendItemW},0)"><rect width="4" height="14" rx="2" fill="${s.color}"/><text x="12" y="11" font-size="12" fill="#475569">${esc(s.label)}</text></g>`,
    ),
    `</g>`,
    `<g transform="translate(${pad},${pad + top})">`,
  ]
  for (const [a, b] of edges) {
    const x1 = a.x + NODE_W / 2
    const y1 = a.y + NODE_H
    const x2 = b.x + NODE_W / 2
    const y2 = b.y
    const my = y1 + (y2 - y1) / 2
    parts.push(`<path d="M${x1} ${y1} V${my} H${x2} V${y2}" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>`)
  }
  for (const nd of nodes) {
    const st = STATUSES.find((s) => s.value === nd.row.node.status)!
    parts.push(
      `<g transform="translate(${nd.x},${nd.y})">`,
      `<rect width="${NODE_W}" height="${NODE_H}" rx="10" fill="#ffffff" stroke="#cbd5e1"/>`,
      `<rect width="4" height="${NODE_H - 16}" x="0" y="8" rx="2" fill="${st.color}"/>`,
      `<text x="14" y="24" font-size="13" font-weight="600" fill="#0f172a">${esc(clip(nd.row.node.title || 'Untitled', 20))}</text>`,
      `<text x="14" y="43" font-size="11" fill="#64748b">${esc(clip(nd.row.path, 26))}</text>`,
      `</g>`,
    )
  }
  parts.push('</g></svg>')
  return parts.join('\n')
}

export function previewOf(data: SitemapData) {
  return { pages: countPages(data.root), top: data.root.children.slice(0, 6).map((c) => c.title) }
}
