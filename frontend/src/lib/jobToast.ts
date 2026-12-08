/**
 * The toast shown when a job you're watching finishes: success, partial
 * failure, failure, or "finished with notes" (warnings such as "upscaled" or
 * "target size not reached"). Pure `describeJob` is unit-tested.
 */
import { getTool } from '../tools/registry'
import { downloadFile } from './api'
import { toast, type ToastTone } from './toast'
import type { Job, JobResultBase } from './types'

const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`

export function describeJob(job: Job<JobResultBase>, toolName: string): { tone: ToastTone; title: string; description?: string } {
  if (job.status === 'error') return { tone: 'error', title: `${toolName} failed`, description: job.error || 'Something went wrong. Try again, or check the terminal for details.' }
  const firstError = job.results.find((r) => r.status === 'error')
  const warnings = job.results.flatMap((r) => (r.warnings ?? []).map((w) => (job.results.length > 1 ? `${r.input_path}: ${w}` : w)))
  if (job.total > 0 && job.succeeded === 0) {
    return { tone: 'error', title: `${toolName}: nothing could be processed`, description: firstError ? `${firstError.input_path}: ${firstError.error}` : undefined }
  }
  if (job.failed > 0) {
    return {
      tone: 'warning',
      title: `${toolName} finished with problems`,
      description: `${files(job.succeeded)} done, ${job.failed} failed.${firstError ? ` ${firstError.input_path}: ${firstError.error}` : ''}`,
    }
  }
  if (warnings.length) {
    const more = warnings.length > 1 ? ` (+${warnings.length - 1} more note${warnings.length > 2 ? 's' : ''})` : ''
    return { tone: 'info', title: `${toolName} finished with notes`, description: `${files(job.succeeded)} done. ${warnings[0]}${more}` }
  }
  return { tone: 'success', title: `${toolName} finished`, description: `${files(job.succeeded)} done.` }
}

/** Called by useJob when a job it was polling goes from running to finished. */
export function toastJobFinished(job: Job<JobResultBase>) {
  const name = getTool(job.tool)?.name ?? 'Job'
  const d = describeJob(job, name)
  const canDownload = job.status === 'done' && job.succeeded > 1 && job.download_url
  toast[d.tone](d.title, {
    description: d.description,
    action: canDownload ? { label: 'Download all (ZIP)', onClick: () => downloadFile(job.download_url!) } : undefined,
  })
}
