/**
 * Color math for the Colors tool (and later the Style Guide):
 *   - hex <-> RGB, WCAG 2 contrast ratios
 *   - OKLCH (perceptual color space) for natural-looking shade scales
 *   - "fix contrast": nudge a text color until it passes a WCAG level
 * Pure functions, no DOM - see lib/color.test.ts.
 */

export type RGB = [number, number, number] // 0..255
export type OKLCH = [number, number, number] // L 0..1, C 0..~0.4, H degrees

export function hexToRgb(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.replace(/./g, (c) => c + c)
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

export const isHex = (v: string) => hexToRgb(v) !== null
export const normalizeHex = (v: string) => {
  const rgb = hexToRgb(v)
  return rgb ? rgbToHex(rgb) : v
}

/* ---------------------------------------------------------------- WCAG */
const toLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

/** WCAG relative luminance (0 = black, 1 = white). */
export function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const ra = hexToRgb(a)
  const rb = hexToRgb(b)
  if (!ra || !rb) return 1
  const [l1, l2] = [luminance(ra), luminance(rb)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

export interface WcagResult {
  ratio: number
  aaNormal: boolean // body text
  aaLarge: boolean // 24px+, or 18.66px+ bold
  aaaNormal: boolean
  aaaLarge: boolean
  uiComponents: boolean // icons, borders, focus rings (WCAG 1.4.11)
}

export function wcag(fg: string, bg: string): WcagResult {
  const ratio = contrastRatio(fg, bg)
  return { ratio, aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5, uiComponents: ratio >= 3 }
}

/** Ratio formatted the way WCAG tools show it (truncated, not rounded up). */
export const formatRatio = (r: number) => `${(Math.floor(r * 100) / 100).toFixed(2)}:1`

/* --------------------------------------------------------------- OKLCH */
export function rgbToOklch(rgb: RGB): OKLCH {
  const [r, g, b] = rgb.map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const C = Math.sqrt(A * A + B * B)
  let H = (Math.atan2(B, A) * 180) / Math.PI
  if (H < 0) H += 360
  return [L, C, H]
}

/** OKLCH -> linear-light RGB (may be out of the sRGB gamut). */
function oklchToLinear([L, C, H]: OKLCH): [number, number, number] {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const inGamut = (lin: number[]) => lin.every((v) => v >= -0.0001 && v <= 1.0001)

/** OKLCH -> sRGB hex, reducing chroma (keeping lightness and hue) if out of gamut. */
export function oklchToHex([L, C, H]: OKLCH): string {
  let c = C
  let lin = oklchToLinear([L, c, H])
  if (!inGamut(lin)) {
    let lo = 0
    let hi = C
    for (let i = 0; i < 24; i++) {
      c = (lo + hi) / 2
      if (inGamut(oklchToLinear([L, c, H]))) lo = c
      else hi = c
    }
    c = lo
    lin = oklchToLinear([L, c, H])
  }
  return rgbToHex(lin.map((v) => fromLinear(Math.min(1, Math.max(0, v)))) as RGB)
}

/* ---------------------------------------------------------- shade scale */
export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
export type ShadeStep = (typeof SHADE_STEPS)[number]
/** Lightness per step, close to Tailwind v4's palettes. */
const L_TARGETS = [0.985, 0.955, 0.905, 0.835, 0.745, 0.655, 0.575, 0.495, 0.42, 0.355, 0.265]
/** Chroma multiplier per step: very light/dark shades are less saturated. */
const C_FACTOR = [0.12, 0.25, 0.48, 0.72, 0.9, 1, 1, 0.92, 0.8, 0.68, 0.55]

export interface Shade {
  step: ShadeStep
  hex: string
  isBase: boolean
}

/**
 * Tailwind-style 50–950 scale from one color. The input color is kept exactly
 * at the step whose lightness it's closest to (or at `anchor` if given).
 */
export function shadeScale(hex: string, anchor?: ShadeStep): Shade[] {
  const rgb = hexToRgb(hex)
  if (!rgb) return []
  const [L, C, H] = rgbToOklch(rgb)
  const ai =
    anchor !== undefined
      ? SHADE_STEPS.indexOf(anchor)
      : L_TARGETS.reduce((best, t, i) => (Math.abs(t - L) < Math.abs(L_TARGETS[best] - L) ? i : best), 0)
  const deltaL = L - L_TARGETS[ai]
  return SHADE_STEPS.map((step, i) => {
    if (i === ai) return { step, hex: normalizeHex(hex), isBase: true }
    // shift the whole scale toward the base, fading out toward the ends
    const weight = Math.max(0, 1 - Math.abs(i - ai) / SHADE_STEPS.length)
    const li = Math.min(0.995, Math.max(0.12, L_TARGETS[i] + deltaL * weight))
    const ci = C_FACTOR[ai] > 0 ? (C * C_FACTOR[i]) / C_FACTOR[ai] : C
    return { step, hex: oklchToHex([li, ci, H]), isBase: false }
  })
}

/* --------------------------------------------------------- fix contrast */
/**
 * The closest version of `fg` (same hue, adjusted lightness) that reaches
 * `target` contrast against `bg`. Returns null if even black/white can't.
 */
export function fixContrast(fg: string, bg: string, target = 4.5): string | null {
  const f = hexToRgb(fg)
  const b = hexToRgb(bg)
  if (!f || !b) return null
  if (contrastRatio(fg, bg) >= target) return normalizeHex(fg)
  const [L, C, H] = rgbToOklch(f)
  const tryDir = (darker: boolean): string | null => {
    const end = darker ? 0 : 1
    if (contrastRatio(oklchToHex([end, darker ? 0 : 0, H]), bg) < target) return null
    let lo = L
    let hi = end // lo fails, hi passes
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      if (contrastRatio(oklchToHex([mid, C, H]), bg) >= target) hi = mid
      else lo = mid
    }
    return oklchToHex([hi, C, H])
  }
  const bgIsLight = luminance(b) > 0.18
  return tryDir(bgIsLight) ?? tryDir(!bgIsLight)
}

/** Readable text color (black or white) for a background. */
export const onColor = (bg: string) => (contrastRatio('#000000', bg) >= contrastRatio('#ffffff', bg) ? '#000000' : '#ffffff')

/* --------------------------------------------------------------- export */
export function slugName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'color'
}

export function exportCssVars(name: string, shades: Shade[]): string {
  const n = slugName(name)
  return `:root {\n${shades.map((s) => `  --color-${n}-${s.step}: ${s.hex};`).join('\n')}\n}`
}

export function exportTailwind(name: string, shades: Shade[]): string {
  const n = slugName(name)
  return `@theme {\n${shades.map((s) => `  --color-${n}-${s.step}: ${s.hex};`).join('\n')}\n}`
}

/** W3C Design Tokens (DTCG) format. */
export function exportTokens(name: string, shades: Shade[]): string {
  const n = slugName(name)
  const group: Record<string, { $type: string; $value: string }> = {}
  for (const s of shades) group[String(s.step)] = { $type: 'color', $value: s.hex }
  return JSON.stringify({ color: { [n]: group } }, null, 2)
}
