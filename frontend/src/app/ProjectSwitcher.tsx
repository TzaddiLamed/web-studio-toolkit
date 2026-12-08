import { Briefcase } from 'lucide-react'
import { promptDialog } from '../lib/dialogs'
import { useProjects } from '../lib/hooks'
import { NEW_PROJECT_PROMPT, useProjectActions } from '../lib/projects'
import { useAppStore } from '../lib/store'
import { toast, toastError } from '../lib/toast'

/**
 * Choose the active client/project. Jobs and documents are tagged with it.
 * Archived projects aren't listed; "Manage projects…" opens ProjectManager.
 */
export function ProjectSwitcher() {
  const { data: projects = [] } = useProjects()
  const projectId = useAppStore((s) => s.projectId)
  const setProjectId = useAppStore((s) => s.setProjectId)
  const setProjectsOpen = useAppStore((s) => s.setProjectsOpen)
  const { create } = useProjectActions()

  async function newProject() {
    const name = await promptDialog(NEW_PROJECT_PROMPT)
    if (!name) return
    create.mutate(name, {
      onSuccess: (p) => {
        setProjectId(p.id)
        toast.success(`Project “${p.name}” created`, { description: 'It’s now the active project.' })
      },
      onError: (e) => toastError("Couldn't create the project", e),
    })
  }

  const valid = projects.some((p) => p.id === projectId)
  return (
    <label className="flex items-center gap-2 text-sm">
      <Briefcase className="size-4 text-ink-faint" aria-hidden />
      <span className="sr-only">Project</span>
      <select
        aria-label="Project"
        className="h-8 max-w-48 rounded-lg border border-line bg-white px-2 text-sm text-ink focus:border-accent focus:outline-none"
        value={valid ? String(projectId) : ''}
        onChange={(e) => {
          // "+ New" and "Manage" are actions, not projects: the select snaps back to the current one
          if (e.target.value === '__new') return void newProject()
          if (e.target.value === '__manage') return setProjectsOpen(true)
          setProjectId(e.target.value ? Number(e.target.value) : null)
        }}
      >
        <option value="">No project</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
        <option value="__new">+ New project…</option>
        <option value="__manage">Manage projects…</option>
      </select>
    </label>
  )
}
