import { Badge, ColorInput, Field, Notice, RadioCards, Slider, Toggle } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useHealth } from '../../lib/hooks'
import { MONO_SWATCHES, TINT_SWATCHES, type BackgroundMode, type LogoLook, type RecolorMode } from './settings'

/** Background removal + recolor controls, shared by Logo Prep and Logo Cloud. */
export function LogoLookFields<T extends LogoLook>({
  value,
  onChange,
  allowKeyColor = true,
}: {
  value: T
  onChange: (next: T) => void
  allowKeyColor?: boolean
}) {
  const { data: health } = useHealth()
  const aiAvailable = health?.features.ai_background ?? false
  const set = <K extends keyof LogoLook>(k: K, v: LogoLook[K]) => onChange({ ...value, [k]: v })
  const usesKey = value.background === 'auto' || value.background === 'color'
  const swatches = value.recolor === 'tint' ? TINT_SWATCHES : MONO_SWATCHES

  const bgOptions: { value: BackgroundMode; title: string; description: string; badge?: React.ReactNode; disabled?: boolean }[] = [
    {
      value: 'auto',
      title: 'Remove background: automatic',
      description: 'Finds the solid color around the edges (usually white) and makes it transparent. Best for most logos.',
      badge: <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">Recommended</Badge>,
    },
    ...(allowKeyColor
      ? [{ value: 'color' as const, title: 'Remove a specific color', description: 'Makes the color you choose transparent, e.g. a logo sitting on a colored box.' }]
      : []),
    {
      value: 'ai',
      title: 'Smart cut-out (AI)',
      description: aiAvailable
        ? 'An AI model finds the logo or subject and cuts it out, even from photos, gradients or busy backgrounds. Slower; the first use downloads a ~170 MB model.'
        : 'Not installed on this computer.',
      disabled: !aiAvailable,
    },
    {
      value: 'keep',
      title: 'Keep background',
      description: 'Leaves the image as it is. Use for SVGs and PNGs that are already transparent, or if you want the background.',
    },
  ]

  const colorHelp: Record<RecolorMode, string> = {
    none: 'Keeps the original colors.',
    grayscale: 'Shades of gray. Classic "trusted by" logo rows.',
    tint: 'Like grayscale, but in shades of your color (e.g. gold). The logo’s main color becomes exactly your color; darker and lighter parts become darker and lighter shades.',
    mono: 'Every part becomes exactly one flat color, e.g. all-white logos for dark sections.',
    invert: 'Swaps dark and light. Handy for dark-mode versions of simple logos.',
  }

  return (
    <div className="space-y-4">
      <Field label="Background">{() => <RadioCards label="Background" value={value.background} onChange={(v) => set('background', v)} options={bgOptions} />}</Field>
      {value.background === 'color' && (
        <Field label="Color to remove">{(id) => <ColorInput id={id} value={value.key_color} onChange={(v) => set('key_color', v)} />}</Field>
      )}
      {usesKey && (
        <details className="group rounded-lg border border-line px-3 py-2 open:pb-3">
          <summary className="cursor-pointer select-none text-xs font-medium text-ink-soft">Fine-tune the removal</summary>
          <div className="mt-3 space-y-4">
            <Field label="Tolerance" hint="Raise it if bits of background remain (common with JPGs); lower it if light parts of the logo disappear.">
              {(id) => <Slider id={id} min={0} max={60} value={value.tolerance} onChange={(v) => set('tolerance', v)} />}
            </Field>
            <Field label="Edge softness" hint="Smooth edges with no white halo on dark backgrounds. 0 = hard pixel edges.">
              {(id) => <Slider id={id} min={0} max={100} value={value.softness} onChange={(v) => set('softness', v)} />}
            </Field>
            <Toggle
              checked={value.edges_only}
              onChange={(v) => set('edges_only', v)}
              label="Only remove background around the outside"
              hint="Keeps that color where it's inside the logo, e.g. white text on a red badge."
            />
          </div>
        </details>
      )}
      {value.background === 'ai' && aiAvailable && <Notice>The first AI run can take a minute while the model downloads. After that it's quick.</Notice>}

      <hr className="border-line" />
      <Field label="Color" hint={colorHelp[value.recolor]}>
        {() => (
          <div role="radiogroup" aria-label="Color" className="grid grid-cols-5 gap-1 rounded-lg bg-paper p-1 ring-1 ring-line">
            {(
              [
                ['none', 'Original'],
                ['grayscale', 'Gray'],
                ['tint', 'Tint'],
                ['mono', 'Solid'],
                ['invert', 'Invert'],
              ] as [RecolorMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={value.recolor === m}
                aria-label={RECOLOR_NAMES[m]}
                title={RECOLOR_NAMES[m]}
                onClick={() => set('recolor', m)}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors',
                  value.recolor === m ? 'bg-white text-ink shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink',
                )}
              >
                <span className="h-3 w-7 rounded-sm ring-1 ring-black/10" style={{ background: chipBackground(m, value.color) }} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        )}
      </Field>
      {(value.recolor === 'mono' || value.recolor === 'tint') && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {swatches.map((s) => (
              <button
                key={s.color}
                type="button"
                onClick={() => set('color', s.color)}
                className={cn('flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ring-1 ring-line hover:bg-paper', value.color.toLowerCase() === s.color && 'ring-2 ring-accent')}
              >
                <span className="size-3.5 rounded-sm ring-1 ring-line" style={{ background: s.color }} /> {s.label}
              </button>
            ))}
          </div>
          <ColorInput value={value.color} onChange={(v) => set('color', v)} />
        </div>
      )}
      <Field label="Opacity">
        {(id) => <Slider id={id} min={0.05} max={1} step={0.05} value={value.opacity} onChange={(v) => set('opacity', v)} format={(v) => `${Math.round(v * 100)}%`} />}
      </Field>
    </div>
  )
}

const RECOLOR_NAMES: Record<RecolorMode, string> = {
  none: 'Original colors',
  grayscale: 'Grayscale',
  tint: 'Tint (shades of one color)',
  mono: 'Solid color',
  invert: 'Invert',
}

/** Little preview chip for each color option. */
function chipBackground(mode: RecolorMode, color: string): string {
  switch (mode) {
    case 'none':
      return 'linear-gradient(90deg,#ef4444,#f59e0b,#22c55e,#3b82f6)'
    case 'grayscale':
      return 'linear-gradient(90deg,#111,#888,#eee)'
    case 'tint':
      return `linear-gradient(90deg,color-mix(in srgb,${color} 40%,black),${color},color-mix(in srgb,${color} 25%,white))`
    case 'mono':
      return color
    case 'invert':
      return 'linear-gradient(90deg,#fff 50%,#111 50%)'
  }
}
