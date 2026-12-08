/**
 * Wireframe document model.
 *
 *   Wireframe -> frames (one per breakpoint, laid out side by side)
 *     Frame   -> sections, stacked top to bottom automatically
 *       Section -> elements, positioned relative to the section's top-left
 *
 * All helpers are pure (return new objects) so undo/redo is simple.
 */
import { generateTypeScale, type TypeStyle, type TypeStyleId } from '../style-guide/model'

export type ElType = 'text' | 'box' | 'image' | 'button' | 'input' | 'icon' | 'avatar' | 'divider'
export type SectionTone = 'light' | 'muted' | 'dark'
export type Align = 'left' | 'center' | 'right'

export interface WfElement {
  id: string
  type: ElType
  x: number
  y: number
  w: number
  h: number
  text?: string
  textStyle?: TypeStyleId
  align?: Align
  variant?: 'primary' | 'secondary'
  /** Template role ("title", "cta"…): keeps your text when a layout is regenerated for another breakpoint. */
  role?: string
}

export interface WfSection {
  id: string
  kind: string // template id, e.g. "hero"
  name: string
  height: number
  tone: SectionTone
  elements: WfElement[]
}

export interface WfFrame {
  id: string
  name: string
  width: number
  sections: WfSection[]
}

export interface WfGrid {
  size: number // snap grid (px)
  snap: boolean
  showGrid: boolean
  showColumns: boolean
}

export interface WireframeData {
  version: 1
  frames: WfFrame[]
  grid: WfGrid
  styleGuideId: number | null
}

export const BREAKPOINTS = [
  { id: 'desktop', label: 'Desktop', width: 1440 },
  { id: 'laptop', label: 'Laptop', width: 1280 },
  { id: 'tablet', label: 'Tablet', width: 768 },
  { id: 'mobile', label: 'Mobile', width: 375 },
]

export const FRAME_GAP = 160
export const FRAME_LABEL_SPACE = 36

let n = 0
export const wid = (p = 'el') => `${p}-${Date.now().toString(36)}-${(n++).toString(36)}`

export function defaultWireframe(): WireframeData {
  return { version: 1, frames: [{ id: wid('frame'), name: 'Desktop', width: 1440, sections: [] }], grid: { size: 8, snap: true, showGrid: false, showColumns: true }, styleGuideId: null }
}

export function normalizeWireframe(raw: unknown): WireframeData {
  const d = defaultWireframe()
  const r = (raw ?? {}) as Partial<WireframeData>
  return {
    version: 1,
    frames: Array.isArray(r.frames) && r.frames.length ? r.frames : d.frames,
    grid: { ...d.grid, ...r.grid },
    styleGuideId: r.styleGuideId ?? null,
  }
}

/* ------------------------------------------------------------ geometry */

/** Column grid for a frame width: 12 columns on desktop, 8 on tablet, 4 on mobile. */
export function columnsFor(width: number) {
  const columns = width >= 1024 ? 12 : width >= 640 ? 8 : 4
  const gutter = width >= 1024 ? 24 : 16
  const margin = width >= 1280 ? 120 : width >= 1024 ? 64 : width >= 640 ? 32 : 20
  const content = width - margin * 2
  const colW = (content - gutter * (columns - 1)) / columns
  /** x of column `i` (0-based) and width of `span` columns. */
  const x = (i: number) => margin + i * (colW + gutter)
  const span = (s: number) => s * colW + (s - 1) * gutter
  return { columns, gutter, margin, colW, content, x, span }
}

export function sectionTops(frame: WfFrame): number[] {
  const tops: number[] = []
  let y = 0
  for (const s of frame.sections) {
    tops.push(y)
    y += s.height
  }
  return tops
}

export function frameHeight(frame: WfFrame): number {
  return Math.max(400, frame.sections.reduce((h, s) => h + s.height, 0))
}

/** Frames sit side by side on the canvas. */
export function frameOffsets(frames: WfFrame[]): number[] {
  const xs: number[] = []
  let x = 0
  for (const f of frames) {
    xs.push(x)
    x += f.width + FRAME_GAP
  }
  return xs
}

export function snap(v: number, size: number): number {
  return Math.round(v / size) * size
}

export const MIN_SECTION_HEIGHT = 64

/**
 * Section height while dragging its bottom resize handle to `bottom` (frame
 * units, relative to the section's top): snapped to the grid, never below the
 * minimum, and never cutting off an element.
 */
export function resizedSectionHeight(section: Pick<WfSection, 'elements'>, bottom: number, gridSize: number): number {
  return Math.max(MIN_SECTION_HEIGHT, snap(bottom, gridSize), ...section.elements.map((el) => el.y + el.h))
}

/* ---------------------------------------------------------- typography */

export function typeScaleFor(styles: TypeStyle[] | null): Record<TypeStyleId, TypeStyle> {
  const list = styles?.length ? styles : generateTypeScale(16, 1.25)
  return Object.fromEntries(list.map((t) => [t.id, t])) as Record<TypeStyleId, TypeStyle>
}

/** Estimated height of wrapped text (keeps selection boxes and snapping honest). */
export function estimateTextHeight(text: string, size: number, lineHeight: number, width: number): number {
  const charsPerLine = Math.max(1, Math.floor(width / (size * 0.52)))
  const lines = text.split('\n').reduce((sum, para) => sum + Math.max(1, Math.ceil(para.length / charsPerLine)), 0)
  return Math.ceil(lines * size * lineHeight)
}

/* ----------------------------------------------------------- selection */

export type Selection = { kind: 'frame'; frameId: string } | { kind: 'section'; frameId: string; sectionId: string } | { kind: 'element'; frameId: string; sectionId: string; elementId: string } | null

export function getFrame(d: WireframeData, frameId: string) {
  return d.frames.find((f) => f.id === frameId) ?? null
}
export function getSection(d: WireframeData, frameId: string, sectionId: string) {
  return getFrame(d, frameId)?.sections.find((s) => s.id === sectionId) ?? null
}
export function getElement(d: WireframeData, sel: Selection) {
  if (sel?.kind !== 'element') return null
  return getSection(d, sel.frameId, sel.sectionId)?.elements.find((e) => e.id === sel.elementId) ?? null
}

/* ------------------------------------------------------------ updates */

export function updateFrame(d: WireframeData, frameId: string, fn: (f: WfFrame) => WfFrame): WireframeData {
  return { ...d, frames: d.frames.map((f) => (f.id === frameId ? fn(f) : f)) }
}

export function updateSection(d: WireframeData, frameId: string, sectionId: string, fn: (s: WfSection) => WfSection): WireframeData {
  return updateFrame(d, frameId, (f) => ({ ...f, sections: f.sections.map((s) => (s.id === sectionId ? fn(s) : s)) }))
}

export function updateElement(d: WireframeData, frameId: string, sectionId: string, elementId: string, fn: (e: WfElement) => WfElement): WireframeData {
  return updateSection(d, frameId, sectionId, (s) => ({ ...s, elements: s.elements.map((e) => (e.id === elementId ? fn(e) : e)) }))
}

export function insertSection(d: WireframeData, frameId: string, section: WfSection, afterId: string | null): WireframeData {
  return updateFrame(d, frameId, (f) => {
    const i = afterId ? f.sections.findIndex((s) => s.id === afterId) : -1
    const at = i >= 0 ? i + 1 : f.sections.length
    return { ...f, sections: [...f.sections.slice(0, at), section, ...f.sections.slice(at)] }
  })
}

export function moveSection(d: WireframeData, frameId: string, sectionId: string, dir: -1 | 1): WireframeData {
  return updateFrame(d, frameId, (f) => {
    const i = f.sections.findIndex((s) => s.id === sectionId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= f.sections.length) return f
    const s = [...f.sections]
    ;[s[i], s[j]] = [s[j], s[i]]
    return { ...f, sections: s }
  })
}

export function removeSection(d: WireframeData, frameId: string, sectionId: string): WireframeData {
  return updateFrame(d, frameId, (f) => ({ ...f, sections: f.sections.filter((s) => s.id !== sectionId) }))
}

export function removeElement(d: WireframeData, frameId: string, sectionId: string, elementId: string): WireframeData {
  return updateSection(d, frameId, sectionId, (s) => ({ ...s, elements: s.elements.filter((e) => e.id !== elementId) }))
}

export function cloneSection(s: WfSection): WfSection {
  return { ...s, id: wid('sec'), elements: s.elements.map((e) => ({ ...e, id: wid() })) }
}

/** Keep an element fully inside its section (and the frame width). */
export function clampElement(e: WfElement, frameWidth: number, sectionHeight: number): WfElement {
  const w = Math.min(e.w, frameWidth)
  const h = Math.min(e.h, sectionHeight)
  return { ...e, w, h, x: Math.min(Math.max(0, e.x), frameWidth - w), y: Math.min(Math.max(0, e.y), sectionHeight - h) }
}

export function previewOf(d: WireframeData, thumbnail: string | null) {
  return { frames: d.frames.map((f) => `${f.name} ${f.width}`), sections: d.frames[0]?.sections.map((s) => s.name).slice(0, 8) ?? [], thumbnail }
}
