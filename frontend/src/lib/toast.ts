/**
 * Toast notifications: short feedback after an action ("Project created",
 * "Batch Optimizer finished"). Call from anywhere, React or not:
 *
 *   toast.success('Project “Acme” created')
 *   toast.error("Couldn't delete the folder", { description: err.message })
 *   toast.info('Page deleted', { action: { label: 'Undo', onClick: undo } })
 *
 * Rendered by components/Toaster.tsx (mounted once in AppShell).
 */
import { create } from 'zustand'

export type ToastTone = 'success' | 'error' | 'warning' | 'info'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface Toast {
  id: number
  tone: ToastTone
  title: string
  description?: string
  action?: ToastAction
  /** ms before it closes by itself; 0 = stays until closed. */
  duration: number
}

export interface ToastOptions {
  description?: string
  action?: ToastAction
  duration?: number
}

/** How long each kind stays up (errors longer: they usually need reading). */
export const DEFAULT_DURATION: Record<ToastTone, number> = { success: 4000, info: 5000, warning: 7000, error: 9000 }
const MAX_TOASTS = 4

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => number
  dismiss: (id: number) => void
  clear: () => void
}

let nextId = 1

export const useToasts = create<ToastState>()((set) => ({
  toasts: [],
  push: (t) => {
    const id = nextId++
    // newest last; the oldest drops off when there are too many
    set((s) => ({ toasts: [...s.toasts.filter((x) => !(x.title === t.title && x.description === t.description)), { ...t, id }].slice(-MAX_TOASTS) }))
    return id
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}))

const show = (tone: ToastTone) => (title: string, opts: ToastOptions = {}) =>
  useToasts.getState().push({ tone, title, description: opts.description, action: opts.action, duration: opts.duration ?? (opts.action ? Math.max(DEFAULT_DURATION[tone], 7000) : DEFAULT_DURATION[tone]) })

export const toast = {
  success: show('success'),
  error: show('error'),
  warning: show('warning'),
  info: show('info'),
  dismiss: (id: number) => useToasts.getState().dismiss(id),
}

/** Error toast from a caught exception, with a plain-English title. */
export function toastError(title: string, e: unknown) {
  return toast.error(title, { description: e instanceof Error ? e.message : String(e) })
}
