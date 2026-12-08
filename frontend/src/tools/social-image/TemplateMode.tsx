import { ImagePlus, Loader2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { PresetBar } from '../../components/PresetBar'
import { Button, ColorInput, Field, Notice, Panel, Segmented, Select, Slider, TextInput } from '../../components/ui'
import { api } from '../../lib/api'
import { useDocumentList, type Doc } from '../../lib/documents'
import { fileKey, useFonts, useImagePreview } from '../../lib/hooks'
import { LinkCardPreview } from './LinkCardPreview'
import { normalizeStyleGuide, socialColors, type StyleGuideData } from '../style-guide/model'
import { SIZE_PRESETS, TEMPLATE_DEFAULTS, type TemplateSettings } from './settings'

function buildForm(s: TemplateSettings, bg: File | null, logo: File | null, preview: boolean) {
  const form = new FormData()
  form.append('settings', JSON.stringify(s))
  if (bg && (s.background === 'image' || s.layout === 'split')) form.append('background', bg)
  if (logo) form.append('logo', logo)
  form.append('preview', String(preview))
  return form
}

/** Mode 2: design a branded card from a template. */
/** `onCreate` starts the job (see SocialImage.tsx); the result shows below, like other tools. */
export function TemplateMode({ onCreate, creating }: { onCreate: (path: string, form: FormData) => Promise<unknown>; creating: boolean }) {
  const [s, setS] = useState<TemplateSettings>(TEMPLATE_DEFAULTS)
  const [bg, setBg] = useState<File | null>(null)
  const [logo, setLogo] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { data: fonts = [] } = useFonts()
  const { data: guides = [] } = useDocumentList('style-guide') // this project's style guides
  const [guideNote, setGuideNote] = useState<string | null>(null)

  /** Apply a style guide's colors (and heading font, if it's installed here). */
  async function applyGuide(id: string) {
    if (!id) return
    const doc = await api<Doc<StyleGuideData>>(`/api/documents/${id}`)
    const c = socialColors(normalizeStyleGuide(doc.data))
    const font = fonts.find((f) => f.name.toLowerCase() === c.headingFont.trim().toLowerCase())
    setS((p) => ({ ...p, color1: c.color1, color2: c.color2, text_color: c.text_color, accent_color: c.accent_color, ...(font ? { font: font.id } : {}) }))
    setGuideNote(font || !c.headingFont ? `Applied “${doc.name}”.` : `Applied “${doc.name}” colors. Its font “${c.headingFont}” isn't installed on this computer, so the current font was kept.`)
  }
  const set = <K extends keyof TemplateSettings>(k: K, v: TemplateSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: TemplateSettings) => setS({ ...TEMPLATE_DEFAULTS, ...p }), [])
  const preview = useImagePreview([s, fileKey(bg), fileKey(logo)], '/api/tools/social-image/template', () => buildForm(s, bg, logo, true))
  const previewUrl = preview.url
  const loading = preview.isFetching
  const shownError = error ?? (preview.error ? preview.error.message : null)

  async function createCard() {
    setError(null)
    const form = buildForm(s, bg, logo, false)
    form.delete('preview')
    try {
      await onCreate('/api/tools/social-image/template-job', form)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const sizeId = SIZE_PRESETS.find((p) => p.width === s.width && p.height === s.height)?.id ?? 'og'
  const needsImage = s.background === 'image' || s.layout === 'split'

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Panel title="Preview" actions={loading && <Loader2 className="size-4 animate-spin text-ink-faint" aria-label="Updating preview" />}>
          <div className="space-y-4">
            <div className="overflow-hidden rounded-lg bg-ink/5 ring-1 ring-line" style={{ aspectRatio: `${s.width}/${s.height}` }}>
              {previewUrl && <img src={previewUrl} alt="Social card preview" className="h-full w-full object-cover" data-testid="template-preview" />}
            </div>
            {shownError && <Notice tone="error">{shownError}</Notice>}
            <LinkCardPreview image={previewUrl} ratio={s.width / s.height} />
          </div>
        </Panel>
      </div>
      <aside className="space-y-5">
        <Panel title="Presets">
          <PresetBar tool="social-image" settings={s} onLoad={onLoadPreset} />
        </Panel>
        <Panel title="Content">
          <div className="space-y-4">
            <Field label="Small label (optional)" hint="e.g. your site name or a category.">{(id) => <TextInput id={id} value={s.eyebrow} maxLength={80} onChange={(e) => set('eyebrow', e.target.value)} />}</Field>
            <Field label="Title" hint="Shrinks automatically to fit.">
              {(id) => (
                <textarea id={id} rows={3} maxLength={200} value={s.title} onChange={(e) => set('title', e.target.value)} className="w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20" />
              )}
            </Field>
            <Field label="Subtitle (optional)">{(id) => <TextInput id={id} value={s.subtitle} maxLength={300} onChange={(e) => set('subtitle', e.target.value)} />}</Field>
            <Field label="Logo (optional)" hint="PNG or SVG-exported PNG with transparency works best.">
              {() =>
                logo ? (
                  <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                    <span className="truncate">{logo.name}</span>
                    <Button size="sm" variant="ghost" onClick={() => setLogo(null)}>Remove</Button>
                  </div>
                ) : (
                  <DropZone compact multiple={false} onFiles={(f) => f[0] && setLogo(f[0].file)} title="Drop a logo" accept="image/*" />
                )
              }
            </Field>
            {logo && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Logo position">
                  {(id) => (
                    <Select
                      id={id}
                      value={s.logo_position}
                      onChange={(v) => set('logo_position', v)}
                      options={[
                        { value: 'top-left', label: 'Top left' },
                        { value: 'top-right', label: 'Top right' },
                        { value: 'bottom-left', label: 'Bottom left' },
                        { value: 'bottom-right', label: 'Bottom right' },
                      ]}
                    />
                  )}
                </Field>
                <Field label="Logo height">{(id) => <Slider id={id} min={24} max={160} value={s.logo_height} onChange={(v) => set('logo_height', v)} format={(v) => `${v}px`} />}</Field>
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Design">
          <div className="space-y-4">
            {guides.length > 0 && (
              <Field label="Use a style guide" hint="Fills in the brand colors (and font, when installed).">
                {(id) => (
                  <Select
                    id={id}
                    value=""
                    onChange={applyGuide}
                    options={[{ value: '', label: 'Choose a style guide…' }, ...guides.map((g) => ({ value: String(g.id), label: g.name }))]}
                  />
                )}
              </Field>
            )}
            {guideNote && <Notice>{guideNote}</Notice>}
            <Field label="Layout">
              {() => (
                <Segmented
                  className="w-full [&>button]:flex-1"
                  value={s.layout}
                  onChange={(v) => set('layout', v)}
                  options={[
                    { value: 'left', label: 'Left' },
                    { value: 'centered', label: 'Centered' },
                    { value: 'split', label: 'Split' },
                  ]}
                />
              )}
            </Field>
            {s.layout !== 'split' && (
              <Field label="Background">
                {() => (
                  <Segmented
                    className="w-full [&>button]:flex-1"
                    value={s.background}
                    onChange={(v) => set('background', v)}
                    options={[
                      { value: 'solid', label: 'Solid' },
                      { value: 'gradient', label: 'Gradient' },
                      { value: 'image', label: 'Photo' },
                    ]}
                  />
                )}
              </Field>
            )}
            {needsImage && (
              <Field label={s.layout === 'split' ? 'Photo (right half)' : 'Background photo'}>
                {() =>
                  bg ? (
                    <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                      <span className="truncate">{bg.name}</span>
                      <Button size="sm" variant="ghost" onClick={() => setBg(null)}>Remove</Button>
                    </div>
                  ) : (
                    <DropZone compact multiple={false} onFiles={(f) => f[0] && setBg(f[0].file)} title="Drop a photo" accept="image/*" />
                  )
                }
              </Field>
            )}
            <Field label={s.background === 'gradient' && s.layout !== 'split' ? 'Gradient start' : 'Background color'}>{(id) => <ColorInput id={id} value={s.color1} onChange={(v) => set('color1', v)} />}</Field>
            {(s.background === 'gradient' || s.layout === 'split') && (
              <Field label={s.layout === 'split' ? 'Right side color (no photo)' : 'Gradient end'}>{(id) => <ColorInput id={id} value={s.color2} onChange={(v) => set('color2', v)} />}</Field>
            )}
            {s.background === 'gradient' && s.layout !== 'split' && (
              <Field label="Direction">
                {(id) => (
                  <Select
                    id={id}
                    value={s.gradient_direction}
                    onChange={(v) => set('gradient_direction', v)}
                    options={[
                      { value: 'diagonal', label: 'Diagonal ↘' },
                      { value: 'horizontal', label: 'Horizontal →' },
                      { value: 'vertical', label: 'Vertical ↓' },
                    ]}
                  />
                )}
              </Field>
            )}
            {s.background === 'image' && s.layout !== 'split' && (
              <Field label="Darken photo" hint="Keeps text readable over busy photos.">
                {(id) => <Slider id={id} min={0} max={0.9} step={0.05} value={s.overlay_opacity} onChange={(v) => set('overlay_opacity', v)} format={(v) => `${Math.round(v * 100)}%`} />}
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Text color">{(id) => <ColorInput id={id} value={s.text_color} onChange={(v) => set('text_color', v)} />}</Field>
              <Field label="Accent (label)">{(id) => <ColorInput id={id} value={s.accent_color} onChange={(v) => set('accent_color', v)} />}</Field>
            </div>
            <Field label="Font" hint="Fonts installed on this computer. Add .ttf files to backend/app/assets/fonts for more.">
              {(id) => <Select id={id} value={s.font ?? ''} onChange={(v) => set('font', v || null)} options={[{ value: '', label: 'Default' }, ...fonts.map((f) => ({ value: f.id, label: f.name }))]} />}
            </Field>
            <Field label="Max title size">{(id) => <Slider id={id} min={32} max={140} value={s.title_max_size} onChange={(v) => set('title_max_size', v)} format={(v) => `${v}px`} />}</Field>
            <Field label="Padding">{(id) => <Slider id={id} min={24} max={160} value={s.padding} onChange={(v) => set('padding', v)} format={(v) => `${v}px`} />}</Field>
          </div>
        </Panel>
        <Panel title="Export">
          <div className="space-y-4">
            <Field label="Size">
              {(id) => (
                <Select
                  id={id}
                  value={sizeId}
                  onChange={(v) => {
                    const p = SIZE_PRESETS.find((x) => x.id === v)!
                    setS((prev) => ({ ...prev, width: p.width, height: p.height }))
                  }}
                  options={SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                />
              )}
            </Field>
            <Field label="Format">
              {(id) => (
                <Select
                  id={id}
                  value={s.format}
                  onChange={(v) => set('format', v)}
                  options={[
                    { value: 'png', label: 'PNG (sharpest text)' },
                    { value: 'jpeg', label: 'JPG (smaller, best with photos)' },
                    { value: 'webp', label: 'WebP' },
                  ]}
                />
              )}
            </Field>
            <Button variant="primary" size="lg" className="w-full" loading={creating} onClick={createCard} data-testid="export-template">
              <ImagePlus className="size-4" aria-hidden /> Create {s.width}×{s.height} card
            </Button>
          </div>
        </Panel>
      </aside>
    </div>
  )
}
