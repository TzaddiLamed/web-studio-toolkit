/** The editable sections of a style guide (one is shown at a time). */
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react'
import { ColorInput, Field, NumberInput, Select, Slider, TextInput, Toggle } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useAllPresets } from '../../lib/hooks'
import { ColorRefSelect, LineList, TagInput } from './fields'
import type { SectionId } from './sections-meta'
import {
  generateTypeScale,
  SEMANTIC_LABELS,
  TYPE_RATIOS,
  typeStyles,
  uid,
  type ColorRole,
  type RadiusKey,
  type SemanticKey,
  type StyleGuideData,
  type TypeStyle,
} from './model'

type Props = { data: StyleGuideData; set: (fn: (d: StyleGuideData) => StyleGuideData) => void }

const textareaCls = 'w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20'

export function SectionForm({ section, ...p }: Props & { section: SectionId }) {
  switch (section) {
    case 'brand':
      return <BrandSection {...p} />
    case 'colors':
      return <ColorsSection {...p} />
    case 'typography':
      return <TypographySection {...p} />
    case 'spacing':
      return <SpacingSection {...p} />
    case 'components':
      return <ComponentsSection {...p} />
    case 'guidelines':
      return <GuidelinesSection {...p} />
  }
}

function BrandSection({ data, set }: Props) {
  const b = data.brand
  const upd = (patch: Partial<StyleGuideData['brand']>) => set((d) => ({ ...d, brand: { ...d.brand, ...patch } }))
  return (
    <div className="space-y-4">
      <Field label="Brand name">{(id) => <TextInput id={id} value={b.name} onChange={(e) => upd({ name: e.target.value })} />}</Field>
      <Field label="Tagline">{(id) => <TextInput id={id} value={b.tagline} placeholder="One line that sums up the brand" onChange={(e) => upd({ tagline: e.target.value })} />}</Field>
      <Field label="Description" hint="What the brand/site is and who it's for. Gives developers and AI agents context.">
        {(id) => <textarea id={id} rows={4} className={textareaCls} value={b.description} onChange={(e) => upd({ description: e.target.value })} />}
      </Field>
      <Field label="Voice" hint="A few adjectives. Press Enter after each.">{() => <TagInput value={b.voice} onChange={(v) => upd({ voice: v })} placeholder="e.g. Warm" />}</Field>
      <Field label="Voice notes">
        {(id) => <textarea id={id} rows={3} className={textareaCls} value={b.voiceNotes} placeholder="e.g. Short sentences. Speak to “you”. No jargon." onChange={(e) => upd({ voiceNotes: e.target.value })} />}
      </Field>
    </div>
  )
}

const ROLES: { value: ColorRole; label: string }[] = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'accent', label: 'Accent' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
  { value: 'danger', label: 'Danger' },
  { value: 'info', label: 'Info' },
  { value: 'custom', label: 'Custom' },
]

function ColorsSection({ data, set }: Props) {
  const { data: presets = [] } = useAllPresets()
  const colorPresets = presets.filter((p) => p.tool === 'colors' && typeof p.settings.color === 'string')
  const updColor = (i: number, patch: Partial<StyleGuideData['colors'][number]>) =>
    set((d) => ({ ...d, colors: d.colors.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))
  const move = (i: number, dir: -1 | 1) =>
    set((d) => {
      const c = [...d.colors]
      const [x] = c.splice(i, 1)
      c.splice(i + dir, 0, x)
      return { ...d, colors: c }
    })
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-soft">Palette</p>
        <p className="text-[11px] text-ink-faint">Each color gets a 50–950 shade scale automatically (built in OKLCH so steps look even).</p>
        {data.colors.map((c, i) => (
          <div key={c.id} className="space-y-2 rounded-lg border border-line p-3" data-testid="color-token">
            <div className="flex items-center gap-2">
              <TextInput aria-label="Color name" value={c.name} className="h-8 font-mono text-xs" onChange={(e) => updColor(i, { name: e.target.value })} />
              <select aria-label="Role" className="h-8 rounded-lg border border-line px-1.5 text-xs" value={c.role} onChange={(e) => updColor(i, { role: e.target.value as ColorRole })}>
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <div className="flex">
                <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-3.5" />
                </IconBtn>
                <IconBtn label="Move down" disabled={i === data.colors.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-3.5" />
                </IconBtn>
                <IconBtn label={`Remove ${c.name}`} onClick={() => set((d) => ({ ...d, colors: d.colors.filter((_, j) => j !== i) }))}>
                  <Trash2 className="size-3.5" />
                </IconBtn>
              </div>
            </div>
            <ColorInput value={c.hex} onChange={(v) => updColor(i, { hex: v })} />
            <TextInput aria-label="Usage" value={c.usage} placeholder="Used for…" className="h-8 text-xs" onChange={(e) => updColor(i, { usage: e.target.value })} />
            <label className="flex items-center gap-2 text-xs text-ink-soft">
              <input type="checkbox" className="accent-[var(--color-accent)]" checked={c.scale} onChange={(e) => updColor(i, { scale: e.target.checked })} /> Generate 50–950 shades
            </label>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            className="flex items-center gap-1 rounded-lg border border-dashed border-line-strong px-3 py-1.5 text-xs font-medium text-ink-soft hover:border-accent hover:text-accent"
            onClick={() => set((d) => ({ ...d, colors: [...d.colors, { id: uid('c'), name: `color-${d.colors.length + 1}`, role: 'custom', hex: '#7c3aed', scale: true, usage: '' }] }))}
          >
            <Plus className="size-3.5" /> Add color
          </button>
          {colorPresets.length > 0 && (
            <select
              aria-label="Import from saved colors"
              className="h-8 rounded-lg border border-line px-2 text-xs text-ink-soft"
              value=""
              onChange={(e) => {
                const p = colorPresets.find((x) => String(x.id) === e.target.value)
                if (!p) return
                const name = String(p.settings.name || p.name)
                set((d) => ({ ...d, colors: [...d.colors, { id: uid('c'), name, role: 'custom', hex: String(p.settings.color), scale: true, usage: '' }] }))
              }}
            >
              <option value="">Import from Colors tool…</option>
              {colorPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({String(p.settings.color)})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <hr className="border-line" />
      <div className="space-y-3">
        <div>
          <p className="text-xs font-medium text-ink-soft">Semantic colors</p>
          <p className="text-[11px] text-ink-faint">What each color is <em>for</em>. Components use these, so you can re-theme by changing them.</p>
        </div>
        {(Object.keys(SEMANTIC_LABELS) as SemanticKey[]).map((k) => (
          <Field key={k} label={`${SEMANTIC_LABELS[k].label}: ${SEMANTIC_LABELS[k].usage.toLowerCase()}`}>
            {(id) => <ColorRefSelect id={id} data={data} value={data.semantic[k]} onChange={(v) => set((d) => ({ ...d, semantic: { ...d.semantic, [k]: v } }))} />}
          </Field>
        ))}
      </div>
    </div>
  )
}

function TypographySection({ data, set }: Props) {
  const t = data.typography
  const upd = (patch: Partial<StyleGuideData['typography']>) => set((d) => ({ ...d, typography: { ...d.typography, ...patch } }))
  const styles = typeStyles(data)
  const updStyle = (id: TypeStyle['id'], patch: Partial<TypeStyle>) =>
    upd({ autoScale: false, styles: styles.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Heading font">{(id) => <TextInput id={id} value={t.headingFont} onChange={(e) => upd({ headingFont: e.target.value })} placeholder="e.g. Inter" />}</Field>
        <Field label="Body font">{(id) => <TextInput id={id} value={t.bodyFont} onChange={(e) => upd({ bodyFont: e.target.value })} />}</Field>
      </div>
      <Field label="Code font">{(id) => <TextInput id={id} value={t.monoFont} onChange={(e) => upd({ monoFont: e.target.value })} />}</Field>
      <Toggle checked={t.loadGoogleFonts} onChange={(v) => upd({ loadGoogleFonts: v })} label="Load fonts from Google Fonts" hint="Shows the real fonts in the preview and adds the @import to theme.css. Turn off for self-hosted fonts." />
      <hr className="border-line" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Base size (px)">{(id) => <NumberInput id={id} min={10} max={28} value={t.baseSize} onChange={(v) => upd({ baseSize: v ?? 16, autoScale: true })} />}</Field>
        <Field label="Scale ratio">
          {(id) => (
            <Select id={id} value={String(t.ratio)} onChange={(v) => upd({ ratio: Number(v), autoScale: true })} options={TYPE_RATIOS.map((r) => ({ value: String(r.value), label: r.label }))} />
          )}
        </Field>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-ink-faint">{t.autoScale ? 'Sizes follow the base size × ratio.' : 'You edited sizes by hand.'}</p>
        {!t.autoScale && (
          <button className="text-xs font-medium text-accent hover:underline" onClick={() => upd({ autoScale: true, styles: generateTypeScale(t.baseSize, t.ratio) })}>
            Reset to scale
          </button>
        )}
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        <div className="grid grid-cols-[1fr_60px_56px_64px] gap-1 bg-paper px-2 py-1.5 text-[10px] font-medium uppercase tracking-wide text-ink-faint">
          <span>Style</span>
          <span>Size</span>
          <span>Line h.</span>
          <span>Weight</span>
        </div>
        {styles.map((s) => (
          <div key={s.id} className="grid grid-cols-[1fr_60px_56px_64px] items-center gap-1 border-t border-line px-2 py-1" data-testid={`type-${s.id}`}>
            <span className="truncate text-xs">{s.label}</span>
            <NumberInput aria-label={`${s.label} size`} className="h-7 px-1.5 text-xs" value={s.size} onChange={(v) => updStyle(s.id, { size: v ?? s.size })} />
            <NumberInput aria-label={`${s.label} line height`} className="h-7 px-1.5 text-xs" step={0.05} value={s.lineHeight} onChange={(v) => updStyle(s.id, { lineHeight: v ?? s.lineHeight })} />
            <select aria-label={`${s.label} weight`} className="h-7 rounded-md border border-line px-1 text-xs" value={s.weight} onChange={(e) => updStyle(s.id, { weight: Number(e.target.value) })}>
              {[300, 400, 500, 600, 700, 800, 900].map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  )
}

function SpacingSection({ data, set }: Props) {
  return (
    <div className="space-y-5">
      <Field label="Spacing base unit" hint="All spacing tokens are multiples of this. 4px gives finer control; 8px is simpler.">
        {(id) => (
          <Select id={id} value={String(data.spacing.base)} onChange={(v) => set((d) => ({ ...d, spacing: { ...d.spacing, base: Number(v) } }))} options={[{ value: '4', label: '4px' }, { value: '8', label: '8px' }]} />
        )}
      </Field>
      <div>
        <p className="mb-2 text-xs font-medium text-ink-soft">Corner radius</p>
        <div className="grid grid-cols-2 gap-2">
          {(['sm', 'md', 'lg', 'xl'] as RadiusKey[]).map((k) => (
            <Field key={k} label={k}>
              {(id) => <Slider id={id} min={0} max={40} value={data.radii[k]} onChange={(v) => set((d) => ({ ...d, radii: { ...d.radii, [k]: v } }))} format={(v) => `${v}px`} />}
            </Field>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-soft">Shadows</p>
        {(['sm', 'md', 'lg'] as const).map((k) => (
          <Field key={k} label={k}>{(id) => <TextInput id={id} className="font-mono text-[11px]" value={data.shadows[k]} onChange={(e) => set((d) => ({ ...d, shadows: { ...d.shadows, [k]: e.target.value } }))} />}</Field>
        ))}
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-ink-soft">Breakpoints (min width, px)</p>
        <div className="grid grid-cols-5 gap-1.5">
          {(Object.keys(data.breakpoints) as (keyof StyleGuideData['breakpoints'])[]).map((k) => (
            <Field key={k} label={k}>
              {(id) => <NumberInput id={id} className="px-1.5 text-xs" value={data.breakpoints[k]} onChange={(v) => set((d) => ({ ...d, breakpoints: { ...d.breakpoints, [k]: v ?? d.breakpoints[k] } }))} />}
            </Field>
          ))}
        </div>
      </div>
    </div>
  )
}

function ComponentsSection({ data, set }: Props) {
  const c = data.components
  const radiusOptions = (Object.keys(data.radii) as RadiusKey[]).map((k) => ({ value: k, label: `${k} (${data.radii[k] >= 9999 ? 'pill' : `${data.radii[k]}px`})` }))
  const upd = <K extends keyof StyleGuideData['components']>(k: K, patch: Partial<StyleGuideData['components'][K]>) =>
    set((d) => ({ ...d, components: { ...d.components, [k]: { ...d.components[k], ...patch } } }))
  return (
    <div className="space-y-5">
      <fieldset className="space-y-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-xs font-semibold">Button</legend>
        <Field label="Corner radius">{(id) => <Select id={id} value={c.button.radius} onChange={(v) => upd('button', { radius: v })} options={radiusOptions} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Padding X">{(id) => <Slider id={id} min={8} max={40} value={c.button.paddingX} onChange={(v) => upd('button', { paddingX: v })} format={(v) => `${v}px`} />}</Field>
          <Field label="Padding Y">{(id) => <Slider id={id} min={4} max={24} value={c.button.paddingY} onChange={(v) => upd('button', { paddingY: v })} format={(v) => `${v}px`} />}</Field>
        </div>
        <Field label="Font weight">{(id) => <Select id={id} value={String(c.button.weight)} onChange={(v) => upd('button', { weight: Number(v) })} options={[400, 500, 600, 700].map((w) => ({ value: String(w), label: String(w) }))} />}</Field>
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-xs font-semibold">Input</legend>
        <Field label="Corner radius">{(id) => <Select id={id} value={c.input.radius} onChange={(v) => upd('input', { radius: v })} options={radiusOptions} />}</Field>
        <Field label="Height" hint="44px+ is a comfortable touch target.">{(id) => <Slider id={id} min={32} max={56} value={c.input.height} onChange={(v) => upd('input', { height: v })} format={(v) => `${v}px`} />}</Field>
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-xs font-semibold">Card</legend>
        <Field label="Corner radius">{(id) => <Select id={id} value={c.card.radius} onChange={(v) => upd('card', { radius: v })} options={radiusOptions} />}</Field>
        <Field label="Shadow">
          {(id) => (
            <Select
              id={id}
              value={c.card.shadow}
              onChange={(v) => upd('card', { shadow: v })}
              options={[
                { value: 'none', label: 'None (border only)' },
                { value: 'sm', label: 'sm' },
                { value: 'md', label: 'md' },
                { value: 'lg', label: 'lg' },
              ]}
            />
          )}
        </Field>
        <Field label="Padding">{(id) => <Slider id={id} min={8} max={48} step={4} value={c.card.padding} onChange={(v) => upd('card', { padding: v })} format={(v) => `${v}px`} />}</Field>
      </fieldset>
    </div>
  )
}

function GuidelinesSection({ data, set }: Props) {
  const r = data.rules
  const upd = (patch: Partial<StyleGuideData['rules']>) => set((d) => ({ ...d, rules: { ...d.rules, ...patch } }))
  return (
    <div className="space-y-5">
      <Field label="Do">{() => <LineList tone="do" value={r.do} onChange={(v) => upd({ do: v })} placeholder="Add a do" />}</Field>
      <Field label="Don't">{() => <LineList tone="dont" value={r.dont} onChange={(v) => upd({ dont: v })} placeholder="Add a don't" />}</Field>
      <Field label="Accessibility" hint="The contrast audit in the preview checks your colors automatically.">
        {(id) => <textarea id={id} rows={3} className={textareaCls} value={r.accessibility} onChange={(e) => upd({ accessibility: e.target.value })} />}
      </Field>
      <Field label="Content guidelines" hint="Capitalisation, numbers, dates, terminology…">
        {(id) => <textarea id={id} rows={4} className={textareaCls} value={r.content} placeholder="e.g. Sentence case for headings and buttons." onChange={(e) => upd({ content: e.target.value })} />}
      </Field>
      <p className="flex items-center gap-1.5 text-[11px] text-ink-faint">
        <Download className="size-3" aria-hidden /> Everything here is included in STYLE_GUIDE.md for developers and AI agents.
      </p>
    </div>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} disabled={disabled} onClick={onClick} className={cn('grid size-7 place-items-center rounded-md text-ink-faint hover:bg-paper hover:text-ink disabled:opacity-30')}>
      {children}
    </button>
  )
}
