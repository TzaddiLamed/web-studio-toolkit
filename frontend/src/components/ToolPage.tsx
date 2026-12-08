import { CircleHelp } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAppStore } from '../lib/store'
import type { ToolDef } from '../tools/registry'
import { Button } from './ui'

export function ToolIcon({ tool, size = 'md' }: { tool: Pick<ToolDef, 'icon' | 'accent'>; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = tool.icon
  const box = size === 'sm' ? 'size-6 rounded-md' : size === 'md' ? 'size-9 rounded-lg' : 'size-11 rounded-xl'
  const icon = size === 'sm' ? 'size-3.5' : size === 'md' ? 'size-5' : 'size-6'
  return (
    <span className={`grid shrink-0 place-items-center ${box}`} style={{ backgroundColor: `${tool.accent}1a`, color: tool.accent }}>
      <Icon className={icon} aria-hidden />
    </span>
  )
}

/**
 * Standard tool layout:  header  /  [ main (input + results) | settings sidebar ]
 * Every tool uses this so they all feel the same.
 */
export function ToolPage({ tool, main, settings, headerExtra }: { tool: ToolDef; main: ReactNode; settings?: ReactNode; headerExtra?: ReactNode }) {
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-6">
      <header className="flex flex-wrap items-center gap-3">
        <ToolIcon tool={tool} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink">{tool.name}</h1>
          <p className="text-sm text-ink-soft">{tool.description}</p>
        </div>
        {headerExtra}
        <Button variant="secondary" onClick={() => setHelpOpen(true)}>
          <CircleHelp className="size-4" aria-hidden /> How to use
        </Button>
      </header>
      <div className={settings ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]' : ''}>
        <div className="min-w-0 space-y-5">{main}</div>
        {settings && <aside className="space-y-5 lg:sticky lg:top-5">{settings}</aside>}
      </div>
    </div>
  )
}
