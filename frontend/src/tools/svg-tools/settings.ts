/** Mirrors backend/app/tools/svg_tools/schemas.py */

export type SvgOutput = 'svg' | 'jsx' | 'tsx'

export interface SvgToolSettings {
  optimize: boolean
  precision: number
  remove_dimensions: boolean
  color_map: Record<string, string>
  current_color: boolean
  outputs: SvgOutput[]
  component_suffix: string
}

export const DEFAULTS: SvgToolSettings = {
  optimize: true,
  precision: 3,
  remove_dimensions: false,
  color_map: {},
  current_color: false,
  outputs: ['svg'],
  component_suffix: '',
}

/** Colors used across all files, most common first, without duplicates. */
export function mergeColors(lists: string[][]): string[] {
  const counts = new Map<string, number>()
  for (const list of lists) list.forEach((c, i) => counts.set(c, (counts.get(c) ?? 0) + (list.length - i)))
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
}

/** Only keep real changes (from !== to) in the color map sent to the server. */
export function changedColors(map: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(map).filter(([from, to]) => from.toLowerCase() !== to.toLowerCase()))
}

export function toggleOutput(outputs: SvgOutput[], o: SvgOutput): SvgOutput[] {
  const next = outputs.includes(o) ? outputs.filter((x) => x !== o) : [...outputs, o]
  return next.length ? next : outputs // at least one output
}
