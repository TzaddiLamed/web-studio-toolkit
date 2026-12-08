/**
 * Saved documents (style guides, sitemaps, wireframes) with autosave.
 * Backend: backend/app/routes/documents.py
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api, postJson } from './api'
import { useAppStore } from './store'

/** 'wireframe-folder' only groups wireframes (see tools/wireframes/tree.ts). */
export type DocKind = 'style-guide' | 'sitemap' | 'wireframe' | 'wireframe-folder'

export interface DocSummary {
  id: number
  kind: DocKind
  name: string
  project_id: number | null
  created_at: string
  updated_at: string
  /** Small data the editor stores for list cards (swatches, counts, thumbnail…). */
  preview: Record<string, unknown> | null
  /** Wireframe hierarchy: containing folder/page (null = top level) and position among siblings. */
  parent_id: number | null
  sort_order: number
  /** Only sent in lists for folders (tiny, e.g. the linked sitemap). */
  data?: Record<string, unknown>
}

export interface Doc<T = unknown> extends Omit<DocSummary, 'preview' | 'data'> {
  data: T
}

/** Documents of one kind in the ACTIVE project. */
export function useDocumentList(kind: DocKind) {
  const projectId = useAppStore((s) => s.projectId)
  return useQuery({
    queryKey: ['documents', kind, projectId ?? 'none'],
    queryFn: () => api<DocSummary[]>(`/api/documents?kind=${kind}&project=${projectId ?? 'none'}`),
  })
}

/** All documents of a kind across projects (for pickers, e.g. "link a style guide"). */
export function useAllDocuments(kind: DocKind) {
  return useQuery({ queryKey: ['documents', kind, 'all'], queryFn: () => api<DocSummary[]>(`/api/documents?kind=${kind}`) })
}

export function useDocument<T>(id: number | null) {
  return useQuery({
    queryKey: ['document', id],
    queryFn: () => api<Doc<T>>(`/api/documents/${id}`),
    enabled: id !== null,
    staleTime: Infinity, // the editor owns the data while open
    gcTime: 0,
  })
}

export function useDocumentActions(kind: DocKind) {
  const qc = useQueryClient()
  const projectId = useAppStore((s) => s.projectId)
  const refresh = () => qc.invalidateQueries({ queryKey: ['documents', kind] })
  return {
    create: useMutation({
      mutationFn: (p: { name: string; data: unknown; parent_id?: number | null; sort_order?: number }) =>
        api<Doc>('/api/documents', postJson({ kind, name: p.name, data: p.data, project_id: projectId, parent_id: p.parent_id ?? null, sort_order: p.sort_order })),
      onSuccess: refresh,
    }),
    /** Move within the wireframe tree (parent and/or position). */
    move: useMutation({
      mutationFn: (p: { id: number; parent_id: number | null; sort_order: number }) =>
        api<DocSummary>(`/api/documents/${p.id}`, postJson({ move_parent: true, parent_id: p.parent_id, sort_order: p.sort_order }, 'PATCH')),
      onSuccess: refresh,
    }),
    save: useMutation({
      mutationFn: (p: { id: number; data: unknown }) => api<DocSummary>(`/api/documents/${p.id}`, postJson({ data: p.data }, 'PATCH')),
      onSuccess: refresh,
    }),
    rename: useMutation({
      mutationFn: (p: { id: number; name: string }) => api<DocSummary>(`/api/documents/${p.id}`, postJson({ name: p.name }, 'PATCH')),
      onSuccess: refresh,
    }),
    duplicate: useMutation({ mutationFn: (id: number) => api<DocSummary>(`/api/documents/${id}/duplicate`, { method: 'POST' }), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: number) => api<void>(`/api/documents/${id}`, { method: 'DELETE' }), onSuccess: refresh }),
  }
}

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

/**
 * Saves `data` automatically `delay` ms after the last change, and flushes any
 * pending change when the editor closes. `preview` (small) is stored with the
 * data so list cards can show it.
 */
export function useAutosave<T>(id: number, data: T, opts: { delay?: number; preview?: (d: T) => unknown } = {}) {
  const { delay = 700, preview } = opts
  const qc = useQueryClient()
  const [lastSaved, setLastSaved] = useState<T>(data)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const pending = useRef<{ data: T; lastSaved: T }>({ data, lastSaved: data })
  const previewRef = useRef(preview)

  useEffect(() => {
    pending.current = { data, lastSaved }
    previewRef.current = preview
  })

  const body = (d: T) => JSON.stringify({ data: { ...(d as object), preview: previewRef.current ? previewRef.current(d) : undefined } })

  useEffect(() => {
    if (data === lastSaved) return
    const t = setTimeout(async () => {
      setSaving(true)
      try {
        const res = await fetch(`/api/documents/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: body(data) })
        if (!res.ok) throw new Error(String(res.status))
        setLastSaved(data)
        setError(false)
      } catch {
        setError(true)
      } finally {
        setSaving(false)
      }
    }, delay)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- body() reads refs only
  }, [data, lastSaved, id, delay])

  // Flush unsaved changes when leaving the editor, and warn before closing the tab.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.data !== pending.current.lastSaved) e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      const { data: d, lastSaved: s } = pending.current
      if (d !== s) {
        fetch(`/api/documents/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: body(d), keepalive: true }).catch(() => undefined)
      }
      qc.invalidateQueries({ queryKey: ['documents'] })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on mount/unmount only
  }, [id])

  const status: SaveStatus = error ? 'error' : saving ? 'saving' : data === lastSaved ? 'saved' : 'unsaved'
  return status
}
