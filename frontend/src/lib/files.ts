/**
 * Collecting files from inputs and drag-and-drop, including whole folders.
 * Every file keeps its relative path (e.g. "shoot/day1/IMG_01.jpg") so the
 * backend can preserve folder structure in the output ZIP.
 */

export interface PickedFile {
  file: File
  path: string
}

export type FileKind = 'image' | 'svg' | 'font' | 'other'

const IMAGE_EXT = ['jpg', 'jpeg', 'jfif', 'png', 'webp', 'avif', 'gif', 'bmp', 'tif', 'tiff', 'heic', 'heif']
const FONT_EXT = ['ttf', 'otf', 'woff', 'woff2']
const JUNK = new Set(['.ds_store', 'thumbs.db', 'desktop.ini'])

export function extension(name: string): string {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

export function fileKind(name: string): FileKind {
  const ext = extension(name)
  if (ext === 'svg') return 'svg'
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (FONT_EXT.includes(ext)) return 'font'
  return 'other'
}

export const isImage = (p: PickedFile) => fileKind(p.file.name) === 'image'
/** Raster images or SVGs (logos). */
export const isImageOrSvg = (p: PickedFile) => ['image', 'svg'].includes(fileKind(p.file.name))
export const isSvgFile = (p: PickedFile) => fileKind(p.file.name) === 'svg'
export const isFontFile = (p: PickedFile) => fileKind(p.file.name) === 'font'

/** `accept` attributes for file pickers. */
export const ACCEPT = {
  images: 'image/*,.heic,.heif,.avif',
  logos: 'image/*,.svg,.heic,.heif,.avif',
  svg: '.svg,image/svg+xml',
  fonts: '.ttf,.otf,.woff,.woff2',
}

function isJunk(name: string): boolean {
  const lower = name.toLowerCase()
  return JUNK.has(lower) || lower.startsWith('._')
}

/** From an <input type="file"> (with or without webkitdirectory). */
export function fromFileList(list: FileList | File[]): PickedFile[] {
  return Array.from(list)
    .filter((f) => !isJunk(f.name))
    .map((f) => ({ file: f, path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name }))
}

async function readEntry(entry: FileSystemEntry, out: PickedFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, err) => (entry as FileSystemFileEntry).file(ok, err))
    if (!isJunk(file.name)) out.push({ file, path: entry.fullPath.replace(/^\//, '') || file.name })
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    // readEntries returns results in batches; keep reading until empty.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, err) => reader.readEntries(ok, err))
      if (!batch.length) break
      for (const child of batch) await readEntry(child, out)
    }
  }
}

/** From a drop event: supports files and whole folders. */
export async function fromDataTransfer(dt: DataTransfer): Promise<PickedFile[]> {
  const items = Array.from(dt.items ?? [])
  const entries = items
    .map((it) => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => !!e)
  if (!entries.length) return fromFileList(dt.files)
  const out: PickedFile[] = []
  for (const e of entries) await readEntry(e, out)
  return out
}

/** Merge new files into a list, skipping exact duplicates (same path + size). */
export function mergeFiles(existing: PickedFile[], added: PickedFile[]): PickedFile[] {
  const key = (p: PickedFile) => `${p.path}::${p.file.size}`
  const seen = new Set(existing.map(key))
  return [...existing, ...added.filter((p) => !seen.has(key(p)) && seen.add(key(p)))]
}

export function totalSize(files: PickedFile[]): number {
  return files.reduce((n, f) => n + f.file.size, 0)
}
