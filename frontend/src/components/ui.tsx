/**
 * Small, shared UI primitives (buttons, inputs, panels...). Every tool uses
 * these so the app looks and behaves consistently. Styling is Tailwind.
 */

import { Info, Loader2, TriangleAlert } from 'lucide-react'
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cn } from '../lib/cn'

/* ---------------------------------------------------------------- Button */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSolid'
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink/90 shadow-sm',
  secondary: 'bg-white text-ink border border-line hover:bg-paper shadow-xs',
  ghost: 'text-ink-soft hover:bg-paper hover:text-ink',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
  dangerSolid: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        size === 'sm' && 'h-8 px-2.5 text-xs',
        size === 'md' && 'h-9 px-3.5 text-sm',
        size === 'lg' && 'h-11 px-5 text-sm',
        variants[variant],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

/* ----------------------------------------------------------------- Panel */
export function Panel({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border border-line bg-white shadow-xs', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <div className="flex items-center gap-1">{actions}</div>
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

/* ----------------------------------------------------------------- Field */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-xs font-medium text-ink-soft">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-[11px] leading-snug text-ink-faint">{hint}</p>}
    </div>
  )
}

const inputBase =
  'w-full rounded-lg border border-line bg-white px-2.5 h-9 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-paper disabled:text-ink-faint'

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputBase, props.className)} />
}

/** Number input that reports `null` when empty. */
export function NumberInput({
  value,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: number | null | undefined; onChange: (v: number | null) => void }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      {...rest}
      className={cn(inputBase, 'tabular-nums', rest.className)}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  )
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  ...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <select {...rest} className={cn(inputBase, 'pr-8', rest.className)} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  format = (v) => String(v),
  id,
  disabled,
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  format?: (v: number) => string
  id?: string
  disabled?: boolean
}) {
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 flex-1 cursor-pointer accent-[var(--color-accent)] disabled:opacity-40"
      />
      <span className="w-12 text-right text-xs tabular-nums text-ink-soft">{format(value)}</span>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-accent',
          checked ? 'bg-accent' : 'bg-line-strong',
        )}
      >
        <span className={cn('size-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-4.5' : 'translate-x-0.5')} />
      </button>
      <label htmlFor={id} className="cursor-pointer select-none">
        <span className="block text-sm text-ink">{label}</span>
        {hint && <span className="block text-[11px] leading-snug text-ink-faint">{hint}</span>}
      </label>
    </div>
  )
}

export function ColorInput({ value, onChange, allowTransparent, id }: { value: string; onChange: (v: string) => void; allowTransparent?: boolean; id?: string }) {
  const isTransparent = value === 'transparent'
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label="Pick color"
        value={isTransparent ? '#ffffff' : value.slice(0, 7)}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-10 cursor-pointer rounded-lg border border-line bg-white p-1"
      />
      <input id={id} className={cn(inputBase, 'font-mono text-xs')} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      {allowTransparent && (
        <Button size="sm" variant={isTransparent ? 'primary' : 'secondary'} onClick={() => onChange(isTransparent ? '#ffffff' : 'transparent')} title="Transparent">
          None
        </Button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Tabs */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
}) {
  return (
    <div role="tablist" className={cn('inline-flex rounded-lg bg-paper p-1 ring-1 ring-line', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? 'bg-white text-ink shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------ RadioCards */
/** A vertical list of choices where EVERY option shows its explanation, so
 * you can understand all of them at a glance (not just the selected one). */
export function RadioCards<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; title: ReactNode; description: ReactNode; badge?: ReactNode; disabled?: boolean }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-1.5">
      {options.map((o) => {
        const selected = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              selected ? 'border-accent bg-accent/5 ring-1 ring-accent' : 'border-line hover:border-line-strong hover:bg-paper',
            )}
          >
            <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border', selected ? 'border-accent' : 'border-line-strong')}>
              {selected && <span className="size-2 rounded-full bg-accent" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                {o.title}
                {o.badge}
              </span>
              <span className="block text-[11px] leading-snug text-ink-soft">{o.description}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------------------- Notice */
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'error'; children: ReactNode }) {
  const Icon = tone === 'info' ? Info : TriangleAlert
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex gap-2 rounded-lg px-3 py-2 text-sm',
        tone === 'info' && 'bg-sky-50 text-sky-900',
        tone === 'warning' && 'bg-amber-50 text-amber-900',
        tone === 'error' && 'bg-red-50 text-red-800',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-soft ring-1 ring-line', className)}>{children}</span>
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0
  return (
    <div className="space-y-1">
      {label && (
        <div className="flex justify-between text-xs text-ink-soft">
          <span>{label}</span>
          <span className="tabular-nums">
            {value}/{max}
          </span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-paper ring-1 ring-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
