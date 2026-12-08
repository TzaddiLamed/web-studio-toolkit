/**
 * In-app replacements for window.confirm / window.prompt. Promise-based, so
 * they drop into event handlers:
 *
 *   if (!(await confirmDialog({ title: 'Delete “Acme”?', message: '…', confirmLabel: 'Delete', danger: true }))) return
 *   const name = await promptDialog({ title: 'New project', label: 'Client name' })   // null = cancelled
 *
 * Rendered by components/DialogHost.tsx (mounted once in AppShell). One dialog
 * at a time; asking again while one is open queues it.
 */
import type { ReactNode } from 'react'
import { create } from 'zustand'

export interface ConfirmOptions {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Red confirm button, and Cancel gets the focus (the safe default). */
  danger?: boolean
}

export interface PromptOptions {
  title: string
  label: string
  message?: ReactNode
  defaultValue?: string
  placeholder?: string
  confirmLabel?: string
  maxLength?: number
  /** Return an error message to block saving, or null when the value is fine. */
  validate?: (value: string) => string | null
}

export type DialogRequest =
  | ({ kind: 'confirm'; id: number; resolve: (ok: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; id: number; resolve: (value: string | null) => void } & PromptOptions)

interface DialogState {
  queue: DialogRequest[]
  open: (r: DialogRequest) => void
  close: (id: number) => void
}

let nextId = 1

export const useDialogs = create<DialogState>()((set) => ({
  queue: [],
  open: (r) => set((s) => ({ queue: [...s.queue, r] })),
  close: (id) => set((s) => ({ queue: s.queue.filter((r) => r.id !== id) })),
}))

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: 'confirm', id: nextId++, resolve, ...opts }))
}

/** Resolves with the trimmed value, or null if cancelled. Empty values can't be submitted. */
export function promptDialog(opts: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: 'prompt', id: nextId++, resolve, ...opts }))
}

/** Shared check for names (projects, folders, documents). */
export function nameError(value: string, max = 120): string | null {
  const v = value.trim()
  if (!v) return 'Please enter a name.'
  if (v.length > max) return `Keep it under ${max} characters (now ${v.length}).`
  return null
}
