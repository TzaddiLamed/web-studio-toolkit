import { Archive, ArchiveRestore, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Modal } from '../components/Modal'
import { Button, TextInput } from '../components/ui'
import { confirmDialog, promptDialog } from '../lib/dialogs'
import { deleteWarning, NEW_PROJECT_PROMPT, projectUsage, useAllProjects, useProjectActions } from '../lib/projects'
import { toast, toastError } from '../lib/toast'
import { useAppStore } from '../lib/store'
import type { Project } from '../lib/types'

/**
 * "Manage projects" dialog (opened from the project picker): rename, archive
 * (hide from the picker, keep the work), restore, and delete for good.
 */
export function ProjectManager() {
  const open = useAppStore((s) => s.projectsOpen)
  const setOpen = useAppStore((s) => s.setProjectsOpen)
  if (!open) return null
  return (
    <Modal title="Manage projects" size="lg" onClose={() => setOpen(false)}>
      <ProjectManagerBody />
    </Modal>
  )
}

export function ProjectManagerBody() {
  const projectId = useAppStore((s) => s.projectId)
  const { data: projects, isLoading } = useAllProjects()
  const { update, remove, create } = useProjectActions()
  const active = (projects ?? []).filter((p) => !p.archived)
  const archived = (projects ?? []).filter((p) => p.archived)

  const actions = {
    rename: (p: Project, name: string) =>
      update.mutate({ id: p.id, name }, { onSuccess: () => toast.success(`Renamed to “${name}”`), onError: (e) => toastError(`Couldn't rename “${p.name}”`, e) }),
    archive: (p: Project) =>
      update.mutate(
        { id: p.id, archived: true },
        {
          onSuccess: () =>
            toast.success(`Archived “${p.name}”`, {
              description: 'Hidden from the project picker. Its documents and jobs are kept.',
              action: { label: 'Undo', onClick: () => update.mutate({ id: p.id, archived: false }) },
            }),
          onError: (e) => toastError(`Couldn't archive “${p.name}”`, e),
        },
      ),
    restore: (p: Project) =>
      update.mutate({ id: p.id, archived: false }, { onSuccess: () => toast.success(`Restored “${p.name}”`, { description: 'It’s back in the project picker.' }), onError: (e) => toastError(`Couldn't restore “${p.name}”`, e) }),
    remove: async (p: Project) => {
      const ok = await confirmDialog({ title: `Delete “${p.name}”?`, message: deleteWarning(p), confirmLabel: 'Delete project', danger: true })
      if (ok) remove.mutate(p.id, { onSuccess: () => toast.success(`Deleted “${p.name}”`), onError: (e) => toastError(`Couldn't delete “${p.name}”`, e) })
    },
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-ink-faint">
        <strong className="font-medium text-ink-soft">Archive</strong> hides a project from the picker but keeps its documents and jobs; restore it any time.{' '}
        <strong className="font-medium text-ink-soft">Delete</strong> removes it and its work for good.
      </p>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="text-xs font-medium text-ink-soft">Projects ({active.length})</h3>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const name = await promptDialog(NEW_PROJECT_PROMPT)
              if (name) create.mutate(name, { onSuccess: () => toast.success(`Project “${name}” created`), onError: (e) => toastError("Couldn't create the project", e) })
            }}
          >
            <Plus className="size-3.5" aria-hidden /> New project
          </Button>
        </div>
        {isLoading ? (
          <p className="text-xs text-ink-faint">Loading…</p>
        ) : active.length === 0 ? (
          <p className="text-xs text-ink-faint">No projects yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line" data-testid="active-projects">
            {active.map((p) => (
              <ProjectRow key={p.id} project={p} current={p.id === projectId} actions={actions} />
            ))}
          </ul>
        )}
      </div>

      {archived.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-xs font-medium text-ink-soft">Archived ({archived.length})</h3>
          <ul className="divide-y divide-line rounded-lg border border-line bg-paper/50" data-testid="archived-projects">
            {archived.map((p) => (
              <ProjectRow key={p.id} project={p} current={false} actions={actions} />
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

interface RowActions {
  rename: (p: Project, name: string) => void
  archive: (p: Project) => void
  restore: (p: Project) => void
  remove: (p: Project) => void
}

function ProjectRow({ project: p, current, actions }: { project: Project; current: boolean; actions: RowActions }) {
  const [draft, setDraft] = useState<string | null>(null)
  const save = () => {
    const name = draft?.trim()
    if (name && name !== p.name) actions.rename(p, name)
    setDraft(null)
  }
  return (
    <li className="flex items-center gap-2 px-3 py-2" data-testid="project-row">
      <div className="min-w-0 flex-1">
        {draft !== null ? (
          <TextInput
            autoFocus
            aria-label={`New name for ${p.name}`}
            value={draft}
            maxLength={120}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') {
                e.stopPropagation()
                setDraft(null)
              }
            }}
            onBlur={save}
          />
        ) : (
          <>
            <p className="truncate text-sm font-medium text-ink">
              {p.name}
              {current && <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">Current</span>}
            </p>
            <p className="text-xs text-ink-faint">{projectUsage(p)}</p>
          </>
        )}
      </div>
      {draft !== null ? (
        <Button size="sm" variant="ghost" aria-label="Save name" onMouseDown={(e) => e.preventDefault()} onClick={save}>
          <Check className="size-3.5" />
        </Button>
      ) : (
        <>
          <Button size="sm" variant="ghost" aria-label={`Rename ${p.name}`} onClick={() => setDraft(p.name)}>
            <Pencil className="size-3.5" />
          </Button>
          {p.archived ? (
            <Button size="sm" onClick={() => actions.restore(p)} aria-label={`Restore ${p.name}`}>
              <ArchiveRestore className="size-3.5" aria-hidden /> Restore
            </Button>
          ) : (
            <Button size="sm" onClick={() => actions.archive(p)} aria-label={`Archive ${p.name}`}>
              <Archive className="size-3.5" aria-hidden /> Archive
            </Button>
          )}
          <Button size="sm" variant="danger" onClick={() => actions.remove(p)} aria-label={`Delete ${p.name}`}>
            <Trash2 className="size-3.5" aria-hidden /> Delete
          </Button>
        </>
      )}
    </li>
  )
}
