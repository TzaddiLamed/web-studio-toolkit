import { Loader2, Play } from 'lucide-react'
import { useCallback, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { FileJobResults } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { PreviewSurface } from '../../components/PreviewSurface'
import { ToolPage } from '../../components/ToolPage'
import { Button, Field, Notice, NumberInput, Panel, ProgressBar, Select, Slider, Toggle } from '../../components/ui'
import { ACCEPT, isImageOrSvg } from '../../lib/files'
import { fileKey, useFileSet, useImagePreview, useToolJob } from '../../lib/hooks'
import type { FileJobResult } from '../../lib/types'
import { getTool } from '../registry'
import { ExportSummary } from './ExportSummary'
import { LogoLookFields } from './LogoLookFields'
import { DEFAULTS, type LogoPrepSettings } from './settings'

const tool = getTool('logo-prep')!

export default function LogoPrep() {
  const [s, setS] = useState<LogoPrepSettings>(DEFAULTS)
  const [previewIndex, setPreviewIndex] = useState(0)
  const fileSet = useFileSet(isImageOrSvg)
  const { job, run, error, starting, running } = useToolJob<FileJobResult>(tool.id, fileSet)
  const set = <K extends keyof LogoPrepSettings>(k: K, v: LogoPrepSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: LogoPrepSettings) => setS({ ...DEFAULTS, ...p }), [])
  const sample = fileSet.files[Math.min(previewIndex, fileSet.files.length - 1)] ?? null
  const hasSvg = fileSet.files.some((f) => f.file.name.toLowerCase().endsWith('.svg'))
  const hasRaster = fileSet.files.some((f) => !f.file.name.toLowerCase().endsWith('.svg'))

  const preview = useImagePreview([s, fileKey(sample?.file)], '/api/tools/logo-prep/preview', () => {
    if (!sample) return null
    const form = new FormData()
    form.append('file', sample.file, sample.file.name)
    form.append('settings', JSON.stringify(s))
    return form
  })

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add logos">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} accept={ACCEPT.logos} testId="logo-drop" title="Drop logos (PNG, JPG, SVG…) or folders" />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {sample && (
            <Panel
              title="Preview"
              actions={
                <div className="flex items-center gap-2">
                  {preview.isFetching && <Loader2 className="size-4 animate-spin text-ink-faint" aria-label="Updating preview" />}
                  {fileSet.files.length > 1 && (
                    <select aria-label="Preview file" className="h-8 max-w-56 rounded-lg border border-line px-2 text-xs" value={previewIndex} onChange={(e) => setPreviewIndex(Number(e.target.value))}>
                      {fileSet.files.map((f, i) => (
                        <option key={f.path} value={i}>
                          {f.path}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              }
            >
              <div className="space-y-3">
                <PreviewSurface>
                  {() =>
                    preview.url ? (
                      <img src={preview.url} alt="Logo preview" className="mx-auto max-h-[50vh] object-contain" data-testid="logo-preview" />
                    ) : (
                      <p className="text-center text-sm text-ink-faint">Rendering…</p>
                    )
                  }
                </PreviewSurface>
                {preview.transparent !== null && (
                  <p className="text-xs text-ink-soft" data-testid="transparency-readout">
                    {preview.transparent > 0
                      ? `Checkerboard = transparent. ${Math.round(preview.transparent * 100)}% of this image is transparent.`
                      : 'This image has no transparent areas.'}
                  </p>
                )}
                {preview.error && <Notice tone="error">{preview.error.message}</Notice>}
                {preview.warnings.map((w) => (
                  <Notice key={w} tone="warning">
                    {w}
                  </Notice>
                ))}
              </div>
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
          <Panel title="2. Treatment">
            <LogoLookFields value={s} onChange={setS} />
          </Panel>
          <Panel title="3. Output">
            <div className="space-y-4">
              <Toggle checked={s.trim} onChange={(v) => set('trim', v)} label="Trim empty space" hint="Crops tightly around the logo so it aligns properly in layouts." />
              <Field label="Padding (px)" hint="Transparent space added around the logo.">
                {(id) => <NumberInput id={id} min={0} max={1000} value={s.padding} onChange={(v) => set('padding', v ?? 0)} />}
              </Field>
              <Field label="Format" hint="Auto keeps SVGs as SVG (sharp at any size) and saves everything else as transparent PNG.">
                {(id) => (
                  <Select
                    id={id}
                    value={s.format}
                    onChange={(v) => set('format', v)}
                    options={[
                      { value: 'auto', label: 'Auto (SVG stays SVG, others → PNG)' },
                      { value: 'png', label: 'PNG' },
                      { value: 'webp', label: 'WebP' },
                      { value: 'svg', label: 'SVG (SVG inputs only)' },
                    ]}
                  />
                )}
              </Field>
              {hasSvg && (s.format === 'png' || s.format === 'webp') && (
                <Field label="SVG export size (longest side)">
                  {(id) => <Slider id={id} min={128} max={4096} step={64} value={s.svg_raster_size} onChange={(v) => set('svg_raster_size', v)} format={(v) => `${v}px`} />}
                </Field>
              )}
            </div>
          </Panel>
          {fileSet.files.length > 0 && (
            <ExportSummary settings={s} hasSvg={hasSvg} hasRaster={hasRaster} previewName={sample?.path ?? null} previewTransparent={preview.transparent} />
          )}
          <Button variant="primary" size="lg" className="w-full" disabled={!fileSet.files.length || running} loading={starting || fileSet.upload.active} onClick={() => run(s)} data-testid="run">
            <Play className="size-4" aria-hidden /> Process {fileSet.files.length || ''} logo{fileSet.files.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    />
  )
}
