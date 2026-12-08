import { CircleHelp, Search, TriangleAlert } from 'lucide-react'
import { Button } from '../components/ui'
import { useHealth } from '../lib/hooks'
import { useAppStore } from '../lib/store'
import { ProjectSwitcher } from './ProjectSwitcher'

export function Topbar() {
  const setPaletteOpen = useAppStore((s) => s.setPaletteOpen)
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  const health = useHealth()
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-5">
      <ProjectSwitcher />
      <button
        onClick={() => setPaletteOpen(true)}
        className="mx-auto flex h-9 w-full max-w-md items-center gap-2 rounded-lg border border-line bg-paper px-3 text-sm text-ink-faint hover:border-line-strong"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search tools and presets…</span>
        <kbd className="rounded border border-line bg-white px-1.5 text-[11px] font-medium text-ink-soft">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>
      {health.isError && (
        <span className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700" role="alert">
          <TriangleAlert className="size-3.5" aria-hidden /> Backend offline - is <code>npm run dev</code> running?
        </span>
      )}
      <Button variant="ghost" onClick={() => setHelpOpen(true)} aria-label="Help">
        <CircleHelp className="size-4" />
      </Button>
    </header>
  )
}
