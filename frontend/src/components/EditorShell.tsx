import { ArrowLeft, Check, CircleAlert, CircleHelp, Loader2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { SaveStatus } from '../lib/documents'
import { useAppStore } from '../lib/store'
import type { ToolDef } from '../tools/registry'
import { ToolIcon } from './ToolPage'
import { Button } from './ui'

/** Save state, always visible so you never wonder whether work is safe. */
export function SaveIndicator({ status }: { status: SaveStatus }) {
  const map = {
    saved: { icon: <Check className="size-3.5 text-emerald-600" aria-hidden />, text: 'Saved' },
    unsaved: { icon: <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />, text: 'Unsaved changes' },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" aria-hidden />, text: 'Saving…' },
    error: { icon: <CircleAlert className="size-3.5 text-red-600" aria-hidden />, text: "Couldn't save. Retrying when you edit" },
  }[status]
  return (
    <span className="flex items-center gap-1.5 text-xs text-ink-soft" role="status" aria-live="polite" data-testid="save-status">
      {map.icon}
      {map.text}
    </span>
  )
}

/** Click-to-edit document name. Enter/blur saves, Escape cancels. */
export function InlineName({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = draft?.trim()
    if (v && v !== value) onSave(v)
    setDraft(null)
  }
  return (
    <input
      aria-label="Document name"
      className="min-w-0 max-w-md flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-base font-semibold text-ink hover:border-line focus:border-accent focus:bg-white focus:outline-none"
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setDraft(null)
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
        }
      }}
    />
  )
}

/**
 * Full-height layout for document editors: a compact header (back, name,
 * save status, actions) and a body that fills the rest of the window.
 */
export function EditorShell({
  tool,
  name,
  onRename,
  status,
  actions,
  context,
  children,
}: {
  tool: ToolDef
  name: string
  onRename: (v: string) => void
  status: SaveStatus
  actions?: ReactNode
  /** Shown before the name, e.g. a breadcrumb of folders. */
  context?: ReactNode
  children: ReactNode
}) {
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-white px-3">
        <Link to={`/tools/${tool.id}`} className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-ink-soft hover:bg-paper hover:text-ink" title={`All ${tool.name.toLowerCase()}`}>
          <ArrowLeft className="size-4" aria-hidden />
          <ToolIcon tool={tool} size="sm" />
        </Link>
        {context}
        <InlineName value={name} onSave={onRename} />
        <SaveIndicator status={status} />
        <div className="ml-auto flex items-center gap-1.5">{actions}</div>
        <Button variant="ghost" size="sm" onClick={() => setHelpOpen(true)} aria-label="How to use">
          <CircleHelp className="size-4" />
        </Button>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}
