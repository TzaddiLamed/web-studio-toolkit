import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { Button } from './ui'

/** Open modals, bottom to top: only the top one reacts to Escape. */
const stack: string[] = []

/**
 * Centered dialog with a title bar. Escape (top dialog only) or a click
 * outside closes it; focus returns to whatever had it before opening.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  layer = 'base',
  labelledBy,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
  /** 'top' for confirmations that can open over another dialog. */
  layer?: 'base' | 'top'
  labelledBy?: string
}) {
  const id = useId()
  const close = useRef(onClose)
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack.at(-1) !== id) return
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    // focus the first autofocus target, else the panel, so keyboard users land inside
    requestAnimationFrame(() => {
      if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    })
    return () => {
      window.removeEventListener('keydown', onKey, true)
      stack.splice(stack.indexOf(id), 1)
      if (before && document.contains(before)) requestAnimationFrame(() => before.focus())
    }
  }, [id])

  return (
    <div className={cn('fixed inset-0 flex items-start justify-center overflow-y-auto p-4 pt-[12vh]', layer === 'top' ? 'z-50' : 'z-40')}>
      <div className="absolute inset-0 bg-ink/25" onClick={() => close.current()} aria-hidden />
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
        className={cn('relative w-full rounded-xl bg-white shadow-2xl outline-none', size === 'lg' ? 'max-w-xl' : 'max-w-md')}
      >
        <div className="flex h-12 items-center justify-between border-b border-line px-4">
          <p className="text-sm font-semibold" id={labelledBy}>
            {title}
          </p>
          <Button variant="ghost" size="sm" onClick={() => close.current()} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>
        <div className="space-y-3 px-4 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </section>
    </div>
  )
}
