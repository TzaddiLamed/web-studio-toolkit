import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, ApiError, errorMessage, postJson } from './api'
import { mergeFiles, type PickedFile } from './files'
import { useAppStore } from './store'
import type { FontOption, Health, Job, Preset, Project } from './types'
import { getTool } from '../tools/registry'
import { toastJobFinished } from './jobToast'
import { toast, toastError } from './toast'
import { uploadFiles } from './uploads'

/* ------------------------------------------------------------------ jobs */

/** Poll a job every 500 ms until it finishes. A toast says how it went (only for jobs seen running). */
export function useJob<R>(jobId: string | null) {
  const qc = useQueryClient()
  const projectId = useAppStore((s) => s.projectId)
  return useQuery({
    // A job from another project (old link, Back button) is never shown here
    select: (job: Job<R>) => ((job.project_id ?? null) === projectId ? job : undefined),
    queryKey: ['job', jobId],
    queryFn: async () => {
      const before = qc.getQueryData<Job<R>>(['job', jobId])
      let job: Job<R>
      try {
        job = await api<Job<R>>(`/api/jobs/${jobId}`)
      } catch (e) {
        // e.g. opened from Activity after the files were cleaned up
        if (e instanceof ApiError && e.status === 404) toast.warning("Those results aren't available anymore", { description: e.message })
        throw e
      }
      const wasRunning = before && (before.status === 'queued' || before.status === 'running')
      if (wasRunning && (job.status === 'done' || job.status === 'error')) {
        toastJobFinished(job as unknown as Job)
        qc.invalidateQueries({ queryKey: ['jobs'] })
      }
      return job
    },
    enabled: !!jobId,
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 3,
    refetchInterval: (q) => {
      const s = q.state.data?.status
      return s === 'done' || s === 'error' || q.state.error ? false : 500
    },
  })
}

/**
 * Recent jobs for the ACTIVE project ("No project" = jobs not in any project).
 * Polls quickly while something is running.
 */
export function useJobs(limit = 10) {
  const projectId = useAppStore((s) => s.projectId)
  return useQuery({
    queryKey: ['jobs', projectId ?? 'none', limit],
    queryFn: () => api<Job[]>(`/api/jobs?limit=${limit}&project=${projectId ?? 'none'}`),
    refetchInterval: (q) => (q.state.data?.some((j) => j.status === 'running' || j.status === 'queued') ? 1000 : 2000),
  })
}

/**
 * The current job id, kept in the URL (?job=...) so results survive a page
 * refresh and the Jobs tray can link straight to them.
 */
export function useJobParam(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams()
  const jobId = params.get('job')
  const setJobId = useCallback(
    (id: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (id) next.set('job', id)
          else next.delete('job')
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return [jobId, setJobId]
}

/* ------------------------------------------------------------- file sets */

/**
 * Files dropped on the Dashboard for the tool being opened. Read once on
 * mount (as initial state), then cleared from the store.
 */
export function usePendingFiles(): PickedFile[] {
  const [initial] = useState(() => useAppStore.getState().pendingFiles ?? [])
  useEffect(() => {
    useAppStore.getState().setPendingFiles(null)
  }, [])
  return initial
}

export interface UploadState {
  active: boolean
  done: number
  total: number
}

/**
 * Holds the files a tool will process and uploads them on demand.
 * The upload is reused until the file list changes, so re-running a tool with
 * different settings doesn't re-upload anything.
 */
export function useFileSet(accept: (p: PickedFile) => boolean = () => true) {
  const pending = usePendingFiles()
  const [files, setFilesState] = useState<PickedFile[]>(() => pending.filter(accept))
  const [rejected, setRejected] = useState(() => pending.length - pending.filter(accept).length)
  const [upload, setUpload] = useState<UploadState>({ active: false, done: 0, total: 0 })
  const uploadIdRef = useRef<string | null>(null)
  const inFlight = useRef<Promise<string> | null>(null)

  const add = useCallback(
    (added: PickedFile[], replace = false) => {
      const ok = added.filter(accept)
      setRejected(added.length - ok.length)
      uploadIdRef.current = null
      inFlight.current = null
      setFilesState((prev) => (replace ? ok : mergeFiles(prev, ok)))
    },
    [accept],
  )

  const remove = useCallback((path: string) => {
    uploadIdRef.current = null
    setFilesState((prev) => prev.filter((f) => f.path !== path))
  }, [])

  const clear = useCallback(() => {
    uploadIdRef.current = null
    setRejected(0)
    setFilesState([])
  }, [])

  const ensureUploaded = useCallback((): Promise<string> => {
    if (uploadIdRef.current) return Promise.resolve(uploadIdRef.current)
    if (inFlight.current) return inFlight.current // one upload, even if asked twice at once
    setUpload({ active: true, done: 0, total: files.length })
    const p = uploadFiles(files, (done, total) => setUpload({ active: true, done, total }))
      .then((res) => {
        uploadIdRef.current = res.upload_id
        return res.upload_id
      })
      .finally(() => {
        inFlight.current = null
        setUpload((u) => ({ ...u, active: false }))
      })
    inFlight.current = p
    return p
  }, [files])

  return { files, add, remove, clear, rejected, upload, ensureUploaded }
}

/**
 * Everything a job-based tool page needs: upload the files (if needed), start
 * the job with the active project, and follow its progress.
 *
 *   const tool = useToolJob<MyResult>('my-tool', fileSet)
 *   tool.run(settings)             // POST /api/tools/my-tool {upload_id, settings, project_id}
 *   tool.run(settings, { logo_upload_id })   // extra body fields
 */
export function useToolJob<R>(toolId: string, fileSet: { ensureUploaded: () => Promise<string> }) {
  const [jobId, setJobId] = useJobParam()
  const job = useJob<R>(jobId)
  const projectId = useAppStore((s) => s.projectId)
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const run = useCallback(
    async (settings: object, extraBody: Record<string, unknown> = {}) => {
      setError(null)
      setStarting(true)
      try {
        const uploadId = await fileSet.ensureUploaded()
        const started = await api<Job>(`/api/tools/${toolId}`, postJson({ upload_id: uploadId, settings, project_id: projectId, ...extraBody }))
        // Seed the cache with the just-started job, so even a job that's done by
        // the first poll counts as "seen running" and gets its result toast.
        qc.setQueryData(['job', started.id], started)
        setJobId(started.id)
        qc.invalidateQueries({ queryKey: ['jobs'] }) // show it in the Jobs tray right away
      } catch (e) {
        setError((e as Error).message)
        toastError(`Couldn't start ${getTool(toolId)?.name ?? 'the job'}`, e)
      } finally {
        setStarting(false)
      }
    },
    [fileSet, toolId, projectId, setJobId, qc],
  )
  const running = job.data?.status === 'running' || job.data?.status === 'queued'
  return { job, jobId, run, error, starting, running }
}

/**
 * Like useToolJob, for tools that send their input as a form instead of an
 * upload (Social / OG Image: one image, or a template + optional background/
 * logo). The job is tagged with the active project, kept in the URL (?job=),
 * shown in the Jobs tray, and toasted when it finishes.
 *
 *   const social = useFormJob<FileJobResult>('social-image')
 *   await social.start('/api/tools/social-image/crop-job', form)
 */
export function useFormJob<R>(toolId: string) {
  const [jobId, setJobId] = useJobParam()
  const job = useJob<R>(jobId)
  const projectId = useAppStore((s) => s.projectId)
  const qc = useQueryClient()
  const [starting, setStarting] = useState(false)

  const start = useCallback(
    async (path: string, form: FormData) => {
      setStarting(true)
      try {
        if (projectId !== null) form.set('project_id', String(projectId))
        const started = await api<Job>(path, { method: 'POST', body: form })
        qc.setQueryData(['job', started.id], started) // counts as "seen running" for the result toast
        setJobId(started.id)
        qc.invalidateQueries({ queryKey: ['jobs'] })
        return started
      } catch (e) {
        toastError(`Couldn't start ${getTool(toolId)?.name ?? 'the job'}`, e)
        throw e
      } finally {
        setStarting(false)
      }
    },
    [projectId, qc, setJobId, toolId],
  )
  const running = job.data?.status === 'running' || job.data?.status === 'queued'
  return { job, jobId, start, starting, running }
}

/* --------------------------------------------------------------- presets */

export function usePresets(tool: string) {
  const qc = useQueryClient()
  const projectId = useAppStore((s) => s.projectId)
  const key = ['presets', tool]
  const list = useQuery({ queryKey: key, queryFn: () => api<Preset[]>(`/api/presets?tool=${encodeURIComponent(tool)}`) })
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: key })
    qc.invalidateQueries({ queryKey: ['presets', 'all'] })
  }
  const save = useMutation({
    mutationFn: (p: { name: string; settings: object }) =>
      api<Preset>('/api/presets', postJson({ tool, name: p.name, settings: p.settings, project_id: projectId })),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: (p: { id: number; settings?: object; pinned?: boolean; name?: string }) =>
      api<Preset>(`/api/presets/${p.id}`, postJson({ settings: p.settings, pinned: p.pinned, name: p.name }, 'PATCH')),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (id: number) => api<void>(`/api/presets/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { list, save, update, remove }
}

export function useAllPresets() {
  return useQuery({ queryKey: ['presets', 'all'], queryFn: () => api<Preset[]>('/api/presets') })
}

/* ------------------------------------------------------------------ misc */

export function useFonts() {
  return useQuery({ queryKey: ['fonts'], queryFn: () => api<FontOption[]>('/api/fonts'), staleTime: Infinity })
}

/**
 * Active (not archived) projects, for the picker. If the remembered active
 * project is no longer in the list (archived or deleted elsewhere), it falls
 * back to "No project" so new work isn't tagged with a hidden project.
 */
export function useProjects() {
  return useQuery({
    queryKey: ['projects', 'active'],
    queryFn: async () => {
      const list = await api<Project[]>('/api/projects')
      const { projectId, setProjectId } = useAppStore.getState()
      if (projectId !== null && !list.some((p) => p.id === projectId)) setProjectId(null)
      return list
    },
  })
}

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/api/health'), retry: 1, refetchInterval: 15_000 })
}

/** Returns `value` after it has stopped changing for `delay` ms. */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

/** An object URL for a File/Blob that is revoked automatically. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
  useEffect(() => {
    if (!url) return
    // React StrictMode (dev) runs effect → cleanup → effect on mount. Revoking
    // right away in the cleanup would kill a URL that's still on screen, so the
    // revoke is delayed and cancelled if the same URL is used again.
    const pending = pendingRevokes.get(url)
    if (pending) {
      clearTimeout(pending)
      pendingRevokes.delete(url)
    }
    return () => {
      pendingRevokes.set(
        url,
        setTimeout(() => {
          URL.revokeObjectURL(url)
          pendingRevokes.delete(url)
        }, 1000),
      )
    }
  }, [url])
  return url
}
const pendingRevokes = new Map<string, ReturnType<typeof setTimeout>>()

/** The X-Studio-Warning header: a JSON list or a plain message. */
export function parseWarnings(header: string | null | undefined): string[] {
  if (!header) return []
  try {
    const v = JSON.parse(header)
    return Array.isArray(v) ? v.map(String) : [String(v)]
  } catch {
    return [header]
  }
}

/** Stable identity for a File, for use in query keys. */
export function fileKey(f: File | null | undefined): string | null {
  return f ? `${f.name}:${f.size}:${f.lastModified}` : null
}

/**
 * Live image preview from a POST endpoint. Re-renders only after settings
 * stop changing (debounced) and keeps showing the previous image while the
 * next one loads. `build` returns the FormData, or null to show nothing.
 */
export function useImagePreview(key: unknown[], url: string, build: () => FormData | null) {
  const debouncedKey = useDebounced(key, 300)
  const query = useQuery({
    queryKey: ['preview', url, ...debouncedKey],
    queryFn: async ({ signal }) => {
      const form = build()
      if (!form) return null
      const res = await fetch(url, { method: 'POST', body: form, signal })
      if (!res.ok) throw new Error(await errorMessage(res))
      const transparent = res.headers.get('X-Studio-Transparent')
      return { blob: await res.blob(), warning: res.headers.get('X-Studio-Warning'), transparent: transparent === null ? null : Number(transparent) }
    },
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: Infinity,
  })
  return {
    ...query,
    url: useObjectUrl(query.data?.blob),
    warnings: parseWarnings(query.data?.warning),
    /** Share (0–1) of the result that is transparent, when the endpoint reports it. */
    transparent: query.data?.transparent ?? null,
  }
}
