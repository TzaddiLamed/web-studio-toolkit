/**
 * The project's activity log (backend: routes/activity.py): finished jobs and
 * actions (documents, presets, project, exports) for the ACTIVE project,
 * newest first. Pure helpers (titles, day groups, links) are tested in
 * activity.test.ts; the page is app/ActivityPage.tsx.
 */
import { useInfiniteQuery } from '@tanstack/react-query'
import { getTool } from '../tools/registry'
import { api, postJson } from './api'
import { useAppStore } from './store'

export type ActivityKind = 'job' | 'document' | 'project' | 'preset' | 'export'

export interface JobActivity {
  id: string
  kind: 'job'
  action: 'done' | 'error'
  at: string
  tool: string
  job_id: string
  total: number
  succeeded: number
  failed: number
  /** Results are deleted after `retention_hours`; after that the entry stays, the files don't. */
  files_available: boolean
}

export interface ActionActivity {
  id: string
  kind: Exclude<ActivityKind, 'job'>
  action: string
  at: string
  title: string
  ref_kind: string | null
  ref_id: string | null
  detail: Record<string, unknown>
  /** Merged repeats, e.g. 12 autosaves within half an hour. */
  count: number
}

export type ActivityItem = JobActivity | ActionActivity

export interface ActivityPage {
  items: ActivityItem[]
  next_before: string | null
  retention_hours: number
}

export const ACTIVITY_FILTERS: { value: 'all' | ActivityKind; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'job', label: 'Jobs' },
  { value: 'document', label: 'Documents' },
  { value: 'export', label: 'Exports' },
  { value: 'preset', label: 'Presets' },
  { value: 'project', label: 'Project' },
]

export function useActivity(kind: 'all' | ActivityKind = 'all', pageSize = 50) {
  const projectId = useAppStore((s) => s.projectId)
  return useInfiniteQuery({
    queryKey: ['activity', projectId ?? 'none', kind],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams({ project: projectId === null ? 'none' : String(projectId), kind, limit: String(pageSize) })
      if (pageParam) q.set('before', pageParam)
      return api<ActivityPage>(`/api/activity?${q}`)
    },
    getNextPageParam: (last) => last.next_before,
    refetchInterval: 15_000, // stays current while you work in another tab
  })
}

/** Log something done in the browser (e.g. an export) in the active project. Never throws. */
export function logActivity(title: string, opts: { action?: string; ref_kind?: string; ref_id?: string | number; detail?: Record<string, unknown> } = {}) {
  void api('/api/activity', postJson({ kind: 'export', action: opts.action ?? 'exported', title, ref_kind: opts.ref_kind ?? null, ref_id: opts.ref_id == null ? null : String(opts.ref_id), detail: opts.detail ?? {} })).catch(() => {})
}

/* ------------------------------------------------------------ display */

const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`

/** "Batch Optimizer: 12 files done, 1 failed" etc. */
export function describeActivity(item: ActivityItem): { title: string; note?: string } {
  if (item.kind !== 'job') return { title: item.title, note: item.count > 1 ? `${item.count} ${item.action === 'edited' ? 'saves' : 'times'}` : undefined }
  const name = getTool(item.tool)?.name ?? item.tool
  if (item.action === 'error') return { title: `${name} failed` }
  if (item.total > 0 && item.succeeded === 0) return { title: `${name}: nothing could be processed`, note: `${item.failed} failed` }
  if (item.failed) return { title: `${name}: ${files(item.succeeded)} done, ${item.failed} failed` }
  return { title: `${name}: ${files(item.succeeded)} done` }
}

/** Where clicking an entry takes you, or null if there's nothing to open (anymore). */
export function activityLink(item: ActivityItem): string | null {
  if (item.kind === 'job') return item.files_available && item.action === 'done' ? `/tools/${item.tool}?job=${item.job_id}` : null
  if (item.kind === 'document' && item.ref_id && item.action !== 'deleted') {
    if (item.ref_kind === 'wireframe-folder') return '/tools/wireframes'
    const tool = item.ref_kind === 'wireframe' ? 'wireframes' : item.ref_kind
    return tool ? `/tools/${tool}/${item.ref_id}` : null
  }
  if (item.kind === 'preset' && item.ref_id && item.ref_kind && item.action !== 'deleted') return `/tools/${item.ref_kind}?preset=${item.ref_id}`
  return null
}

/** "Today", "Yesterday", or a date like "Mon 1 Dec" (+ year if not this year). */
export function dayLabel(at: Date, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((day(now) - day(at)) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
}

/** Consecutive day groups, keeping the (newest-first) order. */
export function groupByDay<T extends { at: string }>(items: T[], now = new Date()): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const it of items) {
    const label = dayLabel(new Date(it.at), now)
    const last = groups.at(-1)
    if (last?.label === label) last.items.push(it)
    else groups.push({ label, items: [it] })
  }
  return groups
}
