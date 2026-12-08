import { useMutation } from '@tanstack/react-query'
import { ArrowLeftRight, Check, Contrast, Droplet, Layers, Pipette, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { CodeBlock, CopyButton } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, ColorInput, Field, Notice, Panel, Segmented, Select, Slider, TextInput, Toggle } from '../../components/ui'
import { api } from '../../lib/api'
import { cn } from '../../lib/cn'
import {
  exportCssVars,
  exportTailwind,
  exportTokens,
  fixContrast,
  formatRatio,
  isHex,
  normalizeHex,
  onColor,
  shadeScale,
  SHADE_STEPS,
  wcag,
  type ShadeStep,
} from '../../lib/color'
import { ACCEPT, isImageOrSvg } from '../../lib/files'
import { useObjectUrl, usePendingFiles } from '../../lib/hooks'
import { getTool } from '../registry'

const tool = getTool('colors')!
type Tab = 'palette' | 'shades' | 'contrast'

interface ShadeSettings {
  name: string
  color: string
  anchor: 'auto' | `${ShadeStep}`
}
const SHADE_DEFAULTS: ShadeSettings = { name: 'brand', color: '#2563eb', anchor: 'auto' }

export default function Colors() {
  const pending = usePendingFiles()
  const [tab, setTab] = useState<Tab>(pending.length ? 'palette' : 'shades')
  const [shades, setShades] = useState<ShadeSettings>(SHADE_DEFAULTS)
  const [fg, setFg] = useState('#1e293b')
  const [bg, setBg] = useState('#ffffff')

  const tabs = (
    <Segmented
      value={tab}
      onChange={setTab}
      options={[
        { value: 'palette', label: <span className="flex items-center gap-1.5"><Pipette className="size-4" aria-hidden /> Palette from image</span> },
        { value: 'shades', label: <span className="flex items-center gap-1.5"><Layers className="size-4" aria-hidden /> Shade scale</span> },
        { value: 'contrast', label: <span className="flex items-center gap-1.5"><Contrast className="size-4" aria-hidden /> Contrast</span> },
      ]}
    />
  )

  return (
    <ToolPage
      tool={tool}
      headerExtra={tabs}
      main={
        tab === 'palette' ? (
          <PaletteTab
            initialFile={pending.find(isImageOrSvg)?.file ?? null}
            onShades={(c) => {
              setShades((s) => ({ ...s, color: c }))
              setTab('shades')
            }}
            onContrast={(c, as) => {
              if (as === 'fg') setFg(c)
              else setBg(c)
              setTab('contrast')
            }}
          />
        ) : tab === 'shades' ? (
          <ShadesTab
            value={shades}
            onChange={setShades}
            onContrast={(c) => {
              setFg(c)
              setTab('contrast')
            }}
          />
        ) : (
          <ContrastTab fg={fg} bg={bg} setFg={setFg} setBg={setBg} />
        )
      }
    />
  )
}

/* ------------------------------------------------------------ palette */
interface PaletteColor {
  hex: string
  rgb: number[]
  percent: number
}

function PaletteTab({ initialFile, onShades, onContrast }: { initialFile: File | null; onShades: (c: string) => void; onContrast: (c: string, as: 'fg' | 'bg') => void }) {
  const [file, setFile] = useState<File | null>(initialFile)
  const [count, setCount] = useState(6)
  const [ignoreBw, setIgnoreBw] = useState(true)
  const url = useObjectUrl(file)
  const extract = useMutation({
    mutationFn: async (f: File) => {
      const form = new FormData()
      form.append('file', f, f.name)
      form.append('count', String(count))
      form.append('ignore_white_black', String(ignoreBw))
      return (await api<{ colors: PaletteColor[] }>('/api/tools/colors/extract', { method: 'POST', body: form })).colors
    },
  })
  const colors = extract.data ?? []
  const asCss = colors.map((c, i) => `  --palette-${i + 1}: ${c.hex};`).join('\n')

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Image" actions={file && <Button size="sm" variant="ghost" onClick={() => setFile(null)}>Change</Button>}>
        {file && url ? (
          <img src={url} alt="Source" className="checkerboard mx-auto max-h-80 rounded-lg object-contain ring-1 ring-line" />
        ) : (
          <DropZone multiple={false} accept={ACCEPT.logos} onFiles={(f) => f[0] && setFile(f[0].file)} testId="palette-drop" title="Drop a logo, photo or screenshot" />
        )}
        {colors.length > 0 && (
          <div className="mt-5 space-y-4">
            <div className="flex h-14 overflow-hidden rounded-lg ring-1 ring-line" aria-label="Palette proportions">
              {colors.map((c) => (
                <div key={c.hex} style={{ background: c.hex, flexGrow: Math.max(c.percent, 3) }} title={`${c.hex} · ${c.percent}%`} />
              ))}
            </div>
            <ul className="grid gap-2 sm:grid-cols-2" data-testid="palette">
              {colors.map((c) => (
                <li key={c.hex} className="flex items-center gap-3 rounded-lg border border-line p-2">
                  <span className="size-10 shrink-0 rounded-md ring-1 ring-line" style={{ background: c.hex }} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm">{c.hex}</p>
                    <p className="text-xs text-ink-faint">{c.percent}% of the image</p>
                  </div>
                  <CopyButton text={c.hex} label="" />
                  <Button size="sm" variant="ghost" title="Make a shade scale" onClick={() => onShades(c.hex)}>
                    <Layers className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" title="Check as text color" onClick={() => onContrast(c.hex, 'fg')}>
                    <Contrast className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
            <CodeBlock code={`:root {\n${asCss}\n}`} title="CSS variables" />
          </div>
        )}
      </Panel>
      <Panel title="Settings">
        <div className="space-y-4">
          <Field label="Number of colors">{(id) => <Slider id={id} min={2} max={12} value={count} onChange={setCount} />}</Field>
          <Toggle checked={ignoreBw} onChange={setIgnoreBw} label="Skip white & black" hint="Ignore background white and pure black so the brand colors come through." />
          {extract.error && <Notice tone="error">{(extract.error as Error).message}</Notice>}
          <Button variant="primary" className="w-full" disabled={!file} loading={extract.isPending} onClick={() => file && extract.mutate(file)} data-testid="extract">
            <Droplet className="size-4" aria-hidden /> Extract palette
          </Button>
        </div>
      </Panel>
    </div>
  )
}

/* ------------------------------------------------------------- shades */
function ShadesTab({ value, onChange, onContrast }: { value: ShadeSettings; onChange: (s: ShadeSettings) => void; onContrast: (c: string) => void }) {
  const [format, setFormat] = useState<'css' | 'tailwind' | 'tokens'>('tailwind')
  const valid = isHex(value.color)
  const scale = valid ? shadeScale(value.color, value.anchor === 'auto' ? undefined : (Number(value.anchor) as ShadeStep)) : []
  const code = format === 'css' ? exportCssVars(value.name, scale) : format === 'tailwind' ? exportTailwind(value.name, scale) : exportTokens(value.name, scale)
  const onLoad = useCallback((p: ShadeSettings) => onChange({ ...SHADE_DEFAULTS, ...p }), [onChange])

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Panel title={`${value.name || 'color'} 50–950`}>
          {!valid ? (
            <Notice tone="warning">Enter a valid hex color, like #2563eb.</Notice>
          ) : (
            <div className="space-y-5">
              <ol className="grid grid-cols-11 overflow-hidden rounded-xl ring-1 ring-line" data-testid="shade-scale">
                {scale.map((sh) => {
                  const text = onColor(sh.hex)
                  return (
                    <li key={sh.step} className="relative flex h-28 flex-col justify-end p-1.5" style={{ background: sh.hex, color: text }}>
                      {sh.isBase && <span className="absolute left-1.5 top-1.5 rounded bg-black/25 px-1 text-[9px] font-semibold text-white">BASE</span>}
                      <span className="text-[11px] font-semibold">{sh.step}</span>
                      <span className="font-mono text-[9px] opacity-80">{sh.hex.slice(1)}</span>
                    </li>
                  )
                })}
              </ol>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-ink-faint">
                      <th className="py-1 font-medium">Shade</th>
                      <th className="py-1 font-medium">Hex</th>
                      <th className="py-1 font-medium">On white</th>
                      <th className="py-1 font-medium">On black</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {scale.map((sh) => {
                      const w = wcag(sh.hex, '#ffffff')
                      const b = wcag(sh.hex, '#000000')
                      return (
                        <tr key={sh.step}>
                          <td className="py-1.5">
                            <span className="mr-2 inline-block size-3 rounded-sm align-middle ring-1 ring-line" style={{ background: sh.hex }} />
                            {sh.step}
                          </td>
                          <td className="font-mono">{sh.hex}</td>
                          <td>
                            <RatioBadge ratio={w.ratio} />
                          </td>
                          <td>
                            <RatioBadge ratio={b.ratio} />
                          </td>
                          <td className="text-right">
                            <CopyButton text={sh.hex} label="" />
                            <Button size="sm" variant="ghost" title="Check contrast" onClick={() => onContrast(sh.hex)}>
                              <Contrast className="size-3.5" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Panel>
        {valid && (
          <Panel title="Export">
            <div className="space-y-3">
              <Segmented
                value={format}
                onChange={setFormat}
                options={[
                  { value: 'tailwind', label: 'Tailwind v4' },
                  { value: 'css', label: 'CSS variables' },
                  { value: 'tokens', label: 'Design tokens (JSON)' },
                ]}
              />
              <CodeBlock code={code} title={format === 'tokens' ? 'tokens.json' : format === 'tailwind' ? '@theme' : ':root'} />
            </div>
          </Panel>
        )}
      </div>
      <aside className="space-y-5">
        <Panel title="Presets">
          <PresetBar tool="colors" settings={value} onLoad={onLoad} />
        </Panel>
        <Panel title="Base color">
          <div className="space-y-4">
            <Field label="Color">{(id) => <ColorInput id={id} value={value.color} onChange={(v) => onChange({ ...value, color: v })} />}</Field>
            <Field label="Name" hint="Used in the variable names, e.g. --color-brand-500.">
              {(id) => <TextInput id={id} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />}
            </Field>
            <Field label="Put the base color at" hint="Auto picks the step that matches its lightness.">
              {(id) => (
                <Select
                  id={id}
                  value={value.anchor}
                  onChange={(v) => onChange({ ...value, anchor: v })}
                  options={[{ value: 'auto', label: 'Auto' }, ...SHADE_STEPS.map((s) => ({ value: `${s}` as `${ShadeStep}`, label: String(s) }))]}
                />
              )}
            </Field>
          </div>
        </Panel>
      </aside>
    </div>
  )
}

function RatioBadge({ ratio }: { ratio: number }) {
  const level = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA large' : 'Fail'
  return (
    <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 tabular-nums', level === 'Fail' ? 'bg-red-50 text-red-700' : level === 'AA large' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>
      {formatRatio(ratio)} <strong className="font-semibold">{level}</strong>
    </span>
  )
}

/* ----------------------------------------------------------- contrast */
function ContrastTab({ fg, bg, setFg, setBg }: { fg: string; bg: string; setFg: (v: string) => void; setBg: (v: string) => void }) {
  const valid = isHex(fg) && isHex(bg)
  const r = valid ? wcag(fg, bg) : null
  const checks: { label: string; hint: string; pass: boolean; need: string }[] = r
    ? [
        { label: 'AA · normal text', hint: 'Body text. The usual legal/accessibility minimum.', pass: r.aaNormal, need: '4.5:1' },
        { label: 'AA · large text', hint: '24px+, or 18.66px+ bold.', pass: r.aaLarge, need: '3:1' },
        { label: 'AAA · normal text', hint: 'Enhanced.', pass: r.aaaNormal, need: '7:1' },
        { label: 'AAA · large text', hint: 'Enhanced, large text.', pass: r.aaaLarge, need: '4.5:1' },
        { label: 'UI & icons', hint: 'Buttons borders, form outlines, icons, focus rings.', pass: r.uiComponents, need: '3:1' },
      ]
    : []
  const fixes = valid
    ? ([
        ['AA', 4.5],
        ['AAA', 7],
      ] as const).map(([label, target]) => ({ label, target, color: fixContrast(fg, bg, target) }))
    : []

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Panel title="Preview">
          {valid ? (
            <div className="space-y-2 rounded-xl p-6 ring-1 ring-line" style={{ background: bg, color: fg }} data-testid="contrast-preview">
              <p className="text-3xl font-bold">Large heading text</p>
              <p className="text-base">Body text: the quick brown fox jumps over the lazy dog. Readability matters for everyone.</p>
              <p className="text-sm">Small text, captions and fine print.</p>
              <span className="inline-block rounded-md border-2 px-3 py-1 text-sm font-medium" style={{ borderColor: fg }}>
                Button outline
              </span>
            </div>
          ) : (
            <Notice tone="warning">Enter two valid hex colors.</Notice>
          )}
        </Panel>
        {r && (
          <Panel title="Results">
            <div className="space-y-4">
              <p className="text-4xl font-bold tabular-nums" data-testid="contrast-ratio">
                {formatRatio(r.ratio)}
              </p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {checks.map((c) => (
                  <li key={c.label} className="flex items-center gap-3 px-3 py-2 text-sm">
                    {c.pass ? <Check className="size-4 text-emerald-600" aria-label="Pass" /> : <X className="size-4 text-red-600" aria-label="Fail" />}
                    <span className="flex-1">
                      <span className="font-medium">{c.label}</span> <span className="text-xs text-ink-faint">{c.hint}</span>
                    </span>
                    <span className="text-xs tabular-nums text-ink-faint">needs {c.need}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        )}
      </div>
      <aside className="space-y-5">
        <Panel title="Colors">
          <div className="space-y-4">
            <Field label="Text / foreground">{(id) => <ColorInput id={id} value={fg} onChange={setFg} />}</Field>
            <div className="flex justify-center">
              <Button
                size="sm"
                onClick={() => {
                  setFg(bg)
                  setBg(fg)
                }}
              >
                <ArrowLeftRight className="size-3.5" aria-hidden /> Swap
              </Button>
            </div>
            <Field label="Background">{(id) => <ColorInput id={id} value={bg} onChange={setBg} />}</Field>
          </div>
        </Panel>
        {r && !r.aaaNormal && (
          <Panel title="Suggested fixes">
            <div className="space-y-2">
              <p className="text-xs text-ink-faint">The closest version of your text color (same hue) that passes:</p>
              {fixes.map((f) =>
                f.color ? (
                  <div key={f.label} className="flex items-center gap-2 rounded-lg border border-line p-2 text-sm">
                    <span className="size-6 rounded ring-1 ring-line" style={{ background: f.color }} />
                    <span className="flex-1">
                      <strong>{f.label}</strong> <span className="font-mono text-xs">{f.color}</span>
                    </span>
                    <Button size="sm" onClick={() => setFg(normalizeHex(f.color!))} disabled={normalizeHex(fg) === f.color}>
                      Use
                    </Button>
                  </div>
                ) : (
                  <p key={f.label} className="text-xs text-ink-faint">
                    {f.label}: not reachable with this background.
                  </p>
                ),
              )}
            </div>
          </Panel>
        )}
      </aside>
    </div>
  )
}
