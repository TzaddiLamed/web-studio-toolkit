import { Command } from 'cmdk'
import { BookOpen, LayoutDashboard, SlidersHorizontal } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { ToolIcon } from '../components/ToolPage'
import { useAllPresets } from '../lib/hooks'
import { useAppStore } from '../lib/store'
import { CATEGORIES, getTool, toolPath, toolsByCategory } from '../tools/registry'

/** ⌘K / Ctrl+K: jump to any tool or saved preset. */
export function CommandPalette() {
  const open = useAppStore((s) => s.paletteOpen)
  const setOpen = useAppStore((s) => s.setPaletteOpen)
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  const navigate = useNavigate()
  const { data: presets = [] } = useAllPresets()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen(!useAppStore.getState().paletteOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      overlayClassName="fixed inset-0 z-40 bg-ink/30 backdrop-blur-[2px]"
      contentClassName="fixed left-1/2 top-[15vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-white shadow-2xl"
    >
      <Command.Input autoFocus placeholder="Type a tool, task or preset… (e.g. “webp”, “og image”)" className="h-12 w-full border-b border-line px-4 text-sm outline-none placeholder:text-ink-faint" />
      <Command.List className="max-h-[60vh] overflow-y-auto p-1.5">
        <Command.Empty className="px-3 py-6 text-center text-sm text-ink-faint">No matches.</Command.Empty>
        <Command.Group heading="Go to">
          <Command.Item value="dashboard home" onSelect={() => go('/')} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm">
            <LayoutDashboard className="size-4 text-ink-soft" aria-hidden /> Dashboard
          </Command.Item>
          <Command.Item
            value="help user guide how to use docs"
            onSelect={() => {
              setOpen(false)
              setHelpOpen(true)
            }}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm"
          >
            <BookOpen className="size-4 text-ink-soft" aria-hidden /> Open the user guide
          </Command.Item>
        </Command.Group>
        {CATEGORIES.map((cat) => (
          <Command.Group key={cat.id} heading={cat.label}>
            {toolsByCategory(cat.id).map((t) => (
              <Command.Item
                key={t.id}
                value={`${t.name} ${t.description} ${t.keywords.join(' ')}`}
                onSelect={() => go(toolPath(t))}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm"
              >
                <ToolIcon tool={t} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{t.name}</span>
                  <span className="block truncate text-xs text-ink-faint">{t.description}</span>
                </span>
                {t.status !== 'ready' && <span className="text-[11px] text-ink-faint">Coming soon</span>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
        {presets.length > 0 && (
          <Command.Group heading="Presets">
            {presets.map((p) => {
              const tool = getTool(p.tool)
              const baseTool = getTool(p.tool.split(':')[0])
              const target = tool ?? baseTool
              if (!target) return null
              return (
                <Command.Item
                  key={p.id}
                  value={`preset ${p.name} ${target.name}`}
                  onSelect={() => go(`${toolPath(target)}?preset=${p.id}`)}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm"
                >
                  <SlidersHorizontal className="size-4 text-ink-soft" aria-hidden />
                  <span className="flex-1">{p.name}</span>
                  <span className="text-xs text-ink-faint">{target.name}</span>
                </Command.Item>
              )
            })}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  )
}
