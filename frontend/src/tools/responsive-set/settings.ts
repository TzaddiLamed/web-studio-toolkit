/** Mirrors backend/app/tools/responsive_set/schemas.py */

export type SetFormat = 'avif' | 'webp' | 'jpeg' | 'png'

/** Browsers pick the first <source> they support, so modern formats go first. */
export const FORMAT_ORDER: SetFormat[] = ['avif', 'webp', 'jpeg', 'png']

export interface ResponsiveSettings {
  widths: number[]
  formats: SetFormat[]
  quality: Record<SetFormat, number>
  url_prefix: string
  sizes: string
  alt: string
  lazy: boolean
  include_lqip: boolean
  include_blurhash: boolean
}

export const DEFAULTS: ResponsiveSettings = {
  widths: [400, 800, 1200, 1600, 2400],
  formats: ['avif', 'webp', 'jpeg'],
  quality: { avif: 60, webp: 78, jpeg: 80, png: 100 },
  url_prefix: '/images/',
  sizes: '100vw',
  alt: '',
  lazy: true,
  include_lqip: true,
  include_blurhash: true,
}

/** Toggle a format while keeping the canonical (modern → fallback) order. */
export function toggleFormat(formats: SetFormat[], f: SetFormat): SetFormat[] {
  const next = formats.includes(f) ? formats.filter((x) => x !== f) : [...formats, f]
  return FORMAT_ORDER.filter((x) => next.includes(x))
}

/** Add a width (16–8000), keeping the list unique and sorted. */
export function addWidth(widths: number[], w: number | null): number[] {
  if (!w || w < 16 || w > 8000) return widths
  return [...new Set([...widths, Math.round(w)])].sort((a, b) => a - b)
}
