/** Mirrors backend/app/tools/batch_optimizer/schemas.py */

export type ResizeMode = 'none' | 'fit' | 'cover' | 'contain' | 'exact' | 'percent'
export type OutputFormat = 'original' | 'jpeg' | 'png' | 'webp' | 'avif'

export interface BatchSettings {
  resize: {
    mode: ResizeMode
    width: number | null
    height: number | null
    percent: number
    allow_upscale: boolean
    background: string
  }
  format: OutputFormat
  quality: number
  target_kb: number | null
  png_colors: number | null
  strip_metadata: boolean
  keep_color_profile: boolean
  flatten_color: string
  rename_pattern: string
}

export const DEFAULT_SETTINGS: BatchSettings = {
  resize: { mode: 'none', width: null, height: null, percent: 100, allow_upscale: false, background: '#ffffff' },
  format: 'webp',
  quality: 80,
  target_kb: null,
  png_colors: null,
  strip_metadata: true,
  keep_color_profile: true,
  flatten_color: '#ffffff',
  rename_pattern: '{name}',
}

export const RESIZE_MODES: { value: ResizeMode; label: string; help: string }[] = [
  { value: 'none', label: 'Keep original size', help: 'No resizing.' },
  { value: 'fit', label: 'Fit inside (max width/height)', help: 'Shrinks to fit within the box, keeping proportions. Leave one side empty to only limit the other.' },
  { value: 'cover', label: 'Fill & crop (exact size)', help: 'Fills the exact size and crops the overflow from the center. Great for thumbnails.' },
  { value: 'contain', label: 'Fit & pad (exact size)', help: 'Fits inside the exact size and pads the rest with a background color.' },
  { value: 'exact', label: 'Stretch (exact size)', help: 'Forces the exact size. May distort the image.' },
  { value: 'percent', label: 'Scale by percent', help: 'e.g. 50% halves both dimensions.' },
]

export const FORMATS: { value: OutputFormat; label: string }[] = [
  { value: 'original', label: 'Keep original format' },
  { value: 'webp', label: 'WebP (best all-rounder)' },
  { value: 'avif', label: 'AVIF (smallest, slower)' },
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG (lossless, transparency)' },
]

/** Settings problems to show before running (the backend validates too). */
export function validate(s: BatchSettings): string | null {
  const { mode, width, height } = s.resize
  if (mode === 'fit' && !width && !height) return 'Enter a max width and/or height.'
  if ((mode === 'cover' || mode === 'contain' || mode === 'exact') && !(width && height)) return 'Enter both a width and a height.'
  return null
}
