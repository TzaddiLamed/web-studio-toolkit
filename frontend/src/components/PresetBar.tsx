import { Pin, PinOff, Save, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { confirmDialog } from '../lib/dialogs'
import { usePresets } from '../lib/hooks'
import { toast, toastError } from '../lib/toast'
import { Button, TextInput } from './ui'

/**
 * Load / save / pin / delete saved settings for a tool.
 * Opening a tool with ?preset=<id> (from the Dashboard or ⌘K) loads it.
 */
export function PresetBar<S extends object>({ tool, settings, onLoad }: { tool: string; settings: S; onLoad: (s: S) => void }) {
  const { list, save, update, remove } = usePresets(tool)
  const [selected, setSelected] = useState<string>('')
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [params, setParams] = useSearchParams()
  const appliedParam = useRef<string | null>(null)

  const presets = list.data ?? []
  const current = presets.find((p) => String(p.id) === selected)

  useEffect(() => {
    const wanted = params.get('preset')
    if (!wanted || appliedParam.current === wanted || !list.data) return
    const p = list.data.find((x) => String(x.id) === wanted)
    if (p) {
      appliedParam.current = wanted
      // Syncing from the URL once the preset list has loaded (external data) - intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(wanted)
      onLoad(p.settings as S)
      setParams(
        (prev) => {
          const n = new URLSearchParams(prev)
          n.delete('preset')
          return n
        },
        { replace: true },
      )
    }
  }, [params, list.data, onLoad, setParams])

  async function doSave() {
    if (!name.trim()) return
    try {
      const p = await save.mutateAsync({ name: name.trim(), settings })
      setSelected(String(p.id))
      setNaming(false)
      setName('')
      toast.success(`Preset “${p.name}” saved`, { description: 'Load it any time from “Load a preset…”, or pin it to the Dashboard.' })
    } catch (e) {
      toastError("Couldn't save the preset", e)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <select
          aria-label="Saved presets"
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value)
            const p = presets.find((x) => String(x.id) === e.target.value)
            if (p) onLoad(p.settings as S)
          }}
        >
          <option value="">{presets.length ? 'Load a preset…' : 'No saved presets yet'}</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.pinned ? '📌 ' : ''}
              {p.name}
            </option>
          ))}
        </select>
        {current && (
          <>
            <Button size="sm" variant="ghost" title={current.pinned ? 'Unpin from Dashboard' : 'Pin to Dashboard'} onClick={() =>
                update.mutate(
                  { id: current.id, pinned: !current.pinned },
                  { onSuccess: () => toast.success(current.pinned ? `Unpinned “${current.name}”` : `Pinned “${current.name}” to the Dashboard`), onError: (e) => toastError("Couldn't update the preset", e) },
                )
              }>
              {current.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
            </Button>
            <Button size="sm" variant="ghost" title="Overwrite with current settings" onClick={() =>
                update.mutate({ id: current.id, settings }, { onSuccess: () => toast.success(`Updated “${current.name}” with the current settings`), onError: (e) => toastError("Couldn't update the preset", e) })
              }>
              <Save className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Delete preset"
              onClick={async () => {
                const p = current
                if (!(await confirmDialog({ title: `Delete the preset “${p.name}”?`, message: 'Your current settings stay as they are; only the saved preset is removed.', confirmLabel: 'Delete preset', danger: true }))) return
                remove.mutate(p.id, { onSuccess: () => toast.success(`Deleted preset “${p.name}”`), onError: (e) => toastError("Couldn't delete the preset", e) })
                setSelected('')
              }}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </>
        )}
      </div>
      {naming ? (
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            doSave()
          }}
        >
          <TextInput autoFocus placeholder="Preset name, e.g. Hero WebP 2400" value={name} onChange={(e) => setName(e.target.value)} aria-label="Preset name" />
          <Button size="md" variant="primary" type="submit" loading={save.isPending}>
            Save
          </Button>
          <Button size="md" variant="ghost" onClick={() => setNaming(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <button className="text-xs font-medium text-accent hover:underline" onClick={() => setNaming(true)}>
          + Save current settings as preset
        </button>
      )}
    </div>
  )
}
