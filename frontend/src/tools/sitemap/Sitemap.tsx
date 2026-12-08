import { ChevronDown, ChevronRight, Download, ExternalLink, FileImage, FileText, Frame, IndentDecrease, IndentIncrease, ListTree, Loader2, Network, Plus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, useParams } from 'react-router'
import { DocumentList } from '../../components/DocumentList'
import { EditorShell } from '../../components/EditorShell'
import { Button, Field, Notice, Segmented, Select, TextInput } from '../../components/ui'
import { downloadFile } from '../../lib/api'
import { cn } from '../../lib/cn'
import { useAutosave, useDocument, useDocumentActions, useDocumentList, type Doc } from '../../lib/documents'
import { OtherProjectNotice } from '../../components/OtherProjectNotice'
import { useAppStore } from '../../lib/store'
import { confirmDialog } from '../../lib/dialogs'
import { useHistory } from '../../lib/history'
import { toast, toastError } from '../../lib/toast'
import { getTool } from '../registry'
import { defaultWireframe } from '../wireframes/model'
import { ancestors, type TreeKind } from '../wireframes/tree'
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
  NODE_H,
  NODE_W,
  normalizeSitemap,
  outdent,
  PAGE_TYPES,
  previewOf,
  removeNode,
  slugify,
  statusCounts,
  STATUSES,
  toMarkdown,
  toSvg,
  updateNode,
  type PageNode,
  type SitemapData,
} from './model'
import { logActivity } from '../../lib/activity'

const tool = getTool('sitemap')!
/** Name used when a page is left without one. */
const UNTITLED = 'Untitled page'

export default function Sitemap() {
  const { docId } = useParams()
  if (docId) return <SitemapLoader id={Number(docId)} />
  return (
    <DocumentList
      tool={tool}
      kind="sitemap"
      noun="sitemap"
      newName="Untitled sitemap"
      newData={defaultSitemap}
      emptyHint="Plan a site's pages as a tree before wireframing. Type to add pages, Tab to nest them, and link each page to its wireframe."
      renderPreview={(d) => (
        <div className="flex h-full flex-col p-4">
          <p className="text-2xl font-bold text-ink">{String(d.preview?.pages ?? '?')}</p>
          <p className="text-xs text-ink-faint">pages</p>
          <div className="mt-auto flex flex-wrap gap-1">
            {((d.preview?.top as string[] | undefined) ?? []).map((t, i) => (
              <span key={i} className="rounded bg-white px-1.5 py-0.5 text-[10px] text-ink-soft ring-1 ring-line">
                {t}
              </span>
            ))}
          </div>
        </div>
      )}
    />
  )
}

function SitemapLoader({ id }: { id: number }) {
  const doc = useDocument<SitemapData>(id)
  const projectId = useAppStore((s) => s.projectId)
  if (doc.isLoading) return <div className="grid h-64 place-items-center"><Loader2 className="size-6 animate-spin text-ink-faint" aria-label="Loading" /></div>
  if (doc.error || !doc.data) return <div className="p-10"><Notice tone="error">{(doc.error as Error)?.message ?? 'Not found'}</Notice></div>
  if (doc.data.project_id !== projectId) return <OtherProjectNotice doc={doc.data} listPath="/tools/sitemap" noun="sitemap" />
  return <SitemapEditor key={id} doc={doc.data} />
}

function SitemapEditor({ doc }: { doc: Doc<SitemapData> }) {
  const history = useHistory<SitemapData>(normalizeSitemap(doc.data))
  const { state: data, set, undo, redo } = history
  const [name, setName] = useState(doc.name)
  const [view, setView] = useState<'outline' | 'diagram'>('outline')
  const [selected, setSelected] = useState<string>(data.root.id)
  const { rename } = useDocumentActions('sitemap')
  const status = useAutosave(doc.id, data, { preview: previewOf })
  const counts = statusCounts(data.root)

  const setRoot = (fn: (r: PageNode) => PageNode, key: string | null = null) => set((d) => ({ ...d, root: fn(d.root) }), key)

  // Latest state, for the toast's Undo (which must only undo the delete itself)
  const latest = useRef(data)
  useEffect(() => {
    latest.current = data
  })

  /**
   * Delete a page (never the home page) and select the row above it. Pages with
   * sub-pages ask first. The toast offers Undo while nothing else has changed.
   */
  async function deletePage(id: string) {
    const rows = flatten(latest.current.root)
    const i = rows.findIndex((r) => r.node.id === id)
    const node = find(latest.current.root, id)
    if (!node || id === latest.current.root.id) return
    const subs = countPages(node) - 1
    const title = node.title || UNTITLED
    if (subs > 0) {
      const ok = await confirmDialog({
        title: `Delete “${title}”?`,
        message: `Its ${subs} sub-page${subs === 1 ? ' is' : 's are'} deleted too. You can undo this with Ctrl/⌘+Z.`,
        confirmLabel: subs === 1 ? 'Delete both' : `Delete all ${subs + 1}`,
        danger: true,
      })
      if (!ok) return
    }
    const next = { ...latest.current, root: removeNode(latest.current.root, id) }
    set(() => next)
    setSelected(i > 0 ? rows[i - 1].node.id : next.root.id)
    toast.info(subs ? `Deleted “${title}” and ${subs} sub-page${subs === 1 ? '' : 's'}` : `Deleted “${title}”`, {
      action: {
        label: 'Undo',
        onClick: () => {
          if (latest.current === next) undo()
          else toast.warning("Couldn't undo from here", { description: 'The sitemap has changed since. Use Undo (Ctrl/⌘+Z) to step back.' })
        },
      },
    })
  }

  const logExport = (what: string) => logActivity(`Exported the sitemap “${name}” (${what})`, { ref_kind: 'sitemap', ref_id: doc.id })
  const exportSvg = () => {
    downloadFile(new Blob([toSvg(data, name)], { type: 'image/svg+xml' }), `${name}.svg`)
    logExport('SVG')
  }
  const exportMd = () => {
    downloadFile(new Blob([toMarkdown(data, name)], { type: 'text/markdown' }), `${name}.md`)
    logExport('Markdown')
  }
  const exportPng = async () => {
    const svg = toSvg(data, name)
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width * 2
    canvas.height = img.height * 2
    const ctx = canvas.getContext('2d')!
    ctx.scale(2, 2)
    ctx.drawImage(img, 0, 0)
    canvas.toBlob((b) => b && downloadFile(b, `${name}.png`), 'image/png')
    logExport('PNG')
  }

  return (
    <EditorShell
      tool={tool}
      name={name}
      onRename={(n) => {
        setName(n)
        rename.mutate({ id: doc.id, name: n })
      }}
      status={status}
      actions={
        <>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'outline', label: <span className="flex items-center gap-1.5"><ListTree className="size-4" aria-hidden /> Outline</span> },
              { value: 'diagram', label: <span className="flex items-center gap-1.5"><Network className="size-4" aria-hidden /> Diagram</span> },
            ]}
          />
          <div className="flex items-center rounded-lg ring-1 ring-line">
            <Button size="sm" variant="ghost" onClick={undo} disabled={!history.canUndo} aria-label="Undo" title="Undo (Ctrl/⌘+Z)">
              <Undo2 className="size-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={redo} disabled={!history.canRedo} aria-label="Redo" title="Redo">
              <Redo2 className="size-4" />
            </Button>
          </div>
          <ExportMenu onSvg={exportSvg} onPng={exportPng} onMd={exportMd} />
        </>
      }
    >
      <div className="grid h-full grid-cols-[minmax(0,1fr)_300px] grid-rows-[minmax(0,1fr)]">
        <div className="min-w-0 overflow-auto bg-white">
          {view === 'outline' ? (
            <Outline data={data} setRoot={setRoot} selected={selected} setSelected={setSelected} undo={undo} redo={redo} onDelete={deletePage} />
          ) : (
            <Diagram data={data} selected={selected} onSelect={setSelected} onToggle={(id) => setRoot((r) => updateNode(r, id, (n) => ({ ...n, collapsed: !n.collapsed })))} />
          )}
        </div>
        <aside className="overflow-y-auto border-l border-line bg-paper/50 p-4">
          <PageDetails sitemapId={doc.id} data={data} id={selected} setRoot={setRoot} onDelete={deletePage} />
          <div className="mt-6 space-y-1.5 border-t border-line pt-4">
            <p className="text-xs font-medium text-ink-soft">Progress</p>
            <div className="flex h-2 overflow-hidden rounded-full bg-line">
              {STATUSES.map((s) => (
                <span key={s.value} style={{ flexGrow: counts[s.value], background: s.color }} title={`${s.label}: ${counts[s.value]}`} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-soft">
              {STATUSES.map((s) => (
                <span key={s.value} className="flex items-center gap-1">
                  <span className="size-2 rounded-full" style={{ background: s.color }} /> {s.label} {counts[s.value]}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </EditorShell>
  )
}

/* ---------------------------------------------------------------- outline */

function Outline({
  data,
  setRoot,
  selected,
  setSelected,
  undo,
  redo,
  onDelete,
}: {
  data: SitemapData
  setRoot: (fn: (r: PageNode) => PageNode, key?: string | null) => void
  selected: string
  setSelected: (id: string) => void
  undo: () => void
  redo: () => void
  onDelete: (id: string) => void
}) {
  const rows = flatten(data.root)
  const inputs = useRef(new Map<string, HTMLInputElement>())

  // A row to focus after the next render (e.g. a page that was just created or
  // moved). Used once and then cleared, so it never steals focus later.
  const pendingFocus = useRef<string | null>(null)
  useEffect(() => {
    const id = pendingFocus.current
    if (!id) return
    pendingFocus.current = null
    inputs.current.get(id)?.focus()
  })

  // The name a page had when you started editing it: restored if you leave it empty.
  const titleBeforeEdit = useRef<{ id: string; title: string } | null>(null)

  const focusRow = (id: string | undefined) => {
    if (!id) return
    setSelected(id)
    pendingFocus.current = id
    inputs.current.get(id)?.focus()
  }

  const deletePage = onDelete

  function onKey(e: ReactKeyboardEvent<HTMLInputElement>, row: (typeof rows)[number], i: number) {
    const id = row.node.id
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      return e.shiftKey ? redo() : undo()
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const r = addAfter(data.root, id)
      setRoot(() => r.root)
      focusRow(r.id)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      setRoot((root) => (e.shiftKey ? outdent(root, id) : indent(root, id)))
      pendingFocus.current = id
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      setRoot((root) => move(root, id, e.key === 'ArrowUp' ? -1 : 1))
      pendingFocus.current = id
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusRow(rows[i - 1]?.node.id)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusRow(rows[i + 1]?.node.id)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-6">
      <ul role="tree" aria-label="Pages" className="space-y-px" data-testid="outline">
        {rows.map((row, i) => {
          const n = row.node
          const st = STATUSES.find((s) => s.value === n.status)!
          const isSel = selected === n.id
          return (
            <li
              key={n.id}
              role="treeitem"
              aria-level={row.depth + 1}
              aria-selected={isSel}
              aria-expanded={n.children.length ? !n.collapsed : undefined}
              className={cn('group flex items-center gap-1.5 rounded-lg py-1 pr-2', isSel ? 'bg-accent/5 ring-1 ring-accent/30' : 'hover:bg-paper')}
              style={{ paddingLeft: 8 + row.depth * 24 }}
              onClick={() => setSelected(n.id)}
            >
              <button
                className={cn('grid size-5 place-items-center rounded text-ink-faint hover:bg-white', !n.children.length && 'invisible')}
                aria-label={n.collapsed ? 'Expand' : 'Collapse'}
                onClick={(e) => {
                  e.stopPropagation()
                  setRoot((r) => updateNode(r, n.id, (x) => ({ ...x, collapsed: !x.collapsed })))
                }}
              >
                {n.collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
              </button>
              <span className="size-2 shrink-0 rounded-full" style={{ background: st.color }} title={st.label} />
              <input
                ref={(el) => {
                  if (el) inputs.current.set(n.id, el)
                  else inputs.current.delete(n.id)
                }}
                aria-label={`Page title${row.depth === 0 ? ' (home)' : ''}`}
                value={n.title}
                placeholder="Page name"
                onFocus={() => {
                  setSelected(n.id)
                  titleBeforeEdit.current = { id: n.id, title: n.title }
                }}
                onBlur={() => {
                  if (n.title.trim()) return
                  const before = titleBeforeEdit.current?.id === n.id ? titleBeforeEdit.current.title : ''
                  setRoot((r) => updateNode(r, n.id, (x) => ({ ...x, title: before.trim() || UNTITLED })), `title-${n.id}`)
                }}
                onChange={(e) => setRoot((r) => updateNode(r, n.id, (x) => ({ ...x, title: e.target.value })), `title-${n.id}`)}
                onKeyDown={(e) => onKey(e, row, i)}
                className={cn('min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-sm outline-none focus:bg-white focus:ring-1 focus:ring-accent', row.depth === 0 && 'font-semibold')}
              />
              <span className="hidden shrink-0 font-mono text-[11px] text-ink-faint sm:block">{row.path}</span>
              {n.type !== 'page' && <span className="shrink-0 rounded bg-paper px-1.5 py-0.5 text-[10px] text-ink-soft ring-1 ring-line">{PAGE_TYPES.find((t) => t.value === n.type)!.label}</span>}
              {n.wireframeId && <Frame className="size-3.5 shrink-0 text-violet-500" aria-label="Has a wireframe" />}
              <button
                className="grid size-6 place-items-center rounded text-ink-faint opacity-0 hover:bg-white hover:text-ink group-hover:opacity-100"
                aria-label={`Add page under ${n.title || 'page'}`}
                title="Add sub-page"
                onClick={(e) => {
                  e.stopPropagation()
                  const r = addChild(data.root, n.id)
                  setRoot(() => r.root)
                  focusRow(r.id)
                }}
              >
                <Plus className="size-3.5" />
              </button>
              {row.depth > 0 && (
                <button
                  className={cn(
                    'grid size-6 place-items-center rounded text-ink-faint hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100',
                    isSel ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                  )}
                  aria-label={`Delete ${n.title || 'page'}`}
                  title={n.children.length ? 'Delete page and its sub-pages' : 'Delete page'}
                  data-testid="delete-page-row"
                  onClick={(e) => {
                    e.stopPropagation()
                    deletePage(n.id)
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={() => {
            const r = addChild(data.root, data.root.id)
            setRoot(() => r.root)
            focusRow(r.id)
          }}
          data-testid="add-page"
        >
          <Plus className="size-3.5" aria-hidden /> Add page
        </Button>
        <Button size="sm" variant="ghost" onClick={() => selected !== data.root.id && setRoot((r) => indent(r, selected))} title="Tab">
          <IndentIncrease className="size-3.5" aria-hidden /> Nest
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setRoot((r) => outdent(r, selected))} title="Shift+Tab">
          <IndentDecrease className="size-3.5" aria-hidden /> Un-nest
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
          disabled={selected === data.root.id}
          title={selected === data.root.id ? "The home page can't be deleted" : 'Delete the selected page'}
          onClick={() => deletePage(selected)}
          data-testid="delete-selected"
        >
          <Trash2 className="size-3.5" aria-hidden /> Delete
        </Button>
      </div>
      <p className="mt-6 text-[11px] leading-relaxed text-ink-faint">
        <Kbd>Enter</Kbd> new page · <Kbd>Tab</Kbd> nest · <Kbd>Shift+Tab</Kbd> un-nest · <Kbd>Alt+↑↓</Kbd> move · <Kbd>↑↓</Kbd> go to page · <Kbd>Ctrl/⌘+Z</Kbd> undo · delete a page with the <Trash2 className="inline size-3" aria-label="trash" /> on its row or <strong>Delete</strong> above. Leaving a name empty restores it.
      </p>
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line bg-white px-1 font-mono text-[10px] text-ink-soft">{children}</kbd>
}

/* ---------------------------------------------------------------- diagram */

function Diagram({ data, selected, onSelect, onToggle }: { data: SitemapData; selected: string; onSelect: (id: string) => void; onToggle: (id: string) => void }) {
  const { nodes, edges, width, height } = layoutTree(data.root)
  const pad = 40
  // null = "fit to width" (the default); a number = manual zoom
  const [manualZoom, setManualZoom] = useState<number | null>(null)
  const [boxW, setBoxW] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBoxW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fitZoom = boxW ? Math.min(1, Math.max(0.3, (boxW - 16) / (width + pad * 2))) : 1
  const zoom = manualZoom ?? fitZoom
  const setZoom = (fn: (z: number) => number) => setManualZoom(fn(zoom))
  return (
    <div className="relative h-full">
      <div className="absolute right-3 top-3 z-10 flex items-center rounded-lg bg-white ring-1 ring-line">
        <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.max(0.3, z - 0.15))} aria-label="Zoom out">
          −
        </Button>
        <span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.min(2, z + 0.15))} aria-label="Zoom in">
          +
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setManualZoom(null)} disabled={manualZoom === null} aria-label="Fit to width">
          Fit
        </Button>
      </div>
      <div ref={box} className="h-full overflow-auto bg-[#f5f6f8]" data-testid="diagram">
        <svg width={(width + pad * 2) * zoom} height={(height + pad * 2) * zoom} viewBox={`0 0 ${width + pad * 2} ${height + pad * 2}`} className="block">
          <g transform={`translate(${pad},${pad})`}>
            {edges.map(([a, b]) => {
              const x1 = a.x + NODE_W / 2
              const y1 = a.y + NODE_H
              const x2 = b.x + NODE_W / 2
              const my = y1 + (b.y - y1) / 2
              return <path key={b.row.node.id} d={`M${x1} ${y1} V${my} H${x2} V${b.y}`} fill="none" stroke="#cbd5e1" strokeWidth={1.5} />
            })}
            {nodes.map(({ row, x, y }) => {
              const st = STATUSES.find((s) => s.value === row.node.status)!
              const isSel = selected === row.node.id
              return (
                <g key={row.node.id} transform={`translate(${x},${y})`} className="cursor-pointer" onClick={() => onSelect(row.node.id)} onDoubleClick={() => row.node.children.length && onToggle(row.node.id)} role="button" aria-label={row.node.title}>
                  <rect width={NODE_W} height={NODE_H} rx={10} fill="#fff" stroke={isSel ? '#2563eb' : '#cbd5e1'} strokeWidth={isSel ? 2 : 1} />
                  <rect x={0} y={8} width={4} height={NODE_H - 16} rx={2} fill={st.color} />
                  <text x={14} y={24} fontSize={13} fontWeight={600} fill="#0f172a">
                    {clip(row.node.title || 'Untitled', 20)}
                  </text>
                  <text x={14} y={43} fontSize={11} fill="#64748b">
                    {clip(row.path, 24)}
                  </text>
                  {row.node.collapsed && row.node.children.length > 0 && (
                    <text x={NODE_W - 12} y={NODE_H - 8} fontSize={10} textAnchor="end" fill="#2563eb">
                      +{row.node.children.length}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
      </div>
      <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-ink-faint">Click a page to edit it · double-click to collapse/expand its branch</p>
    </div>
  )
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/* ---------------------------------------------------------------- details */

function PageDetails({
  sitemapId,
  data,
  id,
  setRoot,
  onDelete,
}: {
  sitemapId: number
  data: SitemapData
  id: string
  setRoot: (fn: (r: PageNode) => PageNode, key?: string | null) => void
  onDelete: (id: string) => void
}) {
  const node = find(data.root, id) ?? data.root
  const row = flatten(data.root, true).find((r) => r.node.id === node.id)!
  const isRoot = node.id === data.root.id
  const { data: wireframes = [] } = useDocumentList('wireframe')
  const { data: folders = [] } = useDocumentList('wireframe-folder')
  const { create } = useDocumentActions('wireframe')
  // "Folder / Parent page / Name", so same-named wireframes can be told apart
  const treeItems = [...wireframes, ...folders].map((d) => ({ ...d, kind: d.kind as TreeKind }))
  const wireframeLabel = (w: { id: number; name: string }) => [...ancestors(treeItems, w.id).map((a) => a.name), w.name].join(' / ')
  const upd = (patch: Partial<PageNode>, key?: string) => setRoot((r) => updateNode(r, node.id, (n) => ({ ...n, ...patch })), key ?? null)
  const titleBeforeEdit = useRef('')

  async function createWireframe() {
    // New wireframes go in this sitemap's folder in Wireframes, if it has one
    const folder = folders.find((f) => f.data?.sitemapId === sitemapId)
    try {
      const wf = await create.mutateAsync({ name: node.title || 'Untitled page', data: defaultWireframe(), parent_id: folder?.id ?? null })
      upd({ wireframeId: wf.id, status: node.status === 'planned' ? 'wireframed' : node.status })
      toast.success(`Wireframe “${wf.name}” created`, { description: folder ? `In the “${folder.name}” folder, linked to this page.` : 'Linked to this page.' })
    } catch (e) {
      toastError("Couldn't create the wireframe", e)
    }
  }

  return (
    <div className="space-y-4" data-testid="page-details">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">{isRoot ? 'Home page' : 'Page'}</p>
        <p className="font-mono text-xs text-ink-soft">{row.path}</p>
      </div>
      <Field label="Title">
        {(fid) => (
          <TextInput
            id={fid}
            value={node.title}
            onFocus={() => (titleBeforeEdit.current = node.title)}
            onBlur={() => !node.title.trim() && upd({ title: titleBeforeEdit.current.trim() || UNTITLED }, `title-${node.id}`)}
            onChange={(e) => upd({ title: e.target.value }, `title-${node.id}`)}
          />
        )}
      </Field>
      {!isRoot && (
        <Field label="URL slug" hint={node.slug ? 'Custom slug.' : `Auto from the title: “${slugify(node.title)}”.`}>
          {(fid) => <TextInput id={fid} className="font-mono text-xs" placeholder={slugify(node.title)} value={node.slug} onChange={(e) => upd({ slug: slugify(e.target.value) }, `slug-${node.id}`)} />}
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type">{(fid) => <Select id={fid} value={node.type} onChange={(v) => upd({ type: v })} options={PAGE_TYPES} />}</Field>
        <Field label="Status">{(fid) => <Select id={fid} value={node.status} onChange={(v) => upd({ status: v })} options={STATUSES.map((s) => ({ value: s.value, label: s.label }))} />}</Field>
      </div>
      <Field label="Notes" hint="Content, purpose, SEO keywords…">
        {(fid) => (
          <textarea id={fid} rows={4} value={node.notes} onChange={(e) => upd({ notes: e.target.value }, `notes-${node.id}`)} className="w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none" />
        )}
      </Field>
      <Field label="Wireframe">
        {(fid) => (
          <div className="space-y-2">
            <Select
              id={fid}
              value={node.wireframeId ? String(node.wireframeId) : ''}
              onChange={(v) => upd({ wireframeId: v ? Number(v) : null })}
              options={[{ value: '', label: 'Not linked' }, ...wireframes.map((w) => ({ value: String(w.id), label: wireframeLabel(w) })).sort((a, b) => a.label.localeCompare(b.label))]}
            />
            {node.wireframeId ? (
              <Link to={`/tools/wireframes/${node.wireframeId}`} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                <ExternalLink className="size-3" aria-hidden /> Open wireframe
              </Link>
            ) : (
              <Button size="sm" onClick={createWireframe} loading={create.isPending} data-testid="create-wireframe">
                <Frame className="size-3.5" aria-hidden /> Create a wireframe for this page
              </Button>
            )}
          </div>
        )}
      </Field>
      {!isRoot && (
        <Button
          size="sm"
          variant="danger"
          onClick={() => onDelete(node.id)}
        >
          <Trash2 className="size-3.5" aria-hidden /> Delete page
        </Button>
      )}
    </div>
  )
}

function ExportMenu({ onSvg, onPng, onMd }: { onSvg: () => void; onPng: () => void; onMd: () => void }) {
  const [open, setOpen] = useState(false)
  const item = (icon: React.ReactNode, title: string, desc: string, fn: () => void) => (
    <button
      onClick={() => {
        setOpen(false)
        fn()
      }}
      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-paper"
    >
      <span className="mt-0.5 text-ink-soft">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[11px] text-ink-faint">{desc}</span>
      </span>
    </button>
  )
  return (
    <div className="relative">
      <Button variant="primary" size="sm" onClick={() => setOpen((o) => !o)} data-testid="sitemap-export">
        <Download className="size-3.5" aria-hidden /> Export
      </Button>
      {open && (
        <div className="absolute right-0 top-10 z-30 w-60 rounded-lg border border-line bg-white p-1 shadow-xl" onMouseLeave={() => setOpen(false)}>
          {item(<FileImage className="size-4" />, 'PNG diagram', 'For decks and client emails', onPng)}
          {item(<Network className="size-4" />, 'SVG diagram', 'Scalable, editable in Figma', onSvg)}
          {item(<FileText className="size-4" />, 'Markdown outline', 'For docs, briefs and AI agents', onMd)}
        </div>
      )}
    </div>
  )
}
