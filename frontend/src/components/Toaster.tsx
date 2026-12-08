import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { useToasts, type Toast } from '../lib/toast'

const TONES = {
  success: { icon: CircleCheck, color: 'text-emerald-600', bar: 'bg-emerald-500' },
  error: { icon: CircleAlert, color: 'text-red-600', bar: 'bg-red-500' },
  warning: { icon: TriangleAlert, color: 'text-amber-600', bar: 'bg-amber-500' },
  info: { icon: Info, color: 'text-accent', bar: 'bg-accent' },
}

/** Bottom-right stack of toasts (lib/toast.ts). Hovering one pauses its timer. */
export function Toaster() {
  const toasts = useToasts((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" data-testid="toaster">
      {/* polite for normal feedback; errors use role=alert on the toast itself */}
      <div className="sr-only" aria-live="polite">
        {toasts.filter((t) => t.tone !== 'error').map((t) => `${t.title}. ${t.description ?? ''}`).join(' ')}
      </div>
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  )
}

function ToastCard({ toast: t }: { toast: Toast }) {
  const dismiss = useToasts((s) => s.dismiss)
  const [paused, setPaused] = useState(false)
  const left = useRef(t.duration)
  const tone = TONES[t.tone]
  const Icon = tone.icon

  useEffect(() => {
    if (!t.duration || paused) return
    const started = Date.now()
    const timer = setTimeout(() => dismiss(t.id), left.current)
    return () => {
      clearTimeout(timer)
      left.current -= Date.now() - started
    }
  }, [paused, t.duration, t.id, dismiss])

  return (
    <div
      role={t.tone === 'error' ? 'alert' : 'status'}
      data-testid="toast"
      data-tone={t.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto relative flex animate-[toast-in_160ms_ease-out] gap-3 overflow-hidden rounded-xl border border-line bg-white py-3 pr-2 pl-4 shadow-lg"
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', tone.bar)} aria-hidden />
      <Icon className={cn('mt-0.5 size-4.5 shrink-0', tone.color)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{t.title}</p>
        {t.description && <p className="mt-0.5 text-xs break-words whitespace-pre-line text-ink-soft">{t.description}</p>}
        {t.action && (
          <button
            className="mt-1.5 text-xs font-semibold text-accent hover:underline"
            onClick={() => {
              t.action!.onClick()
              dismiss(t.id)
            }}
          >
            {t.action.label}
          </button>
        )}
      </div>
      <button onClick={() => dismiss(t.id)} className="grid size-6 shrink-0 place-items-center rounded text-ink-faint hover:bg-paper hover:text-ink" aria-label="Dismiss notification">
        <X className="size-3.5" />
      </button>
    </div>
  )
}
