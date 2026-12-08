import { Archive, CircleAlert, CircleCheck, Download, FilePen, History, Loader2, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Notice, Segmented } from '../components/ui'
import { ACTIVITY_FILTERS, activityLink, describeActivity, groupByDay, useActivity, type ActivityItem, type ActivityKind } from '../lib/activity'
import { useProjects } from '../lib/hooks'
import { useAppStore } from '../lib/store'
import { getTool } from '../tools/registry'

const ICONS: Record<Exclude<ActivityKind, 'job'>, { icon: LucideIcon; color: string }> = {
  document: { icon: FilePen, color: 'text-violet-600 bg-violet-50' },
  export: { icon: Download, color: 'text-sky-600 bg-sky-50' },
  preset: { icon: SlidersHorizontal, color: 'text-amber-600 bg-amber-50' },
  project: { icon: Archive, color: 'text-slate-600 bg-slate-100' },
}

/** The active project's log: every finished job and action, newest first, grouped by day. */
export function ActivityPage() {
  const projectId = useAppStore((s) => s.projectId)
  const { data: projects = [] } = useProjects()
  const projectName = projects.find((p) => p.id === projectId)?.name
  const [kind, setKind] = useState<'all' | ActivityKind>('all')
  const log = useActivity(kind)
  const items = log.data?.pages.flatMap((p) => p.items) ?? []
  const retention = log.data?.pages[0]?.retention_hours ?? 24

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6">
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-ink text-white">
          <History className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Activity</h1>
          <p className="text-sm text-ink-soft">
            Everything done in <strong className="text-ink">{projectName ?? 'No project'}</strong>, newest first. Switch projects at the top left.
          </p>
        </div>
      </header>

      <Segmented value={kind} onChange={setKind} options={ACTIVITY_FILTERS.map((f) => ({ value: f.value, label: f.label }))} />

      {log.isError && <Notice tone="error">Couldn't load the activity. {(log.error as Error).message}</Notice>}
      {log.isLoading && (
        <div className="grid h-32 place-items-center text-ink-faint">
          <Loader2 className="size-5 animate-spin" aria-label="Loading activity" />
        </div>
      )}
      {!log.isLoading && items.length === 0 && (
        <div className="rounded-xl border-2 border-dashed border-line-strong bg-white/60 p-10 text-center text-sm text-ink-soft" data-testid="activity-empty">
          {kind === 'all' ? 'Nothing here yet. Jobs you run and changes you make in this project will show up here.' : 'Nothing of this kind yet.'}
        </div>
      )}

      <div className="space-y-6" data-testid="activity-log">
        {groupByDay(items).map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h2 className="mb-2 text-xs font-semibold tracking-wide text-ink-faint uppercase">{g.label}</h2>
            <ol className="divide-y divide-line rounded-xl border border-line bg-white shadow-xs">
              {g.items.map((it) => (
                <Row key={it.id} item={it} retention={retention} />
              ))}
            </ol>
          </section>
        ))}
      </div>

      {log.hasNextPage && (
        <div className="text-center">
          <Button onClick={() => log.fetchNextPage()} loading={log.isFetchingNextPage}>
            Show older
          </Button>
        </div>
      )}
      <p className="text-center text-xs text-ink-faint">Job results (the files) are kept for {retention} hours; the log keeps the entry after that.</p>
    </div>
  )
}

function Row({ item, retention }: { item: ActivityItem; retention: number }) {
  const { title, note } = describeActivity(item)
  const to = activityLink(item)
  const at = new Date(item.at)
  const job = item.kind === 'job'
  const ok = job && item.action === 'done' && item.failed === 0
  const Icon = job ? (ok ? CircleCheck : CircleAlert) : ICONS[item.kind].icon
  const color = job ? (ok ? 'text-emerald-600 bg-emerald-50' : 'text-red-600 bg-red-50') : ICONS[item.kind].color
  const tool = job ? getTool(item.tool) : null
  const ToolIcon = tool?.icon

  return (
    <li className="flex items-center gap-3 px-4 py-2.5" data-testid="activity-row" data-kind={item.kind}>
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${color}`}>
        {ToolIcon ? <ToolIcon className="size-4" style={{ color: tool?.accent }} aria-hidden /> : <Icon className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ink">{title}</p>
        <p className="text-xs text-ink-faint">
          <time dateTime={item.at} title={at.toLocaleString()}>
            {at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          </time>
          {note && <> · {note}</>}
          {job && !item.files_available && <> · files removed after {retention} h</>}
        </p>
      </div>
      {to && (
        <Link to={to} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-accent/5">
          {job ? 'Open results' : 'Open'}
        </Link>
      )}
    </li>
  )
}
