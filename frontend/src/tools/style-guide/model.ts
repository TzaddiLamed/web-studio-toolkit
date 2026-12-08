/**
 * Style Guide data model + derived values (shade scales, type scale, semantic
 * tokens, contrast audit). Pure functions; see style-guide.test.ts.
 */
import { contrastRatio, isHex, normalizeHex, shadeScale, type Shade, type ShadeStep } from '../../lib/color'

export type ColorRole = 'primary' | 'secondary' | 'accent' | 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'custom'

export interface ColorToken {
  id: string
  name: string // used in token names: "primary" -> --color-primary-500
  role: ColorRole
  hex: string
  scale: boolean // generate 50–950 shades
  usage: string // short guidance, e.g. "Buttons, links, focus"
}

/** Reference to a palette shade ("primary.600") or a raw hex value. */
export type ColorRef = string

export type SemanticKey = 'background' | 'surface' | 'text' | 'textMuted' | 'border' | 'action' | 'actionText' | 'focus'

export type TypeStyleId = 'display' | 'h1' | 'h2' | 'h3' | 'h4' | 'bodyLg' | 'body' | 'small' | 'caption'

export interface TypeStyle {
  id: TypeStyleId
  label: string
  size: number // px
  lineHeight: number // unitless
  weight: number
  letterSpacing: number // em
  font: 'heading' | 'body'
  usage: string
}

export type RadiusKey = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full'
export type ShadowKey = 'sm' | 'md' | 'lg'

export interface StyleGuideData {
  version: 1
  brand: { name: string; tagline: string; description: string; voice: string[]; voiceNotes: string }
  colors: ColorToken[]
  semantic: Record<SemanticKey, ColorRef>
  typography: {
    headingFont: string
    bodyFont: string
    monoFont: string
    loadGoogleFonts: boolean
    baseSize: number
    ratio: number
    autoScale: boolean
    styles: TypeStyle[]
  }
  spacing: { base: number; steps: number[] } // tokens = base * step
  radii: Record<RadiusKey, number>
  shadows: Record<ShadowKey, string>
  breakpoints: { sm: number; md: number; lg: number; xl: number; '2xl': number }
  components: {
    button: { radius: RadiusKey; paddingX: number; paddingY: number; weight: number }
    input: { radius: RadiusKey; height: number }
    card: { radius: RadiusKey; shadow: ShadowKey | 'none'; padding: number }
  }
  rules: { do: string[]; dont: string[]; accessibility: string; content: string }
}

export const SEMANTIC_LABELS: Record<SemanticKey, { label: string; usage: string }> = {
  background: { label: 'Background', usage: 'Page background' },
  surface: { label: 'Surface', usage: 'Cards, panels, inputs' },
  text: { label: 'Text', usage: 'Body text and headings' },
  textMuted: { label: 'Muted text', usage: 'Secondary text, captions, placeholders' },
  border: { label: 'Border', usage: 'Dividers, input and card borders' },
  action: { label: 'Action', usage: 'Primary buttons, links' },
  actionText: { label: 'Text on action', usage: 'Text/icons on primary buttons' },
  focus: { label: 'Focus ring', usage: 'Keyboard focus outline' },
}

export const TYPE_RATIOS = [
  { value: 1.125, label: '1.125: Major second (subtle)' },
  { value: 1.2, label: '1.2: Minor third' },
  { value: 1.25, label: '1.25: Major third (balanced)' },
  { value: 1.333, label: '1.333: Perfect fourth' },
  { value: 1.5, label: '1.5: Perfect fifth (dramatic)' },
]

/** How each type style relates to the base size (powers of the ratio). */
const SCALE_STEPS: Record<TypeStyleId, { exp: number; lh: number; weight: number; font: 'heading' | 'body'; label: string; usage: string; ls: number }> = {
  display: { exp: 5, lh: 1.05, weight: 800, font: 'heading', label: 'Display', usage: 'Hero headlines, one per page', ls: -0.02 },
  h1: { exp: 4, lh: 1.1, weight: 700, font: 'heading', label: 'Heading 1', usage: 'Page titles', ls: -0.02 },
  h2: { exp: 3, lh: 1.2, weight: 700, font: 'heading', label: 'Heading 2', usage: 'Section titles', ls: -0.01 },
  h3: { exp: 2, lh: 1.25, weight: 600, font: 'heading', label: 'Heading 3', usage: 'Card and sub-section titles', ls: 0 },
  h4: { exp: 1, lh: 1.3, weight: 600, font: 'heading', label: 'Heading 4', usage: 'Small headings, labels', ls: 0 },
  bodyLg: { exp: 0.5, lh: 1.6, weight: 400, font: 'body', label: 'Body large', usage: 'Intros, lead paragraphs', ls: 0 },
  body: { exp: 0, lh: 1.6, weight: 400, font: 'body', label: 'Body', usage: 'Default text', ls: 0 },
  small: { exp: -1, lh: 1.5, weight: 400, font: 'body', label: 'Small', usage: 'Secondary info, helper text', ls: 0 },
  caption: { exp: -2, lh: 1.4, weight: 500, font: 'body', label: 'Caption', usage: 'Captions, labels, fine print', ls: 0.01 },
}
export const TYPE_ORDER: TypeStyleId[] = ['display', 'h1', 'h2', 'h3', 'h4', 'bodyLg', 'body', 'small', 'caption']

/** A modular type scale: size = base * ratio^step, rounded to whole pixels. */
export function generateTypeScale(baseSize: number, ratio: number): TypeStyle[] {
  return TYPE_ORDER.map((id) => {
    const s = SCALE_STEPS[id]
    return { id, label: s.label, size: Math.max(10, Math.round(baseSize * ratio ** s.exp)), lineHeight: s.lh, weight: s.weight, letterSpacing: s.ls, font: s.font, usage: s.usage }
  })
}

let counter = 0
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function defaultStyleGuide(name = 'My Brand'): StyleGuideData {
  return {
    version: 1,
    brand: { name, tagline: '', description: '', voice: ['Clear', 'Friendly', 'Confident'], voiceNotes: '' },
    colors: [
      { id: 'primary', name: 'primary', role: 'primary', hex: '#2563eb', scale: true, usage: 'Buttons, links, key actions' },
      { id: 'accent', name: 'accent', role: 'accent', hex: '#f59e0b', scale: true, usage: 'Highlights, badges, illustrations' },
      { id: 'neutral', name: 'neutral', role: 'neutral', hex: '#64748b', scale: true, usage: 'Text, borders, backgrounds' },
      { id: 'success', name: 'success', role: 'success', hex: '#16a34a', scale: true, usage: 'Success states' },
      { id: 'danger', name: 'danger', role: 'danger', hex: '#dc2626', scale: true, usage: 'Errors, destructive actions' },
    ],
    semantic: {
      background: '#ffffff',
      surface: 'neutral.50',
      text: 'neutral.900',
      textMuted: 'neutral.600',
      border: 'neutral.200',
      action: 'primary.600',
      actionText: '#ffffff',
      focus: 'primary.500',
    },
    typography: {
      headingFont: 'Inter',
      bodyFont: 'Inter',
      monoFont: 'JetBrains Mono',
      loadGoogleFonts: true,
      baseSize: 16,
      ratio: 1.25,
      autoScale: true,
      styles: generateTypeScale(16, 1.25),
    },
    spacing: { base: 4, steps: [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32] },
    radii: { none: 0, sm: 4, md: 8, lg: 12, xl: 20, full: 9999 },
    shadows: {
      sm: '0 1px 2px 0 rgb(15 23 42 / 0.06)',
      md: '0 4px 12px -2px rgb(15 23 42 / 0.10)',
      lg: '0 12px 32px -8px rgb(15 23 42 / 0.18)',
    },
    breakpoints: { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 },
    components: {
      button: { radius: 'md', paddingX: 20, paddingY: 10, weight: 600 },
      input: { radius: 'md', height: 44 },
      card: { radius: 'lg', shadow: 'md', padding: 24 },
    },
    rules: {
      do: ['Use the type scale; never set arbitrary font sizes', 'Use spacing tokens for all margins and padding', 'Keep one primary action per view'],
      dont: ['Hard-code hex colors in components', 'Use more than two typefaces', 'Put body text on accent colors'],
      accessibility: 'All text must meet WCAG AA contrast (4.5:1, or 3:1 for large text). Every interactive element needs a visible focus state.',
      content: '',
    },
  }
}

/** Fill in anything missing (older documents / partial imports). */
export function normalizeStyleGuide(raw: unknown): StyleGuideData {
  const d = defaultStyleGuide()
  const r = (raw ?? {}) as Partial<StyleGuideData>
  return {
    ...d,
    ...r,
    version: 1,
    brand: { ...d.brand, ...r.brand },
    colors: Array.isArray(r.colors) && r.colors.length ? r.colors : d.colors,
    semantic: { ...d.semantic, ...r.semantic },
    typography: { ...d.typography, ...r.typography, styles: r.typography?.styles?.length ? r.typography.styles : d.typography.styles },
    spacing: { ...d.spacing, ...r.spacing },
    radii: { ...d.radii, ...r.radii },
    shadows: { ...d.shadows, ...r.shadows },
    breakpoints: { ...d.breakpoints, ...r.breakpoints },
    components: {
      button: { ...d.components.button, ...r.components?.button },
      input: { ...d.components.input, ...r.components?.input },
      card: { ...d.components.card, ...r.components?.card },
    },
    rules: { ...d.rules, ...r.rules },
  }
}

/* ------------------------------------------------------------- derived */

export function tokenName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'color'
}

/** Each color with its shade scale (or just the base when scale is off). */
export function palette(data: StyleGuideData): { token: ColorToken; key: string; shades: Shade[] }[] {
  return data.colors
    .filter((c) => isHex(c.hex))
    .map((c) => ({
      token: c,
      key: tokenName(c.name),
      shades: c.scale ? shadeScale(c.hex) : [{ step: 500 as ShadeStep, hex: normalizeHex(c.hex), isBase: true }],
    }))
}

/** "primary.600" -> hex (raw hex passes through). Unknown refs -> null. */
export function resolveColor(data: StyleGuideData, ref: ColorRef): string | null {
  if (isHex(ref)) return normalizeHex(ref)
  const [name, step] = ref.split('.')
  const p = palette(data).find((x) => x.key === name)
  if (!p) return null
  if (!step) return p.shades.find((s) => s.isBase)?.hex ?? null
  return p.shades.find((s) => String(s.step) === step)?.hex ?? (p.token.scale ? null : p.shades[0].hex)
}

export function resolvedSemantic(data: StyleGuideData): Record<SemanticKey, string> {
  const out = {} as Record<SemanticKey, string>
  for (const k of Object.keys(SEMANTIC_LABELS) as SemanticKey[]) out[k] = resolveColor(data, data.semantic[k]) ?? '#ff00ff'
  return out
}

/** The type styles to use (auto-generated from base/ratio, or the edited ones). */
export function typeStyles(data: StyleGuideData): TypeStyle[] {
  return data.typography.autoScale ? generateTypeScale(data.typography.baseSize, data.typography.ratio) : data.typography.styles
}

export function spacingTokens(data: StyleGuideData): { step: number; px: number }[] {
  return data.spacing.steps.map((step) => ({ step, px: step * data.spacing.base }))
}

export interface ContrastCheck {
  label: string
  fg: string
  bg: string
  ratio: number
  required: number
  pass: boolean
}

/** The color pairs that matter most, checked against WCAG AA. */
export function contrastAudit(data: StyleGuideData): ContrastCheck[] {
  const s = resolvedSemantic(data)
  const pairs: [string, string, string, number][] = [
    ['Text on background', s.text, s.background, 4.5],
    ['Muted text on background', s.textMuted, s.background, 4.5],
    ['Text on surface', s.text, s.surface, 4.5],
    ['Button text on action color', s.actionText, s.action, 4.5],
    ['Action color (links) on background', s.action, s.background, 4.5],
    ['Border on background (UI)', s.border, s.background, 1.2],
    ['Focus ring on background', s.focus, s.background, 3],
  ]
  return pairs.map(([label, fg, bg, required]) => {
    const ratio = contrastRatio(fg, bg)
    return { label, fg, bg, ratio, required, pass: ratio >= required }
  })
}

export function fontStack(name: string, kind: 'sans' | 'mono' = 'sans'): string {
  const fallback = kind === 'mono' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
  const n = name.trim()
  return n ? `"${n.replace(/"/g, '')}", ${fallback}` : fallback
}

export function googleFontsUrl(data: StyleGuideData): string | null {
  const families = [...new Set([data.typography.headingFont, data.typography.bodyFont, data.typography.monoFont].map((f) => f.trim()).filter(Boolean))]
  if (!families.length) return null
  const weights = [...new Set(typeStyles(data).map((t) => t.weight).concat([400, 700]))].sort((a, b) => a - b).join(';')
  return `https://fonts.googleapis.com/css2?${families.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@${weights}`).join('&')}&display=swap`
}

/** Small summary stored with the document for list cards. */
export function previewOf(data: StyleGuideData) {
  return { swatches: palette(data).map((p) => p.shades.find((s) => s.isBase)?.hex ?? p.token.hex).slice(0, 8), headingFont: data.typography.headingFont }
}

/** Colors for the Social / OG template when "use style guide" is picked. */
export function socialColors(data: StyleGuideData) {
  const action = resolveColor(data, 'primary.900') ?? resolveColor(data, data.semantic.action) ?? '#0f172a'
  const second = resolveColor(data, 'primary.600') ?? action
  const accentKey = palette(data).find((p) => p.token.role === 'accent')?.key
  const accent = (accentKey && resolveColor(data, `${accentKey}.300`)) ?? resolveColor(data, 'primary.300') ?? '#38bdf8'
  return { color1: action, color2: second, text_color: '#ffffff', accent_color: accent, headingFont: data.typography.headingFont }
}
