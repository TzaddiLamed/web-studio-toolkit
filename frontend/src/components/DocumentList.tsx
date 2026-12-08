import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDocumentActions, useDocumentList, type DocKind, type DocSummary } from '../lib/documents'
import { useProjects } from '../lib/hooks'
import { confirmDialog, nameError, promptDialog } from '../lib/dialogs'
import { useAppStore } from '../lib/store'
import { toast, toastError } from '../lib/toast'
import type { ToolDef } from '../tools/registry'
import { ToolPage } from './ToolPage'
import { Button, Notice } from './ui'

/**
 * Landing page of a document tool: the active project's documents as cards,
 * plus "New". Each tool supplies how a new document starts and how a card
 * preview looks.
 */
export function DocumentList({
  tool,
  kind,
  noun,
  newName,
  newData,
  renderPreview,
  emptyHint,
}: {
  tool: ToolDef
  kind: DocKind
  noun: string // "style guide"
  newName: string
  newData: () => unknown
  renderPreview: (doc: DocSummary) => ReactNode
  emptyHint: ReactNode
}) {
  const navigate = useNavigate()
  const { data: docs, isLoading } = useDocumentList(kind)
  const { create, rename, duplicate, remove } = useDocumentActions(kind)
  const projectId = useAppStore((s) => s.projectId)
  const { data: projects = [] } = useProjects()
  const projectName = projects.find((p) => p.id === projectId)?.name

  async function onCreate() {
    try {
      const doc = await create.mutateAsync({ name: newName, data: newData() })
      navigate(`/tools/${tool.id}/${doc.id}`)
    } catch (e) {
      toastError(`Couldn't create the ${noun}`, e)
    }
  }

  return (
    <ToolPage
      tool={tool}
      headerExtra={
        <Button variant="primary" onClick={onCreate} loading={create.isPending} data-testid="new-document">
          <Plus className="size-4" aria-hidden /> New {noun}
        </Button>
      }
      main={
        <>
          <p className="text-sm text-ink-soft">
            {projectName ? (
              <>
                Showing {noun}s in <strong className="text-ink">{projectName}</strong>. Switch projects at the top left.
              </>
            ) : (
              <>Showing {noun}s that aren't in a project. Pick a project at the top left to organise work by client.</>
            )}
          </p>
          {create.error && <Notice tone="error">{(create.error as Error).message}</Notice>}
          {!isLoading && docs?.length === 0 && (
            <div className="rounded-xl border-2 border-dashed border-line-strong bg-white/60 p-10 text-center">
              <p className="text-base font-medium text-ink">No {noun}s yet</p>
              <div className="mx-auto mt-1 max-w-md text-sm text-ink-soft">{emptyHint}</div>
              <Button variant="primary" className="mt-5" onClick={onCreate} loading={create.isPending}>
                <Plus className="size-4" aria-hidden /> Create your first {noun}
              </Button>
            </div>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="document-list">
            {docs?.map((d) => (
              <DocCard
                key={d.id}
                doc={d}
                to={`/tools/${tool.id}/${d.id}`}
                preview={renderPreview(d)}
                onRename={(name) => rename.mutate({ id: d.id, name }, { onSuccess: () => toast.success(`Renamed to “${name}”`), onError: (e) => toastError(`Couldn't rename “${d.name}”`, e) })}
                onDuplicate={() => duplicate.mutate(d.id, { onSuccess: (c) => toast.success(`Duplicated as “${c.name}”`), onError: (e) => toastError(`Couldn't duplicate “${d.name}”`, e) })}
                onDelete={async () => {
                  const ok = await confirmDialog({ title: `Delete “${d.name}”?`, message: `This ${noun} will be deleted for good. This can't be undone.`, confirmLabel: `Delete ${noun}`, danger: true })
                  if (ok) remove.mutate(d.id, { onSuccess: () => toast.success(`Deleted “${d.name}”`), onError: (e) => toastError(`Couldn't delete “${d.name}”`, e) })
                }}
              />
            ))}
          </ul>
        </>
      }
    />
  )
}

function DocCard({ doc, to, preview, onRename, onDuplicate, onDelete }: { doc: DocSummary; to: string; preview: ReactNode; onRename: (n: string) => void; onDuplicate: () => void; onDelete: () => void | Promise<void> }) {
  const [menu, setMenu] = useState(false)
  const updated = new Date(doc.updated_at.endsWith('Z') || doc.updated_at.includes('+') ? doc.updated_at : doc.updated_at + 'Z')
  return (
    <li className="group relative overflow-hidden rounded-xl border border-line bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <Link to={to} className="block focus-visible:outline-2 focus-visible:outline-accent">
        <div className="h-36 overflow-hidden border-b border-line bg-paper">{preview}</div>
        <div className="px-4 py-3">
          <p className="truncate text-sm font-semibold text-ink">{doc.name}</p>
          <p className="text-xs text-ink-faint">Edited {updated.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>
        </div>
      </Link>
      <div className="absolute right-2 bottom-2.5">
        <Button size="sm" variant="ghost" aria-label={`More actions for ${doc.name}`} onClick={() => setMenu((m) => !m)}>
          <MoreHorizontal className="size-4" />
        </Button>
        {menu && (
          <div className="absolute right-0 bottom-9 z-10 w-40 rounded-lg border border-line bg-white p-1 shadow-lg" onMouseLeave={() => setMenu(false)}>
            <MenuItem
              icon={<Pencil className="size-3.5" />}
              onClick={async () => {
                setMenu(false)
                const n = await promptDialog({ title: 'Rename', label: 'Name', defaultValue: doc.name, confirmLabel: 'Rename', maxLength: 200, validate: (v) => nameError(v, 200) })
                if (n && n !== doc.name) onRename(n)
              }}
            >
              Rename
            </MenuItem>
            <MenuItem
              icon={<Copy className="size-3.5" />}
              onClick={() => {
                setMenu(false)
                onDuplicate()
              }}
            >
              Duplicate
            </MenuItem>
            <MenuItem
              icon={<Trash2 className="size-3.5" />}
              danger
              onClick={() => {
                setMenu(false)
                onDelete()
              }}
            >
              Delete
            </MenuItem>
          </div>
        )}
      </div>
    </li>
  )
}

function MenuItem({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-paper ${danger ? 'text-red-600' : 'text-ink'}`}>
      {icon}
      {children}
    </button>
  )
}
