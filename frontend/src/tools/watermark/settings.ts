/** Mirrors backend/app/tools/watermark/schemas.py */

export type Position =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right'
  | 'tiled'

export const GRID_POSITIONS: Position[] = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right']

export interface WatermarkSettings {
  kind: 'text' | 'logo'
  text: string
  font: string | null
  color: string
  outline: boolean
  opacity: number
  scale: number
  position: Position
  margin: number
  rotation: number
  tile_gap: number
  format: 'original' | 'jpeg' | 'png' | 'webp' | 'avif'
  quality: number
}

export const DEFAULTS: WatermarkSettings = {
  kind: 'text',
  text: 'PROOF',
  font: null,
  color: '#ffffff',
  outline: true,
  opacity: 0.4,
  scale: 0.25,
  position: 'bottom-right',
  margin: 0.03,
  rotation: -30,
  tile_gap: 1,
  format: 'original',
  quality: 85,
}
