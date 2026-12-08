/** Small form controls used by the style guide editor. */
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button, TextInput } from '../../components/ui'
import { cn } from '../../lib/cn'
import { palette, resolveColor, type ColorRef, type StyleGuideData } from './model'

/** Pick a palette shade ("primary.600") or a custom hex. */
export function ColorRefSelect({ data, value, onChange, id }: { data: StyleGuideData; value: ColorRef; onChange: (v: ColorRef) => void; id?: string }) {
  const resolved = resolveColor(data, value)
  const isCustom = value.startsWith('#')
  return (
    <div className="flex items-center gap-2">
      <span className="size-8 shrink-0 rounded-md ring-1 ring-line" style={{ background: resolved ?? 'transparent' }} title={resolved ?? 'Missing'} />
      <select
        id={id}
        className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-sm focus:border-accent focus:outline-none"
        value={isCustom ? '__custom' : value}
        onChange={(e) => onChange(e.target.value === '__custom' ? resolved ?? '#000000' : e.target.value)}
      >
        <option value="__custom">Custom color…</option>
        {palette(data).map((p) => (
          <optgroup key={p.key} label={p.token.name}>
            {p.shades.map((s) => (
              <option key={s.step} value={p.token.scale ? `${p.key}.${s.step}` : p.key}>
                {p.token.name} {p.token.scale ? s.step : ''} · {s.hex}
              </option>
            ))}
          </optgroup>
        ))}
        <optgroup label="Basics">
          <option value="#ffffff">White · #ffffff</option>
          <option value="#000000">Black · #000000</option>
        </optgroup>
      </select>
      {isCustom && (
        <input type="color" aria-label="Custom color" value={value.slice(0, 7)} onChange={(e) => onChange(e.target.value)} className="h-9 w-10 cursor-pointer rounded-lg border border-line p-1" />
      )}
    </div>
  )
}

/** Chips with add/remove, e.g. voice adjectives. */
export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim()
    if (v && !value.includes(v)) onChange([...value, v])
    setDraft('')
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-white p-1.5 focus-within:border-accent">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-paper px-2 py-0.5 text-xs ring-1 ring-line">
          {t}
          <button aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="text-ink-faint hover:text-ink">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
        value={draft}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            add()
          } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={add}
        aria-label={placeholder}
      />
    </div>
  )
}

/** Editable list of short lines (do's and don'ts). Enter adds a new line. */
export function LineList({ value, onChange, placeholder, tone }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; tone: 'do' | 'dont' }) {
  return (
    <div className="space-y-1.5">
      {value.map((line, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className={cn('w-4 shrink-0 text-center text-sm', tone === 'do' ? 'text-emerald-600' : 'text-red-600')} aria-hidden>
            {tone === 'do' ? '✓' : '✕'}
          </span>
          <TextInput
            value={line}
            aria-label={`${tone === 'do' ? 'Do' : "Don't"} ${i + 1}`}
            onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onChange([...value.slice(0, i + 1), '', ...value.slice(i + 1)])
              }
            }}
          />
          <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X className="size-3.5" />
          </Button>
        </div>
      ))}
      <button className="flex items-center gap-1 text-xs font-medium text-accent hover:underline" onClick={() => onChange([...value, ''])}>
        <Plus className="size-3" /> {placeholder}
      </button>
    </div>
  )
}
