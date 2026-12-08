import { Download, X } from 'lucide-react'
import { useState } from 'react'
import { CodeBlock } from '../../components/CodeBlock'
import { Button, Notice } from '../../components/ui'
import { downloadFile, errorMessage } from '../../lib/api'
import { cn } from '../../lib/cn'
import { allExports } from './exporters'
import type { StyleGuideData } from './model'
import { logActivity } from '../../lib/activity'

const DESCRIPTIONS: Record<string, string> = {
  'STYLE_GUIDE.md': 'Rules + tokens in plain language. Give this to developers and AI coding agents (or drop it next to CLAUDE.md).',
  'tokens.json': 'W3C Design Tokens. Imports into Figma Tokens Studio, Style Dictionary, etc.',
  'theme.css': 'CSS variables + base typography. Works in any project.',
  'tailwind.css': 'Tailwind v4: paste the @theme block after @import "tailwindcss".',
  'tailwind.config.js': 'Tailwind v3: merge into theme.extend.',
}

/** Slide-over with every export, copyable, plus a ZIP of all files. */
export function ExportPanel({ data, name, onClose }: { data: StyleGuideData; name: string; onClose: () => void }) {
  const files = allExports(data)
  const names = Object.keys(files)
  const [file, setFile] = useState(names[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const zipName = /style ?guide/i.test(name) ? name : `${name} style guide`

  async function downloadZip() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/export/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: zipName, files }) })
      if (!res.ok) throw new Error(await errorMessage(res))
      downloadFile(await res.blob(), `${zipName}.zip`)
      logActivity(`Exported the style guide “${name}” (ZIP)`, { ref_kind: 'style-guide' })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-label="Export style guide">
      <div className="absolute inset-0 bg-ink/20" onClick={onClose} aria-hidden />
      <aside className="relative flex h-full w-[min(760px,96vw)] flex-col bg-white shadow-2xl">
        <div className="flex h-12 items-center gap-2 border-b border-line px-4">
          <p className="text-sm font-semibold">Export</p>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="primary" size="sm" loading={busy} onClick={downloadZip} data-testid="download-style-zip">
              <Download className="size-3.5" aria-hidden /> Download all (ZIP)
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close export">
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          <nav className="w-52 shrink-0 space-y-0.5 border-r border-line p-2" aria-label="Export files">
            {names.map((n) => (
              <button
                key={n}
                onClick={() => setFile(n)}
                className={cn('w-full rounded-md px-2.5 py-2 text-left', file === n ? 'bg-paper ring-1 ring-line' : 'hover:bg-paper/60')}
              >
                <span className="block font-mono text-xs font-medium">{n}</span>
                <span className="block text-[11px] leading-snug text-ink-faint">{DESCRIPTIONS[n]}</span>
              </button>
            ))}
          </nav>
          <div className="min-w-0 flex-1 space-y-3 overflow-y-auto p-4">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex justify-end">
              <Button size="sm" onClick={() => downloadFile(new Blob([files[file]], { type: 'text/plain' }), file)}>
                <Download className="size-3.5" aria-hidden /> Download {file}
              </Button>
            </div>
            <div className="[&_pre]:max-h-[calc(100vh-12rem)]">
              <CodeBlock code={files[file]} title={file} />
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
