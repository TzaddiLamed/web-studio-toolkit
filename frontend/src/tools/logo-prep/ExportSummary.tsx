import { CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import type { LogoPrepSettings } from './settings'

type Tone = 'ok' | 'info' | 'warn'

/**
 * "What you'll get" box: tells you at a glance whether the export will have a
 * transparent background, confirmed against the live preview.
 */
export function ExportSummary({
  settings,
  hasSvg,
  hasRaster,
  previewName,
  previewTransparent,
}: {
  settings: LogoPrepSettings
  hasSvg: boolean
  hasRaster: boolean
  previewName: string | null
  previewTransparent: number | null
}) {
  const lines: { tone: Tone; text: ReactNode }[] = []
  const removing = settings.background !== 'keep'
  const pct = previewTransparent === null ? null : Math.round(previewTransparent * 100)

  if (removing) {
    lines.push({ tone: 'ok', text: <>Background will be <strong>removed</strong>: the exported files are transparent.</> })
  } else {
    lines.push({ tone: 'info', text: <>Background <strong>kept as is</strong>. Files that are already transparent (most SVGs/PNGs) stay transparent.</> })
  }

  if (previewName && pct !== null) {
    if (pct > 0) {
      lines.push({ tone: 'ok', text: <>Checked on the preview: <strong>{pct}%</strong> of <em>{previewName}</em> is transparent.</> })
    } else if (removing) {
      lines.push({ tone: 'warn', text: <>Nothing became transparent in <em>{previewName}</em>. Try “Remove a specific color”, raise the tolerance, or use “Smart cut-out (AI)”.</> })
    } else {
      lines.push({ tone: 'info', text: <><em>{previewName}</em> has a solid background, which will be kept.</> })
    }
  }

  const rasterFmt = settings.format === 'webp' ? 'WebP' : 'PNG'
  const formatText =
    settings.format === 'auto'
      ? [hasSvg && 'SVGs stay SVG', hasRaster && 'other images become PNG'].filter(Boolean).join(', ') || 'SVG stays SVG, others become PNG'
      : settings.format === 'svg'
        ? hasRaster
          ? 'SVG (pixel images can’t become SVG, so they’ll be PNG)'
          : 'SVG'
        : rasterFmt
  lines.push({ tone: 'info', text: <>Format: {formatText}. All of these keep transparency.</> })

  return (
    <ul className="space-y-1.5 rounded-lg bg-paper p-3 text-xs ring-1 ring-line" data-testid="export-summary">
      {lines.map((l, i) => (
        <li key={i} className={cn('flex gap-2', l.tone === 'warn' && 'text-amber-800')}>
          {l.tone === 'ok' ? (
            <CircleCheck className="mt-px size-3.5 shrink-0 text-emerald-600" aria-hidden />
          ) : l.tone === 'warn' ? (
            <TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-500" aria-hidden />
          ) : (
            <Info className="mt-px size-3.5 shrink-0 text-ink-faint" aria-hidden />
          )}
          <span>{l.text}</span>
        </li>
      ))}
    </ul>
  )
}
