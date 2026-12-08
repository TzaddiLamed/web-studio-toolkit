/** Mirrors backend/app/tools/logo_prep/schemas.py */

export type BackgroundMode = 'keep' | 'auto' | 'color' | 'ai'
export type RecolorMode = 'none' | 'grayscale' | 'tint' | 'mono' | 'invert'

/** Background + color treatment (shared with Logo Cloud). */
export interface LogoLook {
  background: BackgroundMode
  key_color: string
  tolerance: number
  softness: number
  edges_only: boolean
  recolor: RecolorMode
  color: string
  opacity: number
}

export interface LogoPrepSettings extends LogoLook {
  trim: boolean
  padding: number
  format: 'auto' | 'png' | 'webp' | 'svg'
  svg_raster_size: number
}

export const LOOK_DEFAULTS: LogoLook = {
  background: 'auto',
  key_color: '#ffffff',
  tolerance: 12,
  softness: 35,
  edges_only: false,
  recolor: 'none',
  color: '#000000',
  opacity: 1,
}

export const DEFAULTS: LogoPrepSettings = { ...LOOK_DEFAULTS, trim: true, padding: 0, format: 'auto', svg_raster_size: 1024 }

/** Quick color choices for "Solid color" (logo clouds, footers, dark sections). */
export const MONO_SWATCHES = [
  { label: 'Black', color: '#000000' },
  { label: 'White', color: '#ffffff' },
  { label: 'Gray', color: '#6b7280' },
  { label: 'Light gray', color: '#9ca3af' },
]

/** Quick color choices for "Tint" (shades of one color). */
export const TINT_SWATCHES = [
  { label: 'Gold', color: '#c9a227' },
  { label: 'Navy', color: '#1e3a8a' },
  { label: 'Slate', color: '#475569' },
  { label: 'Sepia', color: '#8b5e34' },
]
