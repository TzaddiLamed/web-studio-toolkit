import { Download } from 'lucide-react'
import { downloadFile, jobFileUrl } from '../lib/api'
import { formatBytes } from '../lib/format'
import { Button } from './ui'

/** List of a job's output files with size and a download button each. */
export function OutputFiles({ jobId, outputs }: { jobId: string; outputs: { path: string; bytes: number }[] }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line text-sm">
      {outputs.map((o) => (
        <li key={o.path} className="flex items-center gap-2 px-3 py-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-xs">{o.path}</span>
          <span className="text-xs tabular-nums text-ink-faint">{formatBytes(o.bytes)}</span>
          <Button size="sm" variant="ghost" title={`Download ${o.path}`} onClick={() => downloadFile(jobFileUrl(jobId, o.path, true))}>
            <Download className="size-3.5" />
          </Button>
        </li>
      ))}
    </ul>
  )
}
