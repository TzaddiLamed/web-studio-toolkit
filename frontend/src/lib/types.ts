/** Shapes returned by the API. Keep in sync with backend/app (see docs/developer/API.md). */

export interface UploadedFile {
  index: number
  path: string
  size: number
}

export interface UploadResponse {
  upload_id: string
  files: UploadedFile[]
}

export type JobStatus = 'queued' | 'running' | 'done' | 'error'

export interface JobResultBase {
  index: number
  status: 'ok' | 'error'
  error?: string
  input_path: string
  input_bytes?: number
  warnings?: string[]
  upload_id?: string
}

export interface FileJobResult extends JobResultBase {
  output_path: string
  output_bytes: number
  width: number
  height: number
  format: string
  quality?: number | null
  target_met?: boolean
  /** Logo Prep: share of the image that is transparent (0–1). */
  transparent?: number
}

export interface Job<R = JobResultBase> {
  id: string
  tool: string
  project_id: number | null
  status: JobStatus
  total: number
  completed: number
  succeeded: number
  failed: number
  results: R[]
  summary: Record<string, number>
  /** Tool-specific output (snippets, CSS…). */
  extra: Record<string, unknown>
  error: string | null
  created_at: number
  finished_at: number | null
  download_url: string | null
}

export interface Preset {
  id: number
  tool: string
  name: string
  settings: Record<string, unknown>
  project_id: number | null
  pinned: boolean
}

export interface Project {
  id: number
  name: string
  created_at: string
  /** Archived projects are hidden from the project picker but keep their work. */
  archived: boolean
  archived_at: string | null
  /** How much belongs to the project (documents, job history, presets). */
  documents: number
  jobs: number
  presets: number
}

export interface FontOption {
  id: string
  name: string
}

export interface Health {
  status: string
  version: string
  features: { webp: boolean; avif: boolean; heic: boolean; svg: boolean; ai_background: boolean }
}
