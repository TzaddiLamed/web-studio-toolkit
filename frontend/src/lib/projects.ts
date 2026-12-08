/**
 * Managing projects: archive / restore / rename / delete. Hooks plus pure text
 * helpers (tested in projects.test.ts). The picker itself is app/ProjectSwitcher.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, postJson } from './api'
import { nameError } from './dialogs'
import { useAppStore } from './store'
import type { Project } from './types'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "2 documents · 5 jobs" (or "Empty"). Presets are shared, so not listed. */
export function projectUsage(p: Pick<Project, 'documents' | 'jobs'>): string {
  const parts = [p.documents && plural(p.documents, 'document'), p.jobs && plural(p.jobs, 'job')].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Empty'
}

/** Confirmation text for deleting a project, naming exactly what goes with it. */
export function deleteWarning(p: Pick<Project, 'name' | 'documents' | 'jobs' | 'presets' | 'archived'>): string {
  const lines: string[] = []
  const lost = [p.documents && plural(p.documents, 'document') + ' (style guides, sitemaps, wireframes)', p.jobs && plural(p.jobs, 'job') + ' in its history'].filter(Boolean)
  lines.push(lost.length ? `This also deletes its ${lost.join(' and ')}.` : 'It has no documents or jobs.')
  if (p.presets) lines.push(`${plural(p.presets, 'preset')} will be kept (presets are shared by all projects).`)
  lines.push('', "This can't be undone." + (p.archived ? '' : ' To just hide it from the list, use Archive instead.'))
  return lines.join('\n')
}

/** The "new project" prompt, shared by the picker and the manager. */
export const NEW_PROJECT_PROMPT = {
  title: 'New project',
  label: 'Client or project name',
  placeholder: 'e.g. Acme Bakery',
  confirmLabel: 'Create project',
  maxLength: 120,
  validate: (v: string) => nameError(v, 120),
}

/** Every project, active and archived, with usage counts. */
export function useAllProjects(enabled = true) {
  return useQuery({ queryKey: ['projects', 'all'], queryFn: () => api<Project[]>('/api/projects?archived=all'), enabled })
}

export function useProjectActions() {
  const qc = useQueryClient()
  const leave = (id: number) => {
    // Never leave a hidden/deleted project as the active one.
    const { projectId, setProjectId } = useAppStore.getState()
    if (projectId === id) setProjectId(null)
  }
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['projects'] })
    qc.invalidateQueries({ queryKey: ['jobs'] })
    qc.invalidateQueries({ queryKey: ['documents'] })
  }
  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: number; name?: string; archived?: boolean }) => api<Project>(`/api/projects/${id}`, postJson(body, 'PATCH')),
    onSuccess: (p) => {
      if (p.archived) leave(p.id)
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api<void>(`/api/projects/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      leave(id)
      refresh()
    },
  })
  const create = useMutation({
    mutationFn: (name: string) => api<Project>('/api/projects', postJson({ name })),
    onSuccess: refresh,
  })
  return { update, remove, create }
}
