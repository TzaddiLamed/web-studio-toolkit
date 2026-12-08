import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, Loader2, PackageCheck } from 'lucide-react'
import { useCallback, useState } from 'react'
import { CodeBlock } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { JobProgress } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { PreviewSurface } from '../../components/PreviewSurface'
import { ToolPage } from '../../components/ToolPage'
import { Button, Field, Notice, NumberInput, Panel, ProgressBar, Segmented, Select, Slider, TextInput, Toggle } from '../../components/ui'
import { api, downloadFile, postJson } from '../../lib/api'
import { cn } from '../../lib/cn'
import { ACCEPT, isImageOrSvg } from '../../lib/files'
import { fileKey, useDebounced, useFileSet, useToolJob } from '../../lib/hooks'
import type { JobResultBase } from '../../lib/types'
import { LogoLookFields } from '../logo-prep/LogoLookFields'
import { LOOK_DEFAULTS, type LogoLook } from '../logo-prep/settings'
import { getTool } from '../registry'

const tool = getTool('logo-cloud')!

/** Mirrors backend/app/tools/logo_cloud/schemas.py */
interface LogoCloudSettings extends LogoLook {
  base_size: number
  max_width: number
  max_height: number
  density_compensation: boolean
  retina: 1 | 2 | 3
  format: 'auto' | 'png' | 'webp' | 'svg'
  url_prefix: string
  gap: number
}

const DEFAULTS: LogoCloudSettings = {
  ...LOOK_DEFAULTS,
  recolor: 'grayscale',
  color: '#6b7280',
  base_size: 48,
  max_width: 180,
  max_height: 64,
  density_compensation: true,
  retina: 2,
  format: 'auto',
  url_prefix: '/images/logos/',
  gap: 48,
}

interface CloudResult extends JobResultBase {
  output_path: string
}

/** Response of POST /api/tools/logo-cloud/preview */
interface CloudPreview {
  logos: { index: number; input_path: string; alt: string; display_width: number; display_height: number; src: string; warnings: string[] }[]
  errors: { index: number; input_path: string; error: string }[]
  snippets: { html: string; tailwind: string }
}

export default function LogoCloud() {
  const [s, setS] = useState<LogoCloudSettings>(DEFAULTS)
  const [snippet, setSnippet] = useState<'html' | 'tailwind'>('html')
  const fileSet = useFileSet(isImageOrSvg)
  const { job, run, error, starting, running } = useToolJob<CloudResult>(tool.id, fileSet)
  const set = <K extends keyof LogoCloudSettings>(k: K, v: LogoCloudSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: LogoCloudSettings) => setS({ ...DEFAULTS, ...p }), [])

  // Live preview: re-renders automatically ~0.4 s after any setting changes.
  const debounced = useDebounced(s, 400)
  const { ensureUploaded } = fileSet
  const preview = useQuery({
    queryKey: ['logo-cloud-preview', debounced, ...fileSet.files.map((f) => fileKey(f.file))],
    enabled: fileSet.files.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
    queryFn: async () => {
      const uploadId = await ensureUploaded()
      return api<CloudPreview>('/api/tools/logo-cloud/preview', postJson({ upload_id: uploadId, settings: debounced }))
    },
  })
  const p = fileSet.files.length ? preview.data : undefined
  const updating = preview.isFetching || s !== debounced
  const exportJob = job.data

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add the logos">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} accept={ACCEPT.logos} testId="cloud-drop" title="Drop all the logos for the cloud" hint="PNG, JPG or SVG. White backgrounds are removed automatically." />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {fileSet.files.length > 0 && (
            <Panel
              title="Live preview"
              actions={
                <span className="flex items-center gap-1.5 text-xs text-ink-faint" aria-live="polite" data-testid="preview-status">
                  {updating ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden /> Updating…
                    </>
                  ) : (
                    p && 'Up to date'
                  )}
                </span>
              }
            >
              <div className="space-y-4">
                {preview.error && <Notice tone="error">{(preview.error as Error).message}</Notice>}
                {!p && !preview.error && <p className="text-sm text-ink-faint">Preparing logos… (the first time takes a moment; changes after that are quick)</p>}
                {p && (
                  <>
                    <PreviewSurface initial="light" testId="cloud-preview">
                      {() => (
                        <ul className={cn('flex flex-wrap items-center justify-center transition-opacity', updating && 'opacity-60')} style={{ gap: s.gap }}>
                          {p.logos.map((lg) => (
                            <li key={lg.index}>
                              <img src={lg.src} alt={lg.alt} width={lg.display_width} height={lg.display_height} title={`${lg.input_path}: ${lg.display_width}×${lg.display_height}px`} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </PreviewSurface>
                    <p className="text-xs text-ink-faint">Shown at the real display size and updated as you change settings. Hover a logo to see its size.</p>
                    {p.errors.map((e) => (
                      <Notice key={`e${e.index}`} tone="error">
                        <strong>{e.input_path}:</strong> {e.error}
                      </Notice>
                    ))}
                    {p.logos
                      .filter((lg) => lg.warnings.length)
                      .map((lg) => (
                        <Notice key={`w${lg.index}`} tone="warning">
                          <strong>{lg.input_path}:</strong> {lg.warnings.join(' ')}
                        </Notice>
                      ))}
                    <div className="space-y-2">
                      <Segmented
                        value={snippet}
                        onChange={setSnippet}
                        options={[
                          { value: 'html', label: 'HTML' },
                          { value: 'tailwind', label: 'Tailwind' },
                        ]}
                      />
                      <CodeBlock code={p.snippets[snippet]} title={snippet === 'html' ? 'HTML snippet' : 'Tailwind snippet'} />
                    </div>
                  </>
                )}
              </div>
            </Panel>
          )}
        </>
      }
      settings={
        <>
          <Panel title="Presets">
            <PresetBar tool={tool.id} settings={s} onLoad={onLoadPreset} />
          </Panel>
          <Panel title="2. Look">
            <LogoLookFields value={s} onChange={setS} allowKeyColor={false} />
          </Panel>
          <Panel title="3. Sizing">
            <div className="space-y-4">
              <Field label="Base size" hint="How tall a square logo is shown. Every other logo gets the same visual weight.">
                {(id) => <Slider id={id} min={16} max={160} value={s.base_size} onChange={(v) => set('base_size', v)} format={(v) => `${v}px`} />}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Max width (px)">{(id) => <NumberInput id={id} min={8} value={s.max_width} onChange={(v) => set('max_width', v ?? 180)} />}</Field>
                <Field label="Max height (px)">{(id) => <NumberInput id={id} min={8} value={s.max_height} onChange={(v) => set('max_height', v ?? 64)} />}</Field>
              </div>
              <Toggle checked={s.density_compensation} onChange={(v) => set('density_compensation', v)} label="Balance light & bold logos" hint="Thin, airy logos get slightly more room so they don't look smaller than solid ones." />
              <Field label="Gap between logos">{(id) => <Slider id={id} min={8} max={120} value={s.gap} onChange={(v) => set('gap', v)} format={(v) => `${v}px`} />}</Field>
            </div>
          </Panel>
          <Panel title="4. Export">
            <div className="space-y-4">
              <Field label="Format">
                {(id) => (
                  <Select
                    id={id}
                    value={s.format}
                    onChange={(v) => set('format', v)}
                    options={[
                      { value: 'auto', label: 'Auto (SVG stays SVG, others → PNG)' },
                      { value: 'png', label: 'PNG' },
                      { value: 'webp', label: 'WebP' },
                    ]}
                  />
                )}
              </Field>
              <Field label="Pixel density" hint="2× looks sharp on retina screens.">
                {(id) => (
                  <Select
                    id={id}
                    value={String(s.retina) as '1' | '2' | '3'}
                    onChange={(v) => set('retina', Number(v) as 1 | 2 | 3)}
                    options={[
                      { value: '1', label: '1×' },
                      { value: '2', label: '2× (recommended)' },
                      { value: '3', label: '3×' },
                    ]}
                  />
                )}
              </Field>
              <Field label="URL prefix" hint="Where the logos will live on your site (used in the snippet).">
                {(id) => <TextInput id={id} value={s.url_prefix} onChange={(e) => set('url_prefix', e.target.value)} className="font-mono text-xs" />}
              </Field>
            </div>
          </Panel>
          {error && <Notice tone="error">{error}</Notice>}
          {exportJob && exportJob.status !== 'done' && <JobProgress job={exportJob} />}
          {exportJob?.status === 'done' && exportJob.download_url && (
            <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
              <p>
                <strong>{exportJob.summary.logos ?? exportJob.succeeded} logos exported</strong> with the HTML and Tailwind snippets.
              </p>
              <Button variant="primary" className="w-full" onClick={() => downloadFile(exportJob.download_url!)} data-testid="download-zip">
                <Download className="size-4" aria-hidden /> Download ZIP
              </Button>
            </div>
          )}
          <Button variant="primary" size="lg" className="w-full" disabled={fileSet.files.length < 1 || running} loading={starting || fileSet.upload.active || running} onClick={() => run(s)} data-testid="run">
            <PackageCheck className="size-4" aria-hidden /> Export logo files
          </Button>
        </>
      }
    />
  )
}
