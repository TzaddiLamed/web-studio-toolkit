import { api } from './api'
import type { PickedFile } from './files'
import type { UploadResponse } from './types'

const MAX_FILES_PER_CHUNK = 40
const MAX_BYTES_PER_CHUNK = 80 * 1024 * 1024

/** Split files into request-sized chunks (by count and by total bytes). */
export function chunkFiles(files: PickedFile[], maxFiles = MAX_FILES_PER_CHUNK, maxBytes = MAX_BYTES_PER_CHUNK) {
  const chunks: PickedFile[][] = []
  let current: PickedFile[] = []
  let bytes = 0
  for (const f of files) {
    if (current.length && (current.length >= maxFiles || bytes + f.file.size > maxBytes)) {
      chunks.push(current)
      current = []
      bytes = 0
    }
    current.push(f)
    bytes += f.file.size
  }
  if (current.length) chunks.push(current)
  return chunks
}

/**
 * Upload files (in chunks, so huge folders work) and return the upload id.
 * onProgress(doneFiles, totalFiles) is called after each chunk.
 */
export async function uploadFiles(
  files: PickedFile[],
  onProgress?: (done: number, total: number) => void,
): Promise<UploadResponse> {
  let uploadId: string | null = null
  let last: UploadResponse | null = null
  let done = 0
  onProgress?.(0, files.length)
  for (const chunk of chunkFiles(files)) {
    const form = new FormData()
    for (const f of chunk) {
      form.append('files', f.file, f.file.name)
      form.append('paths', f.path)
    }
    if (uploadId) form.append('upload_id', uploadId)
    last = await api<UploadResponse>('/api/uploads', { method: 'POST', body: form })
    uploadId = last.upload_id
    done += chunk.length
    onProgress?.(done, files.length)
  }
  if (!last) throw new Error('No files to upload')
  return last
}
