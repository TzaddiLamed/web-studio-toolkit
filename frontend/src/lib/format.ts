/** Human-friendly formatting helpers. */

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || Number.isNaN(bytes)) return '–'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

/** Percent saved going from `before` to `after` bytes (negative = file grew). */
export function savedPercent(before: number, after: number): number {
  if (!before) return 0
  return Math.round((1 - after / before) * 1000) / 10
}

export function timeAgo(epochSeconds: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.round(now - epochSeconds))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

export function formatLabel(fmt: string): string {
  return fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase()
}
