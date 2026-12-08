import { Circle, Image, Minus, MousePointerClick, Square, Star, TextCursorInput, Type } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Segmented } from '../../components/ui'
import type { TypeStyle, TypeStyleId } from '../style-guide/model'
import type { ElType } from './model'
import { createSection, filterTemplates, TEMPLATE_GROUPS } from './templates'

const ELEMENTS: { type: ElType; label: string; icon: React.ReactNode; hint: string }[] = [
  { type: 'text', label: 'Text', icon: <Type className="size-4" />, hint: 'Heading or paragraph' },
  { type: 'button', label: 'Button', icon: <MousePointerClick className="size-4" />, hint: 'Primary or secondary' },
  { type: 'image', label: 'Image', icon: <Image className="size-4" />, hint: 'Placeholder box' },
  { type: 'box', label: 'Box', icon: <Square className="size-4" />, hint: 'Card, container' },
  { type: 'input', label: 'Input', icon: <TextCursorInput className="size-4" />, hint: 'Form field' },
  { type: 'icon', label: 'Icon', icon: <Star className="size-4" />, hint: 'Icon placeholder' },
  { type: 'avatar', label: 'Avatar', icon: <Circle className="size-4" />, hint: 'Round image' },
  { type: 'divider', label: 'Divider', icon: <Minus className="size-4" />, hint: 'Horizontal line' },
]

/** Left panel: click a section to add it below the selection, or an element to drop it into the selected section. */
export function Library({
  types,
  onAddSection,
  onAddElement,
  canAddElement,
}: {
  types: Record<TypeStyleId, TypeStyle>
  onAddSection: (kind: string) => void
  onAddElement: (type: ElType) => void
  canAddElement: boolean
}) {
  const [tab, setTab] = useState<'sections' | 'elements'>('sections')
  const [query, setQuery] = useState('')
  const shown = filterTemplates(query)
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-2">
        <Segmented
          className="w-full [&>button]:flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sections', label: 'Sections' },
            { value: 'elements', label: 'Elements' },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {tab === 'sections' ? (
          <div className="space-y-2" data-testid="section-library">
            <p className="px-1 text-[11px] text-ink-faint">Click to add below the selected section. They stack automatically.</p>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter: hours, shop, event…"
              aria-label="Filter sections"
              className="h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs focus:border-accent focus:outline-none"
            />
            {TEMPLATE_GROUPS.map((g) => {
              const list = shown.filter((t) => t.group === g.id)
              if (!list.length) return null
              return (
                <section key={g.id} aria-label={`${g.label} sections`} className="space-y-2 pt-1">
                  <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{g.label}</h3>
                  {list.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onAddSection(t.id)}
                      className="group w-full overflow-hidden rounded-lg border border-line bg-white text-left transition hover:border-accent hover:shadow-sm"
                      aria-label={`Add ${t.name} section`}
                    >
                      <MiniPreview kind={t.id} types={types} />
                      <span className="block border-t border-line px-2.5 py-1.5">
                        <span className="block text-xs font-semibold text-ink">{t.name}</span>
                        <span className="block text-[11px] text-ink-faint">{t.description}</span>
                      </span>
                    </button>
                  ))}
                </section>
              )
            })}
            {!shown.length && <p className="px-1 py-4 text-center text-xs text-ink-faint">No sections match “{query}”.</p>}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="px-1 text-[11px] text-ink-faint">{canAddElement ? 'Click to add to the selected section.' : 'Select a section (or add one) first.'}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {ELEMENTS.map((el) => (
                <button
                  key={el.type}
                  disabled={!canAddElement}
                  onClick={() => onAddElement(el.type)}
                  className="flex flex-col items-start gap-1 rounded-lg border border-line bg-white p-2.5 text-left transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Add ${el.label}`}
                >
                  <span className="text-ink-soft">{el.icon}</span>
                  <span className="text-xs font-semibold">{el.label}</span>
                  <span className="text-[10px] leading-tight text-ink-faint">{el.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Real miniature of the template (drawn from the same layout code). */
function MiniPreview({ kind, types }: { kind: string; types: Record<TypeStyleId, TypeStyle> }) {
  const s = useMemo(() => createSection(kind, 1440, types), [kind, types])
  const dark = s.tone === 'dark'
  const bg = dark ? '#1e293b' : s.tone === 'muted' ? '#f1f5f9' : '#ffffff'
  const ink = dark ? '#94a3b8' : '#94a3b8'
  return (
    <svg viewBox={`0 0 1440 ${Math.max(s.height, 200)}`} className="block h-16 w-full" preserveAspectRatio="xMidYMid meet" style={{ background: bg }} aria-hidden>
      {s.elements.map((e) =>
        e.type === 'text' ? (
          <rect key={e.id} x={e.x} y={e.y + e.h * 0.15} width={e.align === 'center' ? e.w * 0.7 : e.w * 0.8} height={Math.max(10, e.h * 0.6)} transform={e.align === 'center' ? `translate(${e.w * 0.15} 0)` : undefined} rx={6} fill={ink} opacity={e.textStyle?.startsWith('h') || e.textStyle === 'display' ? 0.9 : 0.45} />
        ) : e.type === 'button' ? (
          <rect key={e.id} x={e.x} y={e.y} width={e.w} height={e.h} rx={10} fill={e.variant === 'secondary' ? 'none' : dark ? '#f8fafc' : '#334155'} stroke={dark ? '#f8fafc' : '#334155'} strokeWidth={4} />
        ) : e.type === 'avatar' ? (
          <circle key={e.id} cx={e.x + e.w / 2} cy={e.y + e.h / 2} r={e.w / 2} fill={dark ? '#334155' : '#e2e8f0'} />
        ) : (
          <rect key={e.id} x={e.x} y={e.y} width={e.w} height={e.h} rx={8} fill={e.type === 'image' || e.type === 'icon' ? (dark ? '#334155' : '#e2e8f0') : 'none'} stroke={dark ? '#475569' : '#cbd5e1'} strokeWidth={4} />
        ),
      )}
    </svg>
  )
}
