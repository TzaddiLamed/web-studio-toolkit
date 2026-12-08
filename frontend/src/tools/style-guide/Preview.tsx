import { Check, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatRatio, onColor } from '../../lib/color'
import { cn } from '../../lib/cn'
import { contrastAudit, fontStack, googleFontsUrl, palette, resolvedSemantic, spacingTokens, typeStyles, type StyleGuideData } from './model'
import type { SectionId } from './sections-meta'

/**
 * Live style guide page, rendered from the tokens. Scrolls to the section
 * being edited so changes are always visible.
 */
export function Preview({ data, active }: { data: StyleGuideData; active: SectionId }) {
  const sem = resolvedSemantic(data)
  const types = typeStyles(data)
  const audit = contrastAudit(data)
  const failing = audit.filter((a) => !a.pass)
  const root = useRef<HTMLDivElement>(null)
  const gf = data.typography.loadGoogleFonts ? googleFontsUrl(data) : null
  const c = data.components
  const r = (k: keyof StyleGuideData['radii']) => `${data.radii[k]}px`

  useEffect(() => {
    root.current?.querySelector(`[data-section="${active}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [active])

  const vars = {
    '--sg-bg': sem.background,
    '--sg-surface': sem.surface,
    '--sg-text': sem.text,
    '--sg-muted': sem.textMuted,
    '--sg-border': sem.border,
    '--sg-action': sem.action,
    '--sg-action-text': sem.actionText,
    '--sg-focus': sem.focus,
    '--sg-heading': fontStack(data.typography.headingFont),
    '--sg-body': fontStack(data.typography.bodyFont),
    background: sem.background,
    color: sem.text,
    fontFamily: 'var(--sg-body)',
  } as CSSProperties

  const heading = (t: (typeof types)[number] | undefined): CSSProperties =>
    t ? { fontFamily: `var(--sg-${t.font})`, fontSize: t.size, lineHeight: t.lineHeight, fontWeight: t.weight, letterSpacing: `${t.letterSpacing}em` } : {}
  const T = Object.fromEntries(types.map((t) => [t.id, t]))

  return (
    <div ref={root} className="h-full overflow-y-auto" style={vars} data-testid="style-preview">
      {gf && <link rel="stylesheet" href={gf} />}
      <div className="mx-auto max-w-4xl space-y-14 px-10 py-10">
        <Block id="brand" title={null}>
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--sg-muted)' }}>
            Style guide
          </p>
          <h1 style={heading(T.display)}>{data.brand.name || 'Untitled brand'}</h1>
          {data.brand.tagline && <p style={{ ...heading(T.bodyLg), color: 'var(--sg-muted)' }}>{data.brand.tagline}</p>}
          {data.brand.description && <p className="mt-4 max-w-2xl" style={heading(T.body)}>{data.brand.description}</p>}
          {data.brand.voice.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {data.brand.voice.map((v) => (
                <span key={v} className="rounded-full px-3 py-1 text-sm" style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-border)' }}>
                  {v}
                </span>
              ))}
            </div>
          )}
        </Block>

        <Block id="colors" title="Colors" titleStyle={heading(T.h2)}>
          <div className="space-y-5">
            {palette(data).map((p) => (
              <div key={p.key}>
                <div className="mb-1.5 flex items-baseline gap-2">
                  <span className="font-semibold">{p.token.name}</span>
                  <span className="text-sm" style={{ color: 'var(--sg-muted)' }}>
                    {p.token.usage}
                  </span>
                </div>
                <div className="grid overflow-hidden" style={{ gridTemplateColumns: `repeat(${p.shades.length}, minmax(0,1fr))`, borderRadius: r('md') }}>
                  {p.shades.map((s) => (
                    <Swatch key={s.step} hex={s.hex} label={p.token.scale ? String(s.step) : ''} base={s.isBase && p.token.scale} />
                  ))}
                </div>
              </div>
            ))}
            <div>
              <p className="mb-2 font-semibold">Semantic</p>
              <div className="grid grid-cols-4 gap-2">
                {Object.entries(sem).map(([k, v]) => (
                  <div key={k} className="overflow-hidden" style={{ border: '1px solid var(--sg-border)', borderRadius: r('md') }}>
                    <div className="h-10" style={{ background: v }} />
                    <div className="px-2 py-1.5 text-xs">
                      <p className="font-medium">{k.replace(/([A-Z])/g, ' $1').toLowerCase()}</p>
                      <p className="font-mono" style={{ color: 'var(--sg-muted)' }}>
                        {v}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Block>

        <Block id="typography" title="Typography" titleStyle={heading(T.h2)}>
          <p className="mb-4 text-sm" style={{ color: 'var(--sg-muted)' }}>
            Headings: {data.typography.headingFont || 'System'} · Body: {data.typography.bodyFont || 'System'} · Base {data.typography.baseSize}px, ratio {data.typography.ratio}
          </p>
          <div className="divide-y" style={{ borderColor: 'var(--sg-border)' }}>
            {types.map((t) => (
              <div key={t.id} className="grid grid-cols-[120px_1fr] items-baseline gap-4 py-3" style={{ borderColor: 'var(--sg-border)' }}>
                <div className="text-xs" style={{ color: 'var(--sg-muted)' }}>
                  <p className="font-semibold" style={{ color: 'var(--sg-text)' }}>
                    {t.label}
                  </p>
                  <p>
                    {t.size}px / {t.lineHeight} / {t.weight}
                  </p>
                </div>
                <p className="break-words" style={heading(t)}>
                  {t.font === 'heading' ? 'The quick brown fox' : 'The quick brown fox jumps over the lazy dog.'}
                </p>
              </div>
            ))}
          </div>
        </Block>

        <Block id="spacing" title="Spacing & shape" titleStyle={heading(T.h2)}>
          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-1.5">
              {spacingTokens(data)
                .filter((s) => s.px > 0)
                .map((s) => (
                  <div key={s.step} className="flex items-center gap-3 text-xs">
                    <span className="w-16 font-mono" style={{ color: 'var(--sg-muted)' }}>
                      space-{s.step}
                    </span>
                    <span className="h-3 rounded-sm" style={{ width: s.px, background: 'var(--sg-action)', opacity: 0.8 }} />
                    <span>{s.px}px</span>
                  </div>
                ))}
            </div>
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                {(['sm', 'md', 'lg', 'xl', 'full'] as const).map((k) => (
                  <div key={k} className="text-center text-xs">
                    <div className="size-14" style={{ borderRadius: data.radii[k], background: 'var(--sg-surface)', border: '2px solid var(--sg-border)' }} />
                    <p className="mt-1">{k}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-4">
                {(['sm', 'md', 'lg'] as const).map((k) => (
                  <div key={k} className="grid h-16 w-24 place-items-center text-xs" style={{ boxShadow: data.shadows[k], background: sem.background, borderRadius: r('md') }}>
                    shadow-{k}
                  </div>
                ))}
              </div>
              <p className="text-xs" style={{ color: 'var(--sg-muted)' }}>
                Breakpoints: {Object.entries(data.breakpoints).map(([k, v]) => `${k} ${v}`).join(' · ')}
              </p>
            </div>
          </div>
        </Block>

        <Block id="components" title="Components" titleStyle={heading(T.h2)}>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <p className="text-sm font-semibold">Buttons</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  style={{ background: 'var(--sg-action)', color: 'var(--sg-action-text)', borderRadius: r(c.button.radius), padding: `${c.button.paddingY}px ${c.button.paddingX}px`, fontWeight: c.button.weight }}
                >
                  Primary
                </button>
                <button
                  type="button"
                  style={{ color: 'var(--sg-text)', border: '1px solid var(--sg-border)', borderRadius: r(c.button.radius), padding: `${c.button.paddingY - 1}px ${c.button.paddingX - 1}px`, fontWeight: c.button.weight }}
                >
                  Secondary
                </button>
                <button type="button" style={{ color: 'var(--sg-action)', padding: `${c.button.paddingY}px 8px`, fontWeight: c.button.weight }}>
                  Text link
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <button
                  type="button"
                  style={{ background: 'var(--sg-action)', color: 'var(--sg-action-text)', borderRadius: r(c.button.radius), padding: `${c.button.paddingY}px ${c.button.paddingX}px`, fontWeight: c.button.weight, outline: '2px solid var(--sg-focus)', outlineOffset: 2 }}
                >
                  Focused
                </button>
                <button
                  type="button"
                  disabled
                  style={{ background: 'var(--sg-action)', color: 'var(--sg-action-text)', borderRadius: r(c.button.radius), padding: `${c.button.paddingY}px ${c.button.paddingX}px`, fontWeight: c.button.weight, opacity: 0.5 }}
                >
                  Disabled
                </button>
              </div>
              <p className="pt-2 text-sm font-semibold">Input</p>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Email address</span>
                <input
                  readOnly
                  placeholder="you@example.com"
                  className="w-full px-3 outline-none"
                  style={{ height: c.input.height, borderRadius: r(c.input.radius), border: '1px solid var(--sg-border)', background: 'var(--sg-surface)', color: 'var(--sg-text)' }}
                />
                <span className="mt-1 block text-xs" style={{ color: 'var(--sg-muted)' }}>
                  We'll never share it.
                </span>
              </label>
            </div>
            <div>
              <p className="mb-3 text-sm font-semibold">Card</p>
              <div
                style={{
                  background: 'var(--sg-surface)',
                  borderRadius: r(c.card.radius),
                  padding: c.card.padding,
                  boxShadow: c.card.shadow === 'none' ? undefined : data.shadows[c.card.shadow],
                  border: c.card.shadow === 'none' ? '1px solid var(--sg-border)' : undefined,
                }}
              >
                <p style={heading(T.h3)}>Card title</p>
                <p className="mt-2" style={{ ...heading(T.body), color: 'var(--sg-muted)' }}>
                  Supporting text explains what this card is about in a sentence or two.
                </p>
                <button
                  type="button"
                  className="mt-4"
                  style={{ background: 'var(--sg-action)', color: 'var(--sg-action-text)', borderRadius: r(c.button.radius), padding: `${c.button.paddingY}px ${c.button.paddingX}px`, fontWeight: c.button.weight }}
                >
                  Learn more
                </button>
              </div>
            </div>
          </div>
        </Block>

        <Block id="guidelines" title="Guidelines" titleStyle={heading(T.h2)}>
          <div className="space-y-6">
            <div data-testid="contrast-audit">
              <p className="mb-2 text-sm font-semibold">
                Contrast audit{' '}
                <span className={cn('ml-1 rounded-full px-2 py-0.5 text-xs', failing.length ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800')}>
                  {failing.length ? `${failing.length} issue${failing.length > 1 ? 's' : ''}` : 'All pass'}
                </span>
              </p>
              <div className="overflow-hidden text-sm" style={{ border: '1px solid var(--sg-border)', borderRadius: r('md') }}>
                {audit.map((a) => (
                  <div key={a.label} className="flex items-center gap-3 px-3 py-2" style={{ borderTop: '1px solid var(--sg-border)' }}>
                    <span className="grid h-7 w-12 place-items-center rounded text-xs font-semibold" style={{ background: a.bg, color: a.fg, border: '1px solid var(--sg-border)' }}>
                      Aa
                    </span>
                    <span className="flex-1">{a.label}</span>
                    <span className="font-mono text-xs">{formatRatio(a.ratio)}</span>
                    {a.pass ? <Check className="size-4 text-emerald-600" aria-label="Pass" /> : <X className="size-4 text-red-600" aria-label={`Fails (needs ${a.required}:1)`} />}
                  </div>
                ))}
              </div>
            </div>
            {(data.rules.do.length > 0 || data.rules.dont.length > 0) && (
              <div className="grid gap-4 md:grid-cols-2">
                <ul className="space-y-1.5 text-sm">
                  {data.rules.do.filter(Boolean).map((x) => (
                    <li key={x} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> {x}
                    </li>
                  ))}
                </ul>
                <ul className="space-y-1.5 text-sm">
                  {data.rules.dont.filter(Boolean).map((x) => (
                    <li key={x} className="flex gap-2">
                      <X className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden /> {x}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {data.rules.accessibility && <p className="text-sm" style={{ color: 'var(--sg-muted)' }}>{data.rules.accessibility}</p>}
          </div>
        </Block>
      </div>
    </div>
  )
}

function Block({ id, title, titleStyle, children }: { id: SectionId; title: string | null; titleStyle?: CSSProperties; children: ReactNode }) {
  return (
    <section data-section={id} className="scroll-mt-6">
      {title && (
        <h2 className="mb-5" style={titleStyle}>
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

function Swatch({ hex, label, base }: { hex: string; label: string; base: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      title={`Copy ${hex}`}
      onClick={async () => {
        await navigator.clipboard?.writeText(hex)
        setCopied(true)
        setTimeout(() => setCopied(false), 1000)
      }}
      className="flex h-16 flex-col justify-end p-1.5 text-left"
      style={{ background: hex, color: onColor(hex) }}
    >
      <span className="text-[10px] font-semibold">
        {label}
        {base && ' ●'}
      </span>
      <span className="font-mono text-[9px] opacity-80">{copied ? 'Copied!' : hex.slice(1)}</span>
    </button>
  )
}
