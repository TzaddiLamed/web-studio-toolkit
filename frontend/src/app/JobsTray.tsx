import { CircleAlert, CircleCheck, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '../lib/format'
import { useJobs } from '../lib/hooks'
import { getTool } from '../tools/registry'

/**
 * Bottom of the sidebar: jobs run in THIS SESSION (since the app started) in
 * the current project. Click one to reopen it. Everything older is in Activity.
 */
export function JobsTray() {
  const [open, setOpen] = useState(false)
  const { data: jobs = [] } = useJobs(10)
  const running = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length

  return (
    <div className="border-t border-line p-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-white/70" aria-expanded={open}>
        {running ? <Loader2 className="size-4 animate-spin text-accent" aria-hidden /> : <CircleCheck className="size-4" aria-hidden />}
        <span className="flex-1 text-left">
          Jobs <span className="text-ink-faint">· this session</span>
        </span>
        <span className="text-xs tabular-nums" data-testid="session-job-count">{running ? `${running} running` : jobs.length}</span>
      </button>
      {open && (
        <ul className="mt-1 max-h-64 space-y-0.5 overflow-y-auto">
          {jobs.length === 0 && <li className="px-2.5 py-1 text-xs text-ink-faint">No jobs for this project yet this session.</li>}
          {jobs.map((j) => {
            const tool = getTool(j.tool)
            return (
              <li key={j.id}>
                <Link to={`/tools/${j.tool}?job=${j.id}`} className="flex items-center gap-2 rounded-md px-2.5 py-1 text-xs hover:bg-white">
                  {j.status === 'error' || j.failed ? (
                    <CircleAlert className="size-3.5 shrink-0 text-red-500" aria-hidden />
                  ) : j.status === 'done' ? (
                    <CircleCheck className="size-3.5 shrink-0 text-emerald-500" aria-hidden />
                  ) : (
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-accent" aria-hidden />
                  )}
                  <span className="flex-1 truncate">
                    {tool?.name ?? j.tool} · {j.total} file{j.total === 1 ? '' : 's'}
                  </span>
                  <span className="text-ink-faint">{timeAgo(j.created_at)}</span>
                </Link>
              </li>
            )
          })}
          <li>
            <Link to="/activity" className="block rounded-md px-2.5 py-1 text-xs font-medium text-accent hover:bg-white">
              All activity for this project →
            </Link>
          </li>
        </ul>
      )}
    </div>
  )
}
