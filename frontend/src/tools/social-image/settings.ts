/** Mirrors backend/app/tools/social_image/schemas.py */

export interface SizePreset {
  id: string
  label: string
  width: number
  height: number
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'og', label: 'Open Graph: 1200×630', width: 1200, height: 630 },
  { id: 'x', label: 'X / Twitter: 1200×600', width: 1200, height: 600 },
  { id: 'square', label: 'Square: 1200×1200', width: 1200, height: 1200 },
]

export type ImageFormat = 'png' | 'jpeg' | 'webp'

export interface TemplateSettings {
  width: number
  height: number
  layout: 'left' | 'centered' | 'split'
  background: 'solid' | 'gradient' | 'image'
  color1: string
  color2: string
  gradient_direction: 'horizontal' | 'vertical' | 'diagonal'
  overlay_opacity: number
  eyebrow: string
  title: string
  subtitle: string
  text_color: string
  accent_color: string
  font: string | null
  title_max_size: number
  padding: number
  logo_position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  logo_height: number
  format: ImageFormat
  quality: number
}

export const TEMPLATE_DEFAULTS: TemplateSettings = {
  width: 1200,
  height: 630,
  layout: 'left',
  background: 'gradient',
  color1: '#0f172a',
  color2: '#1e40af',
  gradient_direction: 'diagonal',
  overlay_opacity: 0.55,
  eyebrow: 'yourstudio.com',
  title: 'Your headline goes here',
  subtitle: 'A short supporting line that tells people why to click.',
  text_color: '#ffffff',
  accent_color: '#38bdf8',
  font: null,
  title_max_size: 76,
  padding: 80,
  logo_position: 'bottom-left',
  logo_height: 56,
  format: 'png',
  quality: 90,
}
