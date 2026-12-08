/**
 * Undo / redo for editors. State is treated as immutable (always set a new
 * object). Rapid changes with the same `coalesceKey` (e.g. typing in one field,
 * nudging with arrow keys) merge into a single undo step.
 */
import { useCallback, useState } from 'react'

export interface History<T> {
  past: T[]
  present: T
  future: T[]
  lastKey: string | null
  lastTime: number
}

const LIMIT = 200
const COALESCE_MS = 800

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastKey: null, lastTime: 0 }
}

export function pushState<T>(h: History<T>, next: T, coalesceKey: string | null = null, now = Date.now()): History<T> {
  if (Object.is(next, h.present)) return h
  const merge = coalesceKey !== null && coalesceKey === h.lastKey && now - h.lastTime < COALESCE_MS
  return {
    past: merge ? h.past : [...h.past, h.present].slice(-LIMIT),
    present: next,
    future: [],
    lastKey: coalesceKey,
    lastTime: now,
  }
}

export function undoState<T>(h: History<T>): History<T> {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], lastKey: null, lastTime: 0 }
}

export function redoState<T>(h: History<T>): History<T> {
  if (!h.future.length) return h
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), lastKey: null, lastTime: 0 }
}

export function useHistory<T>(initial: T) {
  const [h, setH] = useState(() => createHistory(initial))
  const set = useCallback((next: T | ((prev: T) => T), coalesceKey: string | null = null) => {
    setH((prev) => pushState(prev, typeof next === 'function' ? (next as (p: T) => T)(prev.present) : next, coalesceKey))
  }, [])
  const undo = useCallback(() => setH(undoState), [])
  const redo = useCallback(() => setH(redoState), [])
  return { state: h.present, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}
