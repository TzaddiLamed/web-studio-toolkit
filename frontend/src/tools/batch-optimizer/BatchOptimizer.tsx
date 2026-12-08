import { Play } from 'lucide-react'
import { useCallback, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { FileJobResults } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, ColorInput, Field, Notice, NumberInput, Panel, ProgressBar, Select, Slider, TextInput, Toggle } from '../../components/ui'
import { api, postJson } from '../../lib/api'
import { isImage } from '../../lib/files'
import { useFileSet, useJob, useJobParam } from '../../lib/hooks'
import { useAppStore } from '../../lib/store'
import type { FileJobResult, Job } from '../../lib/types'
import { getTool } from '../registry'
import { DEFAULT_SETTINGS, FORMATS, RESIZE_MODES, validate, type BatchSettings } from './settings'

const tool = getTool('batch-optimizer')!

export default function BatchOptimizer() {
  const [s, setS] = useState<BatchSettings>(DEFAULT_SETTINGS)
  const fileSet = useFileSet(isImage)
  const [jobId, setJobId] = useJobParam()
  const job = useJob<FileJobResult>(jobId)
  const projectId = useAppStore((st) => st.projectId)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const set = <K extends keyof BatchSettings>(key: K, value: BatchSettings[K]) => setS((p) => ({ ...p, [key]: value }))
  const setResize = <K extends keyof BatchSettings['resize']>(key: K, value: BatchSettings['resize'][K]) => setS((p) => ({ ...p, resize: { ...p.resize, [key]: value } }))
  const onLoadPreset = useCallback((p: BatchSettings) => setS({ ...DEFAULT_SETTINGS, ...p, resize: { ...DEFAULT_SETTINGS.resize, ...p.resize } }), [])

  const problem = validate(s)
  const running = job.data && (job.data.status === 'running' || job.data.status === 'queued')
  const mode = RESIZE_MODES.find((m) => m.value === s.resize.mode)!
  const needsBoth = ['cover', 'contain', 'exact'].includes(s.resize.mode)
  const lossy = s.format !== 'png'

  async function run() {
    setError(null)
    setStarting(true)
    try {
      const uploadId = await fileSet.ensureUploaded()
      const started = await api<Job>('/api/tools/batch-optimizer', postJson({ upload_id: uploadId, settings: s, project_id: projectId }))
      setJobId(started.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setStarting(false)
    }
  }

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add images">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} testId="batch-drop" hint="JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, BMP. Folders keep their structure." />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {error && <Notice tone="error">{error}</Notice>}
          {job.data && <FileJobResults job={job.data} />}
          {job.isError && <Notice tone="warning">Those results are no longer available (results are cleared when the app restarts).</Notice>}
        </>
      }
      settings={
        <>
          <Panel title="Presets">
            <PresetBar tool={tool.id} settings={s} onLoad={onLoadPreset} />
          </Panel>
          <Panel title="2. Settings">
            <div className="space-y-5">
              <Field label="Resize" hint={mode.help}>
                {(id) => <Select id={id} value={s.resize.mode} onChange={(v) => setResize('mode', v)} options={RESIZE_MODES} />}
              </Field>
              {s.resize.mode === 'percent' && (
                <Field label="Scale">{(id) => <Slider id={id} min={5} max={200} step={5} value={s.resize.percent} onChange={(v) => setResize('percent', v)} format={(v) => `${v}%`} />}</Field>
              )}
              {['fit', 'cover', 'contain', 'exact'].includes(s.resize.mode) && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={needsBoth ? 'Width (px)' : 'Max width (px)'}>
                    {(id) => <NumberInput id={id} min={1} placeholder={needsBoth ? '' : 'any'} value={s.resize.width} onChange={(v) => setResize('width', v)} />}
                  </Field>
                  <Field label={needsBoth ? 'Height (px)' : 'Max height (px)'}>
                    {(id) => <NumberInput id={id} min={1} placeholder={needsBoth ? '' : 'any'} value={s.resize.height} onChange={(v) => setResize('height', v)} />}
                  </Field>
                </div>
              )}
              {s.resize.mode === 'contain' && (
                <Field label="Padding color">{(id) => <ColorInput id={id} value={s.resize.background} onChange={(v) => setResize('background', v)} allowTransparent />}</Field>
              )}
              {s.resize.mode !== 'none' && (
                <Toggle checked={s.resize.allow_upscale} onChange={(v) => setResize('allow_upscale', v)} label="Allow enlarging small images" hint="Off = images smaller than the target are left at their size (enlarging looks blurry)." />
              )}

              <hr className="border-line" />
              <Field label="Output format">{(id) => <Select id={id} value={s.format} onChange={(v) => set('format', v)} options={FORMATS} />}</Field>
              {lossy && (
                <Field label="Quality" hint={s.target_kb ? 'Upper limit; lowered automatically to hit the target size.' : '75–85 is the sweet spot for the web.'}>
                  {(id) => <Slider id={id} min={10} max={100} value={s.quality} onChange={(v) => set('quality', v)} />}
                </Field>
              )}
              <Field label="Target file size (KB, optional)" hint="Finds the best quality that stays under this size.">
                {(id) => <NumberInput id={id} min={1} placeholder="no target" value={s.target_kb} onChange={(v) => set('target_kb', v)} />}
              </Field>
              {(s.format === 'png' || s.format === 'original') && (
                <Field label="PNG colors (optional)" hint="Reduce PNGs to e.g. 128 colors for much smaller files (great for logos and flat graphics).">
                  {(id) => <NumberInput id={id} min={2} max={256} placeholder="full color" value={s.png_colors} onChange={(v) => set('png_colors', v)} />}
                </Field>
              )}
              {s.format === 'jpeg' && (
                <Field label="Background for transparent areas" hint="JPG has no transparency.">
                  {(id) => <ColorInput id={id} value={s.flatten_color} onChange={(v) => set('flatten_color', v)} />}
                </Field>
              )}

              <hr className="border-line" />
              <Toggle checked={s.strip_metadata} onChange={(v) => set('strip_metadata', v)} label="Remove metadata" hint="Strips camera info and GPS location (recommended)." />
              <Toggle checked={s.keep_color_profile} onChange={(v) => set('keep_color_profile', v)} label="Keep color profile" hint="Keeps colors accurate for wide-gamut photos." />
              <Field label="File names" hint="Tokens: {name} {index} {width} {height} {format}. Extension is added for you.">
                {(id) => <TextInput id={id} value={s.rename_pattern} onChange={(e) => set('rename_pattern', e.target.value)} className="font-mono text-xs" />}
              </Field>
            </div>
          </Panel>
          {problem && fileSet.files.length > 0 && <Notice tone="warning">{problem}</Notice>}
          <Button variant="primary" size="lg" className="w-full" disabled={!fileSet.files.length || !!problem || !!running} loading={starting || fileSet.upload.active} onClick={run} data-testid="run">
            <Play className="size-4" aria-hidden /> Optimize {fileSet.files.length || ''} image{fileSet.files.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    />
  )
}
