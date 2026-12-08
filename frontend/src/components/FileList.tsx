import { Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { PickedFile } from '../lib/files'
import { totalSize } from '../lib/files'
import { formatBytes } from '../lib/format'
import { Button, Notice } from './ui'

/** The list of files waiting to be processed. Collapses long lists. */
export function FileList({
  files,
  onRemove,
  onClear,
  rejected = 0,
}: {
  files: PickedFile[]
  onRemove: (path: string) => void
  onClear: () => void
  rejected?: number
}) {
  const [showAll, setShowAll] = useState(false)
  if (!files.length && !rejected) return null
  const visible = showAll ? files : files.slice(0, 8)
  return (
    <div className="space-y-2">
      {rejected > 0 && <Notice tone="warning">{rejected} file(s) skipped because they aren't supported by this tool.</Notice>}
      {files.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-ink-soft" data-testid="file-count">
              <strong className="text-ink">{files.length}</strong> file{files.length === 1 ? '' : 's'} · {formatBytes(totalSize(files))}
            </p>
            <Button size="sm" variant="ghost" onClick={onClear}>
              <Trash2 className="size-3.5" aria-hidden /> Clear
            </Button>
          </div>
          <ul className="divide-y divide-line rounded-lg border border-line bg-white text-sm">
            {visible.map((f) => (
              <li key={f.path} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate text-ink" title={f.path}>
                  {f.path}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-ink-faint">{formatBytes(f.file.size)}</span>
                <button className="shrink-0 rounded p-0.5 text-ink-faint hover:bg-paper hover:text-ink" aria-label={`Remove ${f.path}`} onClick={() => onRemove(f.path)}>
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {files.length > 8 && (
            <button className="text-xs font-medium text-accent hover:underline" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${files.length} files`}
            </button>
          )}
        </>
      )}
    </div>
  )
}
