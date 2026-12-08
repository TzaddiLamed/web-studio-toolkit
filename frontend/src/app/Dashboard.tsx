import { ArrowRight, CircleAlert, CircleCheck, Loader2, Pin } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { DropZone } from '../components/DropZone'
import { ToolIcon } from '../components/ToolPage'
import { Button, Panel } from '../components/ui'
import { cn } from '../lib/cn'
import { fileKind, type PickedFile } from '../lib/files'
import { timeAgo } from '../lib/format'
import { activityLink, describeActivity, useActivity, type JobActivity } from '../lib/activity'
import { useAllPresets, useJobs } from '../lib/hooks'
import { useAppStore } from '../lib/store'
import { CATEGORIES, getTool, suggestTools, toolPath, toolsByCategory } from '../tools/registry'

export function Dashboard() {
  const navigate = useNavigate()
  const setPending = useAppStore((s) => s.setPendingFiles)
  const [dropped, setDropped] = useState<PickedFile[] | null>(null)
  const { data: presets = [] } = useAllPresets()
  // running now (this session) + finished ones from the project's history (kept across restarts)
  const running = (useJobs(10).data ?? []).filter((j) => j.status === 'running' || j.status === 'queued')
  const finished = (useActivity('job', 6).data?.pages[0]?.items ?? []) as JobActivity[]
  const jobCount = running.length + finished.length
  const pinned = presets.filter((p) => p.pinned)
  const suggestions = dropped ? suggestTools([...new Set(dropped.map((f) => fileKind(f.file.name)))]) : []

  function openWith(path: string) {
    setPending(dropped)
    navigate(path)
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 p-6">
      <section className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">What are we working on?</h1>
          <p className="text-sm text-ink-soft">Drop files to see which tools can handle them, or pick a tool below.</p>
        </div>
        <DropZone
          testId="dashboard-drop"
          accept=""
          onFiles={setDropped}
          title="Drop anything here: images, folders, logos, fonts…"
          hint="Nothing is uploaded until you pick a tool."
        />
        {dropped && (
          <Panel title={`${dropped.length} file${dropped.length === 1 ? '' : 's'} ready, choose a tool`} actions={<Button size="sm" variant="ghost" onClick={() => setDropped(null)}>Clear</Button>}>
            {suggestions.length ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="suggestions">
                {suggestions.map((t) => (
                  <button key={t.id} onClick={() => openWith(toolPath(t))} className="flex items-center gap-3 rounded-lg border border-line p-3 text-left hover:border-line-strong hover:bg-paper">
                    <ToolIcon tool={t} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.name}</span>
                    </span>
                    <ArrowRight className="size-4 text-ink-faint" aria-hidden />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">No tool handles this mix of files. Try dropping one kind at a time (e.g. only images, only fonts).</p>
            )}
          </Panel>
        )}
      </section>

      {(pinned.length > 0 || jobCount > 0) && (
        <section className="grid gap-5 md:grid-cols-2">
          {pinned.length > 0 && (
            <Panel title="Pinned presets">
              <ul className="space-y-1">
                {pinned.map((p) => {
                  const t = getTool(p.tool.split(':')[0])
                  if (!t) return null
                  return (
                    <li key={p.id}>
                      <Link to={`${toolPath(t)}?preset=${p.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-paper">
                        <Pin className="size-3.5 text-ink-faint" aria-hidden />
                        <span className="flex-1">{p.name}</span>
                        <span className="text-xs text-ink-faint">{t.name}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          )}
          {jobCount > 0 && (
            <Panel
              title="Recent jobs"
              actions={
                <Link to="/activity" className="text-xs font-medium text-accent hover:underline">
                  All activity →
                </Link>
              }
            >
              <ul className="space-y-1">
                {running.map((j) => (
                  <li key={j.id}>
                    <Link to={`/tools/${j.tool}?job=${j.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-paper">
                      <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
                      <span className="flex-1">
                        {getTool(j.tool)?.name ?? j.tool} · {j.total} file{j.total === 1 ? '' : 's'}
                      </span>
                      <span className="text-xs text-ink-faint">running</span>
                    </Link>
                  </li>
                ))}
                {finished.slice(0, 6 - running.length).map((j) => {
                  const row = (
                    <>
                      {j.action === 'done' && !j.failed ? <CircleCheck className="size-4 text-emerald-500" aria-hidden /> : <CircleAlert className="size-4 text-red-500" aria-hidden />}
                      <span className="flex-1">{describeActivity(j).title}</span>
                      <span className="text-xs text-ink-faint">{timeAgo(Date.parse(j.at) / 1000)}</span>
                    </>
                  )
                  const to = activityLink(j)
                  return (
                    <li key={j.id}>
                      {to ? (
                        <Link to={to} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-paper">
                          {row}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-ink-soft" title="The result files have been cleaned up">
                          {row}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Panel>
          )}
        </section>
      )}

      {CATEGORIES.map((cat) => (
        <section key={cat.id} className="space-y-3">
          <h2 className="text-xs font-semibold tracking-wide text-ink-faint uppercase">{cat.label}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {toolsByCategory(cat.id).map((t) => (
              <Link
                key={t.id}
                to={toolPath(t)}
                className={cn(
                  'group flex gap-3 rounded-xl border border-line bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md',
                  t.status !== 'ready' && 'opacity-60 hover:translate-y-0 hover:shadow-xs',
                )}
              >
                <ToolIcon tool={t} />
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {t.name}
                    {t.status !== 'ready' && <span className="rounded-full bg-paper px-1.5 py-0.5 text-[10px] font-medium text-ink-faint ring-1 ring-line">Phase {t.phase}</span>}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{t.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
