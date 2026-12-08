import { Grid3x3, Loader2, Play } from 'lucide-react'
import { useCallback, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { FileJobResults } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, ColorInput, Field, Notice, Panel, ProgressBar, Segmented, Select, Slider, TextInput, Toggle } from '../../components/ui'
import { api, postJson } from '../../lib/api'
import { cn } from '../../lib/cn'
import { isImage } from '../../lib/files'
import { fileKey, useFileSet, useFonts, useImagePreview, useJob, useJobParam } from '../../lib/hooks'
import { useAppStore } from '../../lib/store'
import type { FileJobResult, Job } from '../../lib/types'
import { uploadFiles } from '../../lib/uploads'
import { getTool } from '../registry'
import { DEFAULTS, GRID_POSITIONS, type WatermarkSettings } from './settings'

const tool = getTool('watermark')!

export default function Watermark() {
  const [s, setS] = useState<WatermarkSettings>(DEFAULTS)
  const [logo, setLogo] = useState<File | null>(null)
  const fileSet = useFileSet(isImage)
  const [jobId, setJobId] = useJobParam()
  const job = useJob<FileJobResult>(jobId)
  const projectId = useAppStore((st) => st.projectId)
  const { data: fonts = [] } = useFonts()
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const set = <K extends keyof WatermarkSettings>(k: K, v: WatermarkSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: WatermarkSettings) => setS({ ...DEFAULTS, ...p }), [])
  const sample = fileSet.files[0]?.file ?? null
  const running = job.data && (job.data.status === 'running' || job.data.status === 'queued')
  const tiled = s.position === 'tiled'

  // Live preview on the first image.
  const previewable = !!sample && !(s.kind === 'logo' && !logo) && !(s.kind === 'text' && !s.text.trim())
  const preview = useImagePreview([s, fileKey(sample), fileKey(logo), previewable], '/api/tools/watermark/preview', () => {
    if (!previewable || !sample) return null
    const form = new FormData()
    form.append('file', sample)
    form.append('settings', JSON.stringify(s))
    if (logo) form.append('logo', logo)
    return form
  })
  const previewUrl = previewable ? preview.url : null
  const previewLoading = preview.isFetching

  async function run() {
    setError(null)
    setStarting(true)
    try {
      const uploadId = await fileSet.ensureUploaded()
      const logoUploadId = s.kind === 'logo' && logo ? (await uploadFiles([{ file: logo, path: logo.name }])).upload_id : null
      const started = await api<Job>('/api/tools/watermark', postJson({ upload_id: uploadId, logo_upload_id: logoUploadId, settings: s, project_id: projectId }))
      setJobId(started.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setStarting(false)
    }
  }

  const blocked = !fileSet.files.length || (s.kind === 'logo' && !logo) || (s.kind === 'text' && !s.text.trim())

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add images">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} testId="watermark-drop" />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {sample && (
            <Panel title="Preview (first image)" actions={previewLoading && <Loader2 className="size-4 animate-spin text-ink-faint" aria-label="Updating preview" />}>
              {previewUrl ? (
                <img src={previewUrl} alt="Watermark preview" className="checkerboard mx-auto max-h-[60vh] rounded-lg ring-1 ring-line" data-testid="watermark-preview" />
              ) : (
                <p className="text-sm text-ink-faint">{s.kind === 'logo' && !logo ? 'Add a logo to see the preview.' : 'Rendering…'}</p>
              )}
            </Panel>
          )}
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {error && <Notice tone="error">{error}</Notice>}
          {job.data && <FileJobResults job={job.data} showSavings={false} />}
        </>
      }
      settings={
        <>
          <Panel title="Presets">
            <PresetBar tool={tool.id} settings={s} onLoad={onLoadPreset} />
          </Panel>
          <Panel title="2. Watermark">
            <div className="space-y-4">
              <Segmented
                className="w-full [&>button]:flex-1"
                value={s.kind}
                onChange={(v) => set('kind', v)}
                options={[
                  { value: 'text', label: 'Text' },
                  { value: 'logo', label: 'Logo' },
                ]}
              />
              {s.kind === 'text' ? (
                <>
                  <Field label="Text">{(id) => <TextInput id={id} value={s.text} maxLength={100} onChange={(e) => set('text', e.target.value)} placeholder="e.g. PROOF, DRAFT, © Studio" />}</Field>
                  <Field label="Font">
                    {(id) => <Select id={id} value={s.font ?? ''} onChange={(v) => set('font', v || null)} options={[{ value: '', label: 'Default' }, ...fonts.map((f) => ({ value: f.id, label: f.name }))]} />}
                  </Field>
                  <Field label="Color">{(id) => <ColorInput id={id} value={s.color} onChange={(v) => set('color', v)} />}</Field>
                  <Toggle checked={s.outline} onChange={(v) => set('outline', v)} label="Subtle outline" hint="Keeps text visible on both light and dark photos." />
                </>
              ) : (
                <Field label="Logo file" hint="A PNG with transparency works best.">
                  {() =>
                    logo ? (
                      <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                        <span className="truncate">{logo.name}</span>
                        <Button size="sm" variant="ghost" onClick={() => setLogo(null)}>Remove</Button>
                      </div>
                    ) : (
                      <DropZone compact multiple={false} onFiles={(f) => f[0] && setLogo(f[0].file)} title="Drop your logo" accept="image/*" testId="watermark-logo" />
                    )
                  }
                </Field>
              )}
              <hr className="border-line" />
              <Field label="Position">
                {() => (
                  <div className="flex items-start gap-3">
                    <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Position">
                      {GRID_POSITIONS.map((p) => (
                        <button
                          key={p}
                          role="radio"
                          aria-checked={s.position === p}
                          aria-label={p}
                          onClick={() => set('position', p)}
                          className={cn('size-8 rounded-md ring-1 ring-line transition', s.position === p ? 'bg-accent ring-accent' : 'bg-white hover:bg-paper')}
                        >
                          <span className={cn('mx-auto block size-2 rounded-full', s.position === p ? 'bg-white' : 'bg-line-strong')} />
                        </button>
                      ))}
                    </div>
                    <Button variant={tiled ? 'primary' : 'secondary'} onClick={() => set('position', tiled ? 'bottom-right' : 'tiled')} aria-pressed={tiled}>
                      <Grid3x3 className="size-4" aria-hidden /> Tiled
                    </Button>
                  </div>
                )}
              </Field>
              <Field label="Size" hint="Width of the watermark relative to the image.">
                {(id) => <Slider id={id} min={0.05} max={0.8} step={0.01} value={s.scale} onChange={(v) => set('scale', v)} format={(v) => `${Math.round(v * 100)}%`} />}
              </Field>
              <Field label="Opacity">{(id) => <Slider id={id} min={0.05} max={1} step={0.05} value={s.opacity} onChange={(v) => set('opacity', v)} format={(v) => `${Math.round(v * 100)}%`} />}</Field>
              {tiled ? (
                <>
                  <Field label="Angle">{(id) => <Slider id={id} min={-90} max={90} value={s.rotation} onChange={(v) => set('rotation', v)} format={(v) => `${v}°`} />}</Field>
                  <Field label="Spacing">{(id) => <Slider id={id} min={0.2} max={3} step={0.1} value={s.tile_gap} onChange={(v) => set('tile_gap', v)} format={(v) => `${v.toFixed(1)}×`} />}</Field>
                </>
              ) : (
                <Field label="Edge margin">{(id) => <Slider id={id} min={0} max={0.15} step={0.005} value={s.margin} onChange={(v) => set('margin', v)} format={(v) => `${(v * 100).toFixed(1)}%`} />}</Field>
              )}
              <hr className="border-line" />
              <Field label="Output format">
                {(id) => (
                  <Select
                    id={id}
                    value={s.format}
                    onChange={(v) => set('format', v)}
                    options={[
                      { value: 'original', label: 'Keep original' },
                      { value: 'jpeg', label: 'JPG' },
                      { value: 'webp', label: 'WebP' },
                      { value: 'png', label: 'PNG' },
                      { value: 'avif', label: 'AVIF' },
                    ]}
                  />
                )}
              </Field>
            </div>
          </Panel>
          <Button variant="primary" size="lg" className="w-full" disabled={blocked || !!running} loading={starting || fileSet.upload.active} onClick={run} data-testid="run">
            <Play className="size-4" aria-hidden /> Watermark {fileSet.files.length || ''} image{fileSet.files.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    />
  )
}
