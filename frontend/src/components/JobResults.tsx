import { CircleAlert, CircleCheck, Download, Eye, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { downloadFile, jobFileUrl } from '../lib/api'
import { formatBytes, formatLabel, savedPercent } from '../lib/format'
import type { FileJobResult, Job } from '../lib/types'
import { BeforeAfter } from './BeforeAfter'
import { cn } from '../lib/cn'
import { Button, Notice, Panel, ProgressBar } from './ui'

const outputUrl = jobFileUrl

/** Progress bar while a job runs; shown by every job-based tool. */
export function JobProgress({ job }: { job: Job<unknown> }) {
  if (job.status === 'error') return <Notice tone="error">The job failed: {job.error}</Notice>
  if (job.status === 'done') return null
  return <ProgressBar value={job.completed} max={job.total || 1} label={job.status === 'queued' ? 'Starting…' : 'Processing'} />
}

/**
 * Results table for tools that produce one output file per input
 * (Batch Optimizer, Watermark): sizes, savings, warnings, compare + download.
 */
export function FileJobResults({ job, showSavings = true }: { job: Job<FileJobResult>; showSavings?: boolean }) {
  const [compare, setCompare] = useState<FileJobResult | null>(null)
  const ok = job.results.filter((r) => r.status === 'ok')
  const before = ok.reduce((n, r) => n + (r.input_bytes ?? 0), 0)
  const after = ok.reduce((n, r) => n + r.output_bytes, 0)
  const pct = savedPercent(before, after)

  return (
    <Panel
      title="Results"
      actions={
        job.download_url && (
          <Button variant="primary" size="sm" onClick={() => downloadFile(job.download_url!)} data-testid="download-zip">
            <Download className="size-3.5" aria-hidden /> Download all (ZIP)
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <JobProgress job={job} />
        {job.results.length > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="job-summary">
            <span>
              <strong>{job.succeeded}</strong> done
            </span>
            {job.failed > 0 && (
              <span className="text-red-600">
                <strong>{job.failed}</strong> failed
              </span>
            )}
            {showSavings && ok.length > 0 && (
              <span>
                {formatBytes(before)} → <strong>{formatBytes(after)}</strong>{' '}
                <span className={cn('font-semibold', pct >= 0 ? 'text-emerald-600' : 'text-amber-600')}>
                  ({pct >= 0 ? `−${pct}` : `+${Math.abs(pct)}`}%)
                </span>
              </span>
            )}
          </div>
        )}

        {compare && compare.upload_id && (
          <div className="space-y-2 rounded-lg border border-line p-3">
            <div className="flex items-center justify-between">
              <p className="truncate text-sm font-medium">{compare.input_path}</p>
              <Button size="sm" variant="ghost" onClick={() => setCompare(null)} aria-label="Close comparison">
                <X className="size-4" />
              </Button>
            </div>
            <BeforeAfter before={`/api/uploads/${compare.upload_id}/preview/${compare.index}?size=1600`} after={outputUrl(job.id, compare.output_path)} />
          </div>
        )}

        {job.results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-faint">
                  <th className="py-2 pr-2 font-medium">File</th>
                  <th className="px-2 py-2 font-medium">Output</th>
                  <th className="px-2 py-2 text-right font-medium">Size</th>
                  {showSavings && <th className="px-2 py-2 text-right font-medium">Saved</th>}
                  <th className="py-2 pl-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {job.results.map((r) => (
                  <tr key={r.index} className="align-top">
                    <td className="max-w-64 py-2 pr-2">
                      <div className="flex items-start gap-1.5">
                        {r.status === 'ok' ? (
                          r.warnings?.length ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-label="Warning" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-label="OK" />
                        ) : (
                          <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-500" aria-label="Failed" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate" title={r.input_path}>
                            {r.input_path}
                          </p>
                          {r.status === 'error' && <p className="text-xs text-red-600">{r.error}</p>}
                          {r.warnings?.map((w) => (
                            <p key={w} className="text-xs text-amber-700">
                              {w}
                            </p>
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-ink-soft">
                      {r.status === 'ok' && (
                        <>
                          <p className="truncate">{r.output_path}</p>
                          <p className="text-xs text-ink-faint">
                            {formatLabel(r.format)} · {r.width}×{r.height}
                            {r.quality ? ` · q${r.quality}` : ''}
                          </p>
                          {r.transparent !== undefined && (
                            <p className={r.transparent > 0 ? 'text-xs text-emerald-700' : 'text-xs text-ink-faint'}>
                              {r.transparent > 0 ? '✓ Transparent background' : 'Solid background (nothing transparent)'}
                            </p>
                          )}
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                      {r.status === 'ok' && (
                        <>
                          {r.input_bytes ? <span className="text-ink-faint">{formatBytes(r.input_bytes)} →</span> : null} {formatBytes(r.output_bytes)}
                        </>
                      )}
                    </td>
                    {showSavings && (
                      <td className="px-2 py-2 text-right tabular-nums">
                        {r.status === 'ok' && r.input_bytes != null && (
                          <span className={savedPercent(r.input_bytes, r.output_bytes) >= 0 ? 'text-emerald-600' : 'text-amber-600'}>
                            {savedPercent(r.input_bytes, r.output_bytes)}%
                          </span>
                        )}
                      </td>
                    )}
                    <td className="whitespace-nowrap py-2 pl-2 text-right">
                      {r.status === 'ok' && (
                        <>
                          {r.upload_id && (
                            <Button size="sm" variant="ghost" title="Compare before/after" aria-label={`Compare ${r.input_path} before and after`} onClick={() => setCompare(r)}>
                              <Eye className="size-3.5" />
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" title="Download this file" aria-label={`Download ${r.output_path}`} onClick={() => downloadFile(outputUrl(job.id, r.output_path, true))}>
                            <Download className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  )
}
