/**
 * Tiny fetch wrapper for the Python API (proxied at /api by Vite in dev).
 * Errors from FastAPI ({"detail": ...}) are turned into readable messages.
 */
import { useAppStore } from './store'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface ValidationItem {
  loc?: (string | number)[]
  msg?: string
}

export async function errorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json()
    const d = body?.detail
    if (typeof d === 'string') return d
    if (Array.isArray(d)) {
      return (d as ValidationItem[])
        .map((e) => {
          const where = (e.loc ?? []).filter((p) => p !== 'body').join(' → ')
          return where ? `${where}: ${e.msg}` : String(e.msg)
        })
        .join('; ')
    }
  } catch {
    /* not JSON */
  }
  return `${res.status} ${res.statusText || 'Request failed'}`
}

/**
 * Every API call says which project you're working in, so the backend can put
 * shared things (presets, exports) in the right project's activity log.
 */
export function withProject(init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers)
  const pid = useAppStore.getState().projectId
  headers.set('X-Studio-Project', pid === null ? 'none' : String(pid))
  return { ...init, headers }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, withProject(init))
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export function postJson(body: unknown, method = 'POST'): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

/** POST multipart form and get back a binary file (image). */
export async function postForBlob(
  path: string,
  form: FormData,
): Promise<{ blob: Blob; warning: string | null; filename: string | null }> {
  const res = await fetch(path, { method: 'POST', body: form })
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
  const cd = res.headers.get('Content-Disposition') ?? ''
  const filename = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? null
  return { blob: await res.blob(), warning: res.headers.get('X-Studio-Warning'), filename }
}

/** URL of one output file of a job (path segments are encoded). */
export function jobFileUrl(jobId: string, path: string, download = false): string {
  return `/api/jobs/${jobId}/files/${path.split('/').map(encodeURIComponent).join('/')}${download ? '?download=true' : ''}`
}

/** Trigger a browser download for a Blob or URL. */
export function downloadFile(source: Blob | string, filename?: string) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  const a = document.createElement('a')
  a.href = url
  if (filename) a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  if (typeof source !== 'string') setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
