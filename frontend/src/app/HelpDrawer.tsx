import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { Markdown } from '../components/Markdown'
import { Button } from '../components/ui'
import { useAppStore } from '../lib/store'
import { guideFor } from './docs'

/** Slide-over showing the user-guide page for the current tool. */
export function HelpDrawer() {
  const open = useAppStore((s) => s.helpOpen)
  const setOpen = useAppStore((s) => s.setHelpOpen)
  const { pathname } = useLocation()
  const toolId = /^\/tools\/([^/]+)/.exec(pathname)?.[1]

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-ink/20" onClick={() => setOpen(false)} aria-hidden />
      <aside role="dialog" aria-label="How to use" className="relative flex h-full w-[min(560px,95vw)] flex-col bg-white shadow-2xl">
        <div className="flex h-14 items-center justify-between border-b border-line px-5">
          <p className="text-sm font-semibold">How to use</p>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-label="Close help">
            <X className="size-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <Markdown>{guideFor(toolId)}</Markdown>
        </div>
      </aside>
    </div>
  )
}
