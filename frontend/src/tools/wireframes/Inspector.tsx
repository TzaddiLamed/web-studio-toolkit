import { AlignCenter, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignLeft, AlignRight, ArrowDown, ArrowUp, Copy, Smartphone, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, Field, NumberInput, Segmented, Select, Toggle } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useDocumentList } from '../../lib/documents'
import { TYPE_ORDER, type TypeStyle, type TypeStyleId } from '../style-guide/model'
import {
  BREAKPOINTS,
  columnsFor,
  estimateTextHeight,
  getElement,
  getFrame,
  getSection,
  snap,
  updateElement,
  updateFrame,
  updateSection,
  type Selection,
  type WfElement,
  type WireframeData,
} from './model'

interface Props {
  data: WireframeData
  sel: Selection
  update: (fn: (d: WireframeData) => WireframeData, key?: string | null) => void
  types: Record<TypeStyleId, TypeStyle>
  actions: {
    deleteSelection: () => void
    duplicateSelection: () => void
    moveSection: (dir: -1 | 1) => void
    addBreakpoint: (width: number, name: string) => void
    deleteFrame: (id: string) => void
  }
}

/** Right panel: properties of whatever is selected (or document settings). */
export function Inspector(p: Props) {
  const { sel } = p
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="inspector">
      {sel?.kind === 'element' ? <ElementPanel {...p} /> : sel?.kind === 'section' ? <SectionPanel {...p} /> : sel?.kind === 'frame' ? <FramePanel {...p} /> : <DocumentPanel {...p} />}
    </div>
  )
}

function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-sm font-semibold">{children}</h2>
      {sub && <p className="text-[11px] text-ink-faint">{sub}</p>}
    </div>
  )
}

function DocumentPanel({ data, update, actions }: Props) {
  const { data: guides = [] } = useDocumentList('style-guide') // this project's style guides
  // a link made before projects were kept separate stays visible (and working) until changed
  const linkedElsewhere = data.styleGuideId !== null && data.styleGuideId !== undefined && guides.length > 0 && !guides.some((g) => g.id === data.styleGuideId)
  const set = (patch: Partial<WireframeData['grid']>) => update((d) => ({ ...d, grid: { ...d.grid, ...patch } }))
  return (
    <div className="space-y-5">
      <Heading sub="Click anything on the canvas to edit it.">Wireframe</Heading>
      <Field label="Style guide" hint="Text uses its fonts and type scale, so mockups match the real design.">
        {(id) => (
          <Select
            id={id}
            value={data.styleGuideId ? String(data.styleGuideId) : ''}
            onChange={(v) => update((d) => ({ ...d, styleGuideId: v ? Number(v) : null }))}
            options={[
              { value: '', label: 'None (default type scale)' },
              ...guides.map((g) => ({ value: String(g.id), label: g.name })),
              ...(linkedElsewhere ? [{ value: String(data.styleGuideId), label: 'A style guide from another project' }] : []),
            ]}
          />
        )}
      </Field>
      <div className="space-y-3">
        <p className="text-xs font-medium text-ink-soft">Grid</p>
        <Toggle checked={data.grid.snap} onChange={(v) => set({ snap: v })} label="Snap to grid" hint={`Moves and resizes in ${data.grid.size}px steps. Smart guides always work.`} />
        <Toggle checked={data.grid.showColumns} onChange={(v) => set({ showColumns: v })} label="Show layout columns" hint="12 / 8 / 4 columns by breakpoint." />
        <Toggle checked={data.grid.showGrid} onChange={(v) => set({ showGrid: v })} label="Show pixel grid" />
        <Field label="Grid size">
          {(id) => <Select id={id} value={String(data.grid.size)} onChange={(v) => set({ size: Number(v) })} options={[4, 8, 16].map((n) => ({ value: String(n), label: `${n}px` }))} />}
        </Field>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-soft">Frames</p>
        <ul className="space-y-1 text-sm">
          {data.frames.map((f) => (
            <li key={f.id} className="flex items-center justify-between rounded-md bg-paper px-2.5 py-1.5">
              <span>{f.name}</span>
              <span className="text-xs text-ink-faint">{f.width}px · {f.sections.length} sections</span>
            </li>
          ))}
        </ul>
        <AddBreakpoint data={data} onAdd={actions.addBreakpoint} />
      </div>
      <Shortcuts />
    </div>
  )
}

function AddBreakpoint({ data, onAdd }: { data: WireframeData; onAdd: (w: number, n: string) => void }) {
  const missing = BREAKPOINTS.filter((b) => !data.frames.some((f) => f.width === b.width))
  if (!missing.length) return null
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-ink-faint">Add a breakpoint: your sections are rebuilt for that width and your text is kept.</p>
      <div className="flex flex-wrap gap-1.5">
        {missing.map((b) => (
          <Button key={b.id} size="sm" onClick={() => onAdd(b.width, b.label)}>
            <Smartphone className="size-3.5" aria-hidden /> {b.label} {b.width}
          </Button>
        ))}
      </div>
    </div>
  )
}

function FramePanel({ data, sel, update, actions }: Props) {
  if (sel?.kind !== 'frame') return null
  const f = getFrame(data, sel.frameId)
  if (!f) return null
  return (
    <div className="space-y-4">
      <Heading sub={`${f.sections.length} sections · ${columnsFor(f.width).columns} columns`}>Frame</Heading>
      <Field label="Name">
        {(id) => (
          <input id={id} className="h-9 w-full rounded-lg border border-line px-2.5 text-sm focus:border-accent focus:outline-none" value={f.name} onChange={(e) => update((d) => updateFrame(d, f.id, (x) => ({ ...x, name: e.target.value })), `frame-name-${f.id}`)} />
        )}
      </Field>
      <Field label="Width" hint="Changing the width doesn't move elements. Use 'Add breakpoint' to rebuild a layout.">
        {(id) => <NumberInput id={id} min={320} max={2560} value={f.width} onChange={(v) => v && update((d) => updateFrame(d, f.id, (x) => ({ ...x, width: v })), `frame-width-${f.id}`)} />}
      </Field>
      <AddBreakpoint data={data} onAdd={actions.addBreakpoint} />
      {data.frames.length > 1 && (
        <Button variant="danger" size="sm" onClick={() => actions.deleteFrame(f.id)}>
          <Trash2 className="size-3.5" aria-hidden /> Delete frame
        </Button>
      )}
    </div>
  )
}

function SectionPanel({ data, sel, update, actions }: Props) {
  if (sel?.kind !== 'section') return null
  const s = getSection(data, sel.frameId, sel.sectionId)
  const f = getFrame(data, sel.frameId)
  if (!s || !f) return null
  const idx = f.sections.findIndex((x) => x.id === s.id)
  const set = (patch: Partial<typeof s>, key?: string) => update((d) => updateSection(d, f.id, s.id, (x) => ({ ...x, ...patch })), key)
  return (
    <div className="space-y-4">
      <Heading sub={`${s.elements.length} elements. Drag the blue handle at the bottom to resize.`}>Section</Heading>
      <Field label="Name">
        {(id) => <input id={id} className="h-9 w-full rounded-lg border border-line px-2.5 text-sm focus:border-accent focus:outline-none" value={s.name} onChange={(e) => set({ name: e.target.value }, `sec-name-${s.id}`)} />}
      </Field>
      <Field label="Background">
        {() => (
          <Segmented
            className="w-full [&>button]:flex-1"
            value={s.tone}
            onChange={(v) => set({ tone: v })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'muted', label: 'Muted' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        )}
      </Field>
      <Field label="Height (px)">
        {(id) => <NumberInput id={id} min={64} step={8} value={s.height} onChange={(v) => v && set({ height: Math.max(64, v, ...s.elements.map((e) => e.y + e.h)) }, `sec-h-${s.id}`)} />}
      </Field>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" onClick={() => actions.moveSection(-1)} disabled={idx === 0} title="Alt+↑">
          <ArrowUp className="size-3.5" aria-hidden /> Up
        </Button>
        <Button size="sm" onClick={() => actions.moveSection(1)} disabled={idx === f.sections.length - 1} title="Alt+↓">
          <ArrowDown className="size-3.5" aria-hidden /> Down
        </Button>
        <Button size="sm" onClick={actions.duplicateSelection} title="Ctrl/⌘+D">
          <Copy className="size-3.5" aria-hidden /> Duplicate
        </Button>
        <Button size="sm" variant="danger" onClick={actions.deleteSelection} title="Delete">
          <Trash2 className="size-3.5" aria-hidden /> Delete
        </Button>
      </div>
    </div>
  )
}

function ElementPanel({ data, sel, update, types, actions }: Props) {
  const e = getElement(data, sel)
  if (!e || sel?.kind !== 'element') return null
  const f = getFrame(data, sel.frameId)!
  const s = getSection(data, sel.frameId, sel.sectionId)!
  const set = (patch: Partial<WfElement>, key?: string) =>
    update(
      (d) =>
        updateElement(d, f.id, s.id, e.id, (x) => {
          const next = { ...x, ...patch }
          if (next.type === 'text' && next.textStyle && ('text' in patch || 'textStyle' in patch || 'w' in patch)) {
            const ts = types[next.textStyle]
            next.h = snap(estimateTextHeight(next.text ?? '', ts.size, ts.lineHeight, next.w) + 4, 8)
          }
          return next
        }),
      key,
    )
  const cols = columnsFor(f.width)
  const alignTo = (where: 'left' | 'center' | 'right') => set({ x: where === 'left' ? cols.margin : where === 'right' ? f.width - cols.margin - e.w : Math.round((f.width - e.w) / 2) })
  const label = { text: 'Text', box: 'Box', image: 'Image', button: 'Button', input: 'Input', icon: 'Icon', avatar: 'Avatar', divider: 'Divider' }[e.type]

  return (
    <div className="space-y-4">
      <Heading sub={`in ${s.name}`}>{label}</Heading>
      {e.type === 'text' && (
        <>
          <Field label="Text" hint="Or double-click it on the canvas.">
            {(id) => <textarea id={id} rows={3} className="w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none" value={e.text ?? ''} onChange={(ev) => set({ text: ev.target.value }, `text-${e.id}`)} />}
          </Field>
          <Field label="Text style" hint="From the type scale (linked style guide or default).">
            {() => (
              <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Text style">
                {TYPE_ORDER.map((id) => (
                  <button
                    key={id}
                    role="radio"
                    aria-checked={e.textStyle === id}
                    onClick={() => set({ textStyle: id })}
                    className={cn('rounded-md px-1.5 py-1 text-left ring-1 ring-line', e.textStyle === id ? 'bg-accent/10 ring-2 ring-accent' : 'hover:bg-paper')}
                  >
                    <span className="block text-[11px] font-semibold">{types[id].label.replace('Heading ', 'H')}</span>
                    <span className="block text-[10px] text-ink-faint">{types[id].size}px</span>
                  </button>
                ))}
              </div>
            )}
          </Field>
          <Field label="Alignment">
            {() => (
              <Segmented
                value={e.align ?? 'left'}
                onChange={(v) => set({ align: v })}
                options={[
                  { value: 'left', label: <AlignLeft className="size-4" aria-label="Left" /> },
                  { value: 'center', label: <AlignCenter className="size-4" aria-label="Center" /> },
                  { value: 'right', label: <AlignRight className="size-4" aria-label="Right" /> },
                ]}
              />
            )}
          </Field>
        </>
      )}
      {(e.type === 'button' || e.type === 'input' || e.type === 'box' || e.type === 'icon') && (
        <Field label={e.type === 'input' ? 'Placeholder' : e.type === 'icon' ? 'Symbol' : 'Label'}>
          {(id) => <input id={id} className="h-9 w-full rounded-lg border border-line px-2.5 text-sm focus:border-accent focus:outline-none" value={e.text ?? ''} onChange={(ev) => set({ text: ev.target.value }, `label-${e.id}`)} />}
        </Field>
      )}
      {e.type === 'button' && (
        <Field label="Style">
          {() => (
            <Segmented
              value={e.variant ?? 'primary'}
              onChange={(v) => set({ variant: v })}
              options={[
                { value: 'primary', label: 'Primary' },
                { value: 'secondary', label: 'Secondary' },
              ]}
            />
          )}
        </Field>
      )}
      <div>
        <p className="mb-1.5 text-xs font-medium text-ink-soft">Position & size</p>
        <div className="grid grid-cols-4 gap-1.5">
          {(['x', 'y', 'w', 'h'] as const).map((k) => (
            <label key={k} className="text-[10px] font-medium uppercase text-ink-faint">
              {k === 'w' ? 'W' : k === 'h' ? 'H' : k.toUpperCase()}
              <NumberInput aria-label={k} className="mt-0.5 h-8 px-1.5 text-xs" value={e[k]} disabled={k === 'h' && e.type === 'text'} onChange={(v) => v !== null && set({ [k]: Math.max(k === 'w' || k === 'h' ? 8 : 0, v) }, `${k}-${e.id}`)} />
            </label>
          ))}
        </div>
      </div>
      <Field label="Align in frame" hint="Snaps to the layout margins or center.">
        {() => (
          <div className="flex gap-1">
            <Button size="sm" onClick={() => alignTo('left')} aria-label="Align left">
              <AlignHorizontalJustifyStart className="size-4" />
            </Button>
            <Button size="sm" onClick={() => alignTo('center')} aria-label="Align center">
              <AlignHorizontalJustifyCenter className="size-4" />
            </Button>
            <Button size="sm" onClick={() => alignTo('right')} aria-label="Align right">
              <AlignHorizontalJustifyEnd className="size-4" />
            </Button>
          </div>
        )}
      </Field>
      <div className="flex gap-1.5">
        <Button size="sm" onClick={actions.duplicateSelection} title="Ctrl/⌘+D">
          <Copy className="size-3.5" aria-hidden /> Duplicate
        </Button>
        <Button size="sm" variant="danger" onClick={actions.deleteSelection} title="Delete">
          <Trash2 className="size-3.5" aria-hidden /> Delete
        </Button>
      </div>
    </div>
  )
}

function Shortcuts() {
  const rows: [string, string][] = [
    ['Click', 'Select · Esc selects the parent'],
    ['Drag', 'Move (snaps + smart guides)'],
    ['Double-click / Enter', 'Edit text'],
    ['Arrows', 'Nudge by grid · Alt = 1px'],
    ['Alt + ↑ ↓', 'Move section'],
    ['Ctrl/⌘ + D', 'Duplicate'],
    ['Delete', 'Remove'],
    ['Ctrl/⌘ + Z', 'Undo · + Shift to redo'],
    ['Ctrl/⌘ + wheel', 'Zoom · wheel/drag to pan'],
    ['Ctrl/⌘ + 0', 'Fit to screen'],
  ]
  return (
    <details className="rounded-lg border border-line px-3 py-2 text-xs">
      <summary className="cursor-pointer font-medium text-ink-soft">Keyboard shortcuts</summary>
      <dl className="mt-2 space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt className="font-mono text-[11px] text-ink">{k}</dt>
            <dd className="text-right text-ink-faint">{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
