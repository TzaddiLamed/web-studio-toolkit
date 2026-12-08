import { ChevronDown, ChevronRight, Copy, FilePlus, Folder, FolderInput, FolderOpen, FolderPlus, Frame, GripVertical, Link2, MoreHorizontal, Network, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type DragEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Modal } from '../../components/Modal'
import { ToolPage } from '../../components/ToolPage'
import { Button, Field, Notice, Select } from '../../components/ui'
import { api, postJson } from '../../lib/api'
import { confirmDialog, nameError, promptDialog } from '../../lib/dialogs'
import { useDocumentActions, type Doc } from '../../lib/documents'
import { useProjects } from '../../lib/hooks'
import { useAppStore } from '../../lib/store'
import { toast, toastError } from '../../lib/toast'
import type { ToolDef } from '../registry'
import { flatten, normalizeSitemap } from '../sitemap/model'
import { defaultWireframe } from './model'
import {
  ancestors,
  applyImportLinks,
  buildTree,
  endOrder,
  isFolder,
  moveTargets,
  planDrop,
  planImport,
  setPageLink,
  visibleRows,
  type DropPosition,
  type SitemapDoc,
  type SitemapLink,
  type TreeItem,
  type TreeNode,
} from './tree'
import { useWireframeTree } from './useWireframeTree'

type Dialog = { type: 'move' | 'link'; item: TreeItem } | { type: 'import' } | null

/**
 * Wireframes landing page: the project's wireframes as a tree of folders,
 * pages and subpages, with links to sitemap pages.
 */
export function WireframeTree({ tool }: { tool: ToolDef }) {
  const navigate = useNavigate()
  const tree = useWireframeTree()
  const { items, links, sitemaps } = tree
  const wf = useDocumentActions('wireframe')
  const folders = useDocumentActions('wireframe-folder')
  const projectId = useAppStore((s) => s.projectId)
  const { data: projects = [] } = useProjects()
  const projectName = projects.find((p) => p.id === projectId)?.name
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const [dialog, setDialog] = useState<Dialog>(null)
  const [drag, setDrag] = useState<{ id: number; over: number | null; pos: DropPosition | null } | null>(null)

  const nodes = buildTree(items)
  const rows = visibleRows(nodes, collapsed)
  const nameOf = (id: number | null) => (id === null ? null : (items.find((i) => i.id === id)?.name ?? null))
  /** Run an action, refresh the tree, and say how it went in a toast. */
  const run = async <T,>(fn: () => Promise<T>, done: string | ((r: T) => string | null) | null, failTitle: string) => {
    try {
      const r = await fn()
      const msg = typeof done === 'function' ? done(r) : done
      if (msg) toast.success(msg)
    } catch (e) {
      toastError(failTitle, e)
    } finally {
      tree.refresh()
    }
  }
  const expand = (id: number) => setCollapsed((c) => (c.has(id) ? new Set([...c].filter((x) => x !== id)) : c))

  async function newWireframe(parent: number | null = null) {
    try {
      const doc = await wf.create.mutateAsync({ name: 'Untitled wireframe', data: defaultWireframe(), parent_id: parent, sort_order: endOrder(items, parent) })
      navigate(`/tools/${tool.id}/${doc.id}`)
    } catch (e) {
      toastError("Couldn't create the wireframe", e)
    }
  }
  async function newFolder(parent: number | null = null) {
    const where = nameOf(parent)
    const name = await promptDialog({
      title: where ? `New folder in “${where}”` : 'New folder',
      label: 'Folder name',
      defaultValue: 'New folder',
      confirmLabel: 'Create folder',
      maxLength: 200,
      validate: (v) => nameError(v, 200),
    })
    if (!name) return
    if (parent !== null) expand(parent)
    run(() => folders.create.mutateAsync({ name, data: {}, parent_id: parent, sort_order: endOrder(items, parent) }), `Folder “${name}” created`, "Couldn't create the folder")
  }
  const move = (id: number, to: { parent_id: number | null; sort_order: number }) => {
    const item = items.find((i) => i.id === id)
    const sameParent = item?.parent_id === to.parent_id
    if (to.parent_id !== null) expand(to.parent_id)
    const msg = sameParent ? null : to.parent_id === null ? `Moved “${item?.name}” to the top level` : `Moved “${item?.name}” into “${nameOf(to.parent_id)}”`
    return run(() => wf.move.mutateAsync({ id, ...to }), msg, `Couldn't move “${item?.name ?? 'that'}”`)
  }

  async function remove(item: TreeItem) {
    const inside = items.filter((i) => i.parent_id === item.id).length
    const keep = inside ? `\n\nThe ${inside} ${inside === 1 ? 'item' : 'items'} inside ${inside === 1 ? 'is' : 'are'} kept and move${inside === 1 ? 's' : ''} up one level.` : ''
    const linked = links.get(item.id) ?? []
    const msg = isFolder(item)
      ? `${keep.trim() || 'The folder is empty.'}`
      : `This wireframe is deleted for good.${keep}${linked.length ? `\n\nIts link to “${linked[0].title}” in the sitemap “${linked[0].sitemapName}” is removed.` : ''}`
    const ok = await confirmDialog({
      title: isFolder(item) ? `Delete the folder “${item.name}”?` : `Delete “${item.name}”?`,
      message: msg,
      confirmLabel: isFolder(item) ? 'Delete folder' : 'Delete wireframe',
      danger: true,
    })
    if (!ok) return
    await run(
      async () => {
        await wf.remove.mutateAsync(item.id)
        // don't leave sitemap pages pointing at a deleted wireframe
        for (const l of linked) await saveSitemapLink(l.sitemapId, null, item.id)
      },
      `Deleted “${item.name}”${inside ? `; ${inside} item${inside === 1 ? '' : 's'} moved up a level` : ''}`,
      `Couldn't delete “${item.name}”`,
    )
  }

  async function saveSitemapLink(sitemapId: number, pageId: string | null, wireframeId: number) {
    const doc = await api<Doc<unknown>>(`/api/documents/${sitemapId}`)
    await api(`/api/documents/${sitemapId}`, postJson({ data: setPageLink(doc.data, pageId, wireframeId) }, 'PATCH'))
  }

  /* ------------------------------------------------------ drag & drop */
  const onDragOver = (e: DragEvent, target: TreeItem) => {
    if (!drag) return
    const box = e.currentTarget.getBoundingClientRect()
    const f = (e.clientY - box.top) / box.height
    let pos: DropPosition = f < 0.28 ? 'before' : f > 0.72 ? 'after' : 'inside'
    if (pos === 'inside' && !planDrop(items, drag.id, target.id, 'inside')) pos = f < 0.5 ? 'before' : 'after'
    if (!planDrop(items, drag.id, target.id, pos)) return setDrag({ ...drag, over: null, pos: null })
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (drag.over !== target.id || drag.pos !== pos) setDrag({ ...drag, over: target.id, pos })
  }
  const onDrop = (e: DragEvent, target: TreeItem) => {
    e.preventDefault()
    if (!drag?.pos) return setDrag(null)
    const to = planDrop(items, drag.id, target.id, drag.pos)
    setDrag(null)
    if (to) move(drag.id, to)
  }

  const intro = projectName ? (
    <>
      Wireframes in <strong className="text-ink">{projectName}</strong>. Drag to reorder or nest them; switch projects at the top left.
    </>
  ) : (
    <>Wireframes that aren't in a project. Drag to reorder or nest them. Pick a project at the top left to organise work by client.</>
  )

  return (
    <ToolPage
      tool={tool}
      headerExtra={
        <>
          {sitemaps.length > 0 && (
            <Button onClick={() => setDialog({ type: 'import' })} data-testid="build-from-sitemap">
              <Network className="size-4" aria-hidden /> Build from sitemap
            </Button>
          )}
          <Button onClick={() => newFolder()} data-testid="new-folder">
            <FolderPlus className="size-4" aria-hidden /> New folder
          </Button>
          <Button variant="primary" onClick={() => newWireframe()} loading={wf.create.isPending} data-testid="new-document">
            <Plus className="size-4" aria-hidden /> New wireframe
          </Button>
        </>
      }
      main={
        <>
          <p className="text-sm text-ink-soft">{intro}</p>
          {!tree.isLoading && items.length === 0 && (
            <div className="rounded-xl border-2 border-dashed border-line-strong bg-white/60 p-10 text-center">
              <p className="text-base font-medium text-ink">No wireframes yet</p>
              <div className="mx-auto mt-1 max-w-md text-sm text-ink-soft">
                Snap together ready-made sections (hero, features, pricing…) on a grid, tweak the details, and export PNG/PDF for client approval. Organise them in folders and subpages, or build the whole structure from a sitemap.
              </div>
              <Button variant="primary" className="mt-5" onClick={() => newWireframe()} loading={wf.create.isPending}>
                <Plus className="size-4" aria-hidden /> Create your first wireframe
              </Button>
            </div>
          )}
          {items.length > 0 && (
            <div className="rounded-xl border border-line bg-white shadow-xs">
              <ul role="tree" aria-label="Wireframes" data-testid="document-list" className="divide-y divide-line">
                {rows.map((n) => (
                  <TreeRow
                    key={n.item.id}
                    node={n}
                    to={`/tools/${tool.id}/${n.item.id}`}
                    link={links.get(n.item.id)?.[0]}
                    folderSitemap={isFolder(n.item) ? sitemaps.find((s) => s.id === n.item.data?.sitemapId) : undefined}
                    expanded={!collapsed.has(n.item.id)}
                    onToggle={() => setCollapsed((c) => (c.has(n.item.id) ? new Set([...c].filter((x) => x !== n.item.id)) : new Set([...c, n.item.id])))}
                    drop={drag?.over === n.item.id ? drag.pos : null}
                    dragging={drag?.id === n.item.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(n.item.id))
                      setDrag({ id: n.item.id, over: null, pos: null })
                    }}
                    onDragEnd={() => setDrag(null)}
                    onDragOver={(e) => onDragOver(e, n.item)}
                    onDrop={(e) => onDrop(e, n.item)}
                    actions={{
                      addPage: () => {
                        expand(n.item.id)
                        newWireframe(n.item.id)
                      },
                      addFolder: isFolder(n.item) ? () => newFolder(n.item.id) : undefined,
                      rename: async () => {
                        const name = await promptDialog({
                          title: `Rename “${n.item.name}”`,
                          label: isFolder(n.item) ? 'Folder name' : 'Wireframe name',
                          defaultValue: n.item.name,
                          confirmLabel: 'Rename',
                          maxLength: 200,
                          validate: (v) => nameError(v, 200),
                        })
                        if (name && name !== n.item.name) run(() => wf.rename.mutateAsync({ id: n.item.id, name }), `Renamed to “${name}”`, `Couldn't rename “${n.item.name}”`)
                      },
                      duplicate: isFolder(n.item) ? undefined : () => run(() => wf.duplicate.mutateAsync(n.item.id), (c) => `Duplicated as “${c.name}”`, `Couldn't duplicate “${n.item.name}”`),
                      link: () => setDialog({ type: 'link', item: n.item }),
                      move: () => setDialog({ type: 'move', item: n.item }),
                      remove: () => remove(n.item),
                    }}
                  />
                ))}
              </ul>
              {drag && (
                <div
                  className="m-2 rounded-lg border-2 border-dashed border-line-strong px-3 py-2 text-center text-xs text-ink-faint"
                  data-testid="drop-top-level"
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (drag.over !== null) setDrag({ ...drag, over: null, pos: null })
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const id = drag.id
                    setDrag(null)
                    move(id, { parent_id: null, sort_order: endOrder(items.filter((i) => i.id !== id), null) })
                  }}
                >
                  Drop here to move to the top level
                </div>
              )}
            </div>
          )}

          {dialog?.type === 'move' && (
            <MoveDialog
              item={dialog.item}
              items={items}
              onClose={() => setDialog(null)}
              onMove={(parent) => {
                setDialog(null)
                move(dialog.item.id, { parent_id: parent, sort_order: endOrder(items.filter((i) => i.id !== dialog.item.id), parent) })
              }}
            />
          )}
          {dialog?.type === 'link' && (
            <LinkDialog
              item={dialog.item}
              sitemaps={sitemaps}
              current={links.get(dialog.item.id) ?? []}
              onClose={() => setDialog(null)}
              onSaveFolder={(sitemapId) => {
                setDialog(null)
                const sitemap = sitemaps.find((x) => x.id === sitemapId)
                run(
                  () => folders.save.mutateAsync({ id: dialog.item.id, data: { ...dialog.item.data, sitemapId } }),
                  sitemap ? `“${dialog.item.name}” is now the folder for “${sitemap.name}”` : `Unlinked “${dialog.item.name}” from its sitemap`,
                  "Couldn't save the folder's sitemap link",
                )
              }}
              onSavePage={(sitemapId, pageId) => {
                setDialog(null)
                const id = dialog.item.id
                const page = sitemapId === null ? null : flatten(normalizeSitemap(sitemaps.find((x) => x.id === sitemapId)?.data).root, true).find((r) => r.node.id === pageId)
                run(
                  async () => {
                    // one page per wireframe: unlink it everywhere else first
                    for (const l of links.get(id) ?? []) if (l.sitemapId !== sitemapId) await saveSitemapLink(l.sitemapId, null, id)
                    if (sitemapId !== null) await saveSitemapLink(sitemapId, pageId, id)
                  },
                  page ? `Linked “${dialog.item.name}” to ${page.path}` : `Unlinked “${dialog.item.name}” from the sitemap`,
                  "Couldn't save the sitemap link",
                )
              }}
            />
          )}
          {dialog?.type === 'import' && (
            <ImportDialog
              sitemaps={sitemaps}
              items={items}
              onClose={() => setDialog(null)}
              onImport={(sitemap) => {
                setDialog(null)
                run(
                  () => buildFromSitemap(sitemap),
                  (r) => `Built ${r.created + r.reused} wireframe${r.created + r.reused === 1 ? '' : 's'} from “${sitemap.name}”${r.reused ? ` (${r.created} new, ${r.reused} reused)` : ''}`,
                  `Couldn't finish building from “${sitemap.name}”`,
                )
              }}
            />
          )}
        </>
      }
    />
  )

  /** Folder named after the sitemap, one wireframe per page (existing links reused), all linked. */
  async function buildFromSitemap(sitemap: SitemapDoc) {
    const fresh = await api<Doc<unknown>>(`/api/documents/${sitemap.id}`)
    let folder = items.find((i) => isFolder(i) && i.data?.sitemapId === sitemap.id)
    if (!folder) {
      const created = await folders.create.mutateAsync({ name: sitemap.name, data: { sitemapId: sitemap.id }, parent_id: null, sort_order: endOrder(items, null) })
      folder = { id: created.id, kind: 'wireframe-folder', name: created.name, parent_id: null, sort_order: 0 }
    }
    const wireframeIds = new Set(items.filter((i) => !isFolder(i)).map((i) => i.id))
    const pageToWf = new Map<string, number>()
    const counters = new Map<number, number>()
    let created = 0
    let reused = 0
    for (const step of planImport(fresh.data, wireframeIds)) {
      const parent = step.parentPageId ? (pageToWf.get(step.parentPageId) ?? folder.id) : folder.id
      const order = (counters.get(parent) ?? 0) + 1
      counters.set(parent, order)
      if (step.wireframeId !== null) {
        await wf.move.mutateAsync({ id: step.wireframeId, parent_id: parent, sort_order: order })
        pageToWf.set(step.pageId, step.wireframeId)
        reused++
      } else {
        const doc = await wf.create.mutateAsync({ name: step.title, data: defaultWireframe(), parent_id: parent, sort_order: order })
        pageToWf.set(step.pageId, doc.id)
        created++
      }
    }
    await api(`/api/documents/${sitemap.id}`, postJson({ data: applyImportLinks(fresh.data, pageToWf) }, 'PATCH'))
    expand(folder.id)
    return { created, reused }
  }
}

/* ------------------------------------------------------------------ row */

interface RowActions {
  addPage: () => void
  addFolder?: () => void
  rename: () => void
  duplicate?: () => void
  link: () => void
  move: () => void
  remove: () => void
}

function TreeRow(props: {
  node: TreeNode
  to: string
  link?: SitemapLink
  folderSitemap?: SitemapDoc
  expanded: boolean
  onToggle: () => void
  drop: DropPosition | null
  dragging: boolean
  onDragStart: (e: DragEvent) => void
  onDragEnd: () => void
  onDragOver: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
  actions: RowActions
}) {
  const { node, to, link, folderSitemap, expanded, onToggle, drop, dragging, actions } = props
  const { item, depth, children } = node
  const folder = isFolder(item)
  const thumb = item.preview?.thumbnail as string | null | undefined
  const [menu, setMenu] = useState(false)
  return (
    <li
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={children.length ? expanded : undefined}
      aria-label={item.name}
      data-testid="tree-row"
      data-id={item.id}
      draggable
      onDragStart={props.onDragStart}
      onDragEnd={props.onDragEnd}
      onDragOver={props.onDragOver}
      onDrop={props.onDrop}
      className={[
        'group relative flex items-center gap-2 py-1.5 pr-2 transition-colors',
        dragging ? 'opacity-40' : 'hover:bg-paper/70',
        drop === 'inside' ? 'bg-accent/10 ring-2 ring-inset ring-accent' : '',
      ].join(' ')}
      style={{ paddingLeft: 8 + depth * 22 }}
    >
      {drop === 'before' && <span className="pointer-events-none absolute inset-x-2 top-0 h-0.5 rounded bg-accent" aria-hidden />}
      {drop === 'after' && <span className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 rounded bg-accent" aria-hidden />}
      <GripVertical className="size-3.5 shrink-0 cursor-grab text-ink-faint opacity-0 group-hover:opacity-100" aria-hidden />
      {children.length ? (
        <button onClick={onToggle} className="grid size-5 shrink-0 place-items-center rounded text-ink-faint hover:bg-white hover:text-ink" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.name}`}>
          {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        </button>
      ) : (
        <span className="size-5 shrink-0" />
      )}

      {folder ? (
        <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {expanded && children.length ? <FolderOpen className="size-5 shrink-0 text-amber-500" aria-hidden /> : <Folder className="size-5 shrink-0 text-amber-500" aria-hidden />}
          <span className="truncate text-sm font-semibold text-ink">{item.name}</span>
          <span className="shrink-0 text-xs text-ink-faint">{children.length ? `${children.length} item${children.length === 1 ? '' : 's'}` : 'Empty'}</span>
        </button>
      ) : (
        <Link to={to} className="flex min-w-0 flex-1 items-center gap-2.5 rounded focus-visible:outline-2 focus-visible:outline-accent">
          <span className="grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded border border-line bg-paper">
            {thumb ? <img src={thumb} alt={`Preview of ${item.name}`} className="h-full w-full object-cover object-top" /> : <Frame className="size-4 text-ink-faint" aria-hidden />}
          </span>
          <span className="truncate text-sm font-medium text-ink">{item.name}</span>
          {children.length > 0 && <span className="shrink-0 text-xs text-ink-faint">{children.length} subpage{children.length === 1 ? '' : 's'}</span>}
        </Link>
      )}

      {link && (
        <Link
          to={`/tools/sitemap/${link.sitemapId}`}
          className="hidden shrink-0 items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 hover:bg-violet-100 sm:inline-flex"
          title={`Linked to “${link.title}” in the sitemap “${link.sitemapName}”`}
          data-testid="sitemap-badge"
        >
          <Network className="size-3" aria-hidden />
          {link.sitemapName} · <code className="font-mono">{link.path}</code>
        </Link>
      )}
      {folderSitemap && (
        <Link
          to={`/tools/sitemap/${folderSitemap.id}`}
          className="hidden shrink-0 items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 hover:bg-violet-100 sm:inline-flex"
          title="This folder mirrors a sitemap"
          data-testid="sitemap-badge"
        >
          <Network className="size-3" aria-hidden /> Sitemap: {folderSitemap.name}
        </Link>
      )}

      <Button size="sm" variant="ghost" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={folder ? `New wireframe in ${item.name}` : `New subpage of ${item.name}`} onClick={actions.addPage}>
        <FilePlus className="size-3.5" />
      </Button>
      <div className="relative">
        <Button size="sm" variant="ghost" aria-label={`More actions for ${item.name}`} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <MoreHorizontal className="size-4" />
        </Button>
        {menu && (
          <div className="absolute top-9 right-0 z-20 w-56 rounded-lg border border-line bg-white p-1 shadow-lg" role="menu" onMouseLeave={() => setMenu(false)}>
            {(
              [
                { icon: <FilePlus className="size-3.5" />, label: folder ? 'New wireframe inside' : 'New subpage', fn: actions.addPage },
                { icon: <FolderPlus className="size-3.5" />, label: 'New folder inside', fn: actions.addFolder },
                { icon: <Pencil className="size-3.5" />, label: 'Rename', fn: actions.rename },
                { icon: <Copy className="size-3.5" />, label: 'Duplicate', fn: actions.duplicate },
                { icon: <Link2 className="size-3.5" />, label: folder ? 'Link to a sitemap…' : link ? 'Change sitemap link…' : 'Link to a sitemap page…', fn: actions.link },
                { icon: <FolderInput className="size-3.5" />, label: 'Move to…', fn: actions.move },
                { icon: <Trash2 className="size-3.5" />, label: 'Delete', fn: actions.remove, danger: true },
              ] as { icon: ReactNode; label: string; fn?: () => void; danger?: boolean }[]
            )
              .filter((x) => x.fn)
              .map(({ icon, label, fn, danger }) => (
                <button
                  key={label}
                  role="menuitem"
                  onClick={() => {
                    setMenu(false)
                    fn!()
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper ${danger ? 'text-red-600' : 'text-ink'}`}
                >
                  {icon}
                  {label}
                </button>
              ))}
          </div>
        )}
      </div>
    </li>
  )
}

/* -------------------------------------------------------------- dialogs */

function MoveDialog({ item, items, onClose, onMove }: { item: TreeItem; items: TreeItem[]; onClose: () => void; onMove: (parent: number | null) => void }) {
  const targets = moveTargets(items, item.id)
  const [to, setTo] = useState(String(item.parent_id ?? ''))
  return (
    <Modal
      title={`Move “${item.name}”`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onMove(to ? Number(to) : null)} disabled={to === String(item.parent_id ?? '')}>
            Move here
          </Button>
        </>
      }
    >
      <Field label="Move into" hint={isFolder(item) ? 'Folders can go inside other folders.' : 'Inside a folder, or under another wireframe as a subpage.'}>
        {(id) => (
          <Select
            id={id}
            value={to}
            onChange={setTo}
            options={targets.map((t) => ({ value: t.id === null ? '' : String(t.id), label: `${' '.repeat(t.depth)}${t.label}` }))}
          />
        )}
      </Field>
      <p className="text-xs text-ink-faint">It goes to the end of that folder, with everything inside it. You can also drag rows in the list.</p>
    </Modal>
  )
}

function LinkDialog({
  item,
  sitemaps,
  current,
  onClose,
  onSaveFolder,
  onSavePage,
}: {
  item: TreeItem
  sitemaps: SitemapDoc[]
  current: SitemapLink[]
  onClose: () => void
  onSaveFolder: (sitemapId: number | null) => void
  onSavePage: (sitemapId: number | null, pageId: string | null) => void
}) {
  const folder = isFolder(item)
  const initial = folder ? (item.data?.sitemapId as number | undefined) : current[0]?.sitemapId
  const [sitemapId, setSitemapId] = useState(initial ? String(initial) : sitemaps.length === 1 ? String(sitemaps[0].id) : '')
  const sitemap = sitemaps.find((s) => String(s.id) === sitemapId)
  const pages = sitemap ? flatten(normalizeSitemap(sitemap.data).root, true) : []
  const [pageId, setPageId] = useState(current[0]?.pageId ?? '')
  const page = pages.find((p) => p.node.id === pageId)
  const takenBy = page?.node.wireframeId && page.node.wireframeId !== item.id ? page.node.wireframeId : null

  if (!sitemaps.length)
    return (
      <Modal title="Link to a sitemap" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
        <p className="text-sm text-ink-soft">
          This project has no sitemaps yet. Plan the pages in the{' '}
          <Link to="/tools/sitemap" className="font-medium text-accent hover:underline">
            Sitemap Planner
          </Link>{' '}
          first.
        </p>
      </Modal>
    )

  return (
    <Modal
      title={folder ? `Link “${item.name}” to a sitemap` : `Link “${item.name}” to a sitemap page`}
      onClose={onClose}
      footer={
        <>
          {(folder ? initial : current.length > 0) && (
            <Button variant="danger" className="mr-auto" onClick={() => (folder ? onSaveFolder(null) : onSavePage(null, null))}>
              Unlink
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!sitemap || (!folder && !page)}
            onClick={() => (folder ? onSaveFolder(Number(sitemapId)) : onSavePage(Number(sitemapId), pageId))}
            data-testid="save-link"
          >
            Link
          </Button>
        </>
      }
    >
      <Field label="Sitemap">
        {(id) => (
          <Select
            id={id}
            value={sitemapId}
            onChange={(v) => {
              setSitemapId(v)
              setPageId('')
            }}
            options={[{ value: '', label: 'Choose a sitemap…' }, ...sitemaps.map((s) => ({ value: String(s.id), label: s.name }))]}
          />
        )}
      </Field>
      {!folder && sitemap && (
        <Field label="Page" hint="The sitemap page this wireframe shows. The page is marked Wireframed and links back here.">
          {(id) => (
            <Select
              id={id}
              value={pageId}
              onChange={setPageId}
              options={[
                { value: '', label: 'Choose a page…' },
                ...pages.map((p) => ({ value: p.node.id, label: `${' '.repeat(p.depth)}${p.node.title || 'Untitled page'}  ${p.path}${p.node.wireframeId && p.node.wireframeId !== item.id ? '  (linked to another wireframe)' : ''}` })),
              ]}
            />
          )}
        </Field>
      )}
      {takenBy && <Notice tone="warning">This page is already linked to another wireframe. Linking replaces that link.</Notice>}
      {folder && <p className="text-xs text-ink-faint">Marks this folder as the home of that sitemap's wireframes. “Build from sitemap” fills it.</p>}
    </Modal>
  )
}

function ImportDialog({ sitemaps, items, onClose, onImport }: { sitemaps: SitemapDoc[]; items: TreeItem[]; onClose: () => void; onImport: (s: SitemapDoc) => void }) {
  const [id, setId] = useState(String(sitemaps[0]?.id ?? ''))
  const sitemap = sitemaps.find((s) => String(s.id) === id)
  const wireframes = new Set(items.filter((i) => !isFolder(i)).map((i) => i.id))
  const steps = sitemap ? planImport(sitemap.data, wireframes) : []
  const reused = steps.filter((s) => s.wireframeId !== null).length
  const existingFolder = sitemap && items.find((i) => isFolder(i) && i.data?.sitemapId === sitemap.id)
  return (
    <Modal
      title="Build wireframes from a sitemap"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!sitemap} onClick={() => sitemap && onImport(sitemap)} data-testid="run-import">
            Build {steps.length} page{steps.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <Field label="Sitemap">{(fid) => <Select id={fid} value={id} onChange={setId} options={sitemaps.map((s) => ({ value: String(s.id), label: s.name }))} />}</Field>
      {sitemap && (
        <ul className="space-y-1 rounded-lg border border-line bg-paper/50 p-2 text-sm text-ink-soft">
          <li>
            {existingFolder ? 'Uses' : 'Creates'} the folder <strong className="text-ink">“{existingFolder ? existingFolder.name : sitemap.name}”</strong>
          </li>
          <li>
            {steps.length - reused} new wireframe{steps.length - reused === 1 ? '' : 's'}, one per page, nested like the sitemap
          </li>
          {reused > 0 && <li>{reused} already-linked wireframe{reused === 1 ? '' : 's'} moved into place (not duplicated)</li>}
          <li>Every page gets linked to its wireframe</li>
        </ul>
      )}
      <p className="text-xs text-ink-faint">Safe to run again after adding pages: existing links are reused. Close the sitemap in other tabs first, so it doesn't overwrite the new links.</p>
    </Modal>
  )
}

/** Editor header: where this wireframe sits (folders/parent pages) and its sitemap page. */
export function TreeContext({ id }: { id: number }) {
  const { items, links } = useWireframeTree()
  const path = ancestors(items, id)
  const link = links.get(id)?.[0]
  if (!path.length && !link) return null
  return (
    <nav aria-label="Location" className="flex min-w-0 shrink items-center gap-1 text-xs text-ink-faint" data-testid="wireframe-location">
      {path.map((a) => (
        <span key={a.id} className="flex min-w-0 items-center gap-1">
          <Link to={isFolder(a) ? '/tools/wireframes' : `/tools/wireframes/${a.id}`} className="max-w-32 truncate hover:text-ink hover:underline">
            {a.name}
          </Link>
          <ChevronRight className="size-3 shrink-0" aria-hidden />
        </span>
      ))}
      {link && (
        <Link
          to={`/tools/sitemap/${link.sitemapId}`}
          className="order-last ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700 hover:bg-violet-100"
          title={`Linked to “${link.title}” in the sitemap “${link.sitemapName}”`}
        >
          <Network className="size-3" aria-hidden /> <code className="font-mono">{link.path}</code>
        </Link>
      )}
    </nav>
  )
}
