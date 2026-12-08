import { Download, Play, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { CodeBlock, CopyButton } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { JobProgress } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, Field, Notice, NumberInput, Panel, ProgressBar, TextInput, Toggle } from '../../components/ui'
import { api, downloadFile, postJson } from '../../lib/api'
import { isImage } from '../../lib/files'
import { formatBytes, formatLabel } from '../../lib/format'
import { useFileSet, useJob, useJobParam } from '../../lib/hooks'
import { useAppStore } from '../../lib/store'
import type { Job, JobResultBase } from '../../lib/types'
import { getTool } from '../registry'
import { addWidth, DEFAULTS, FORMAT_ORDER, toggleFormat, type ResponsiveSettings } from './settings'

const tool = getTool('responsive-set')!

interface ResponsiveResult extends JobResultBase {
  source_width: number
  source_height: number
  outputs: { path: string; format: string; width: number; height: number; bytes: number }[]
  snippet: string
  lqip: string | null
  blurhash: string | null
}

export default function ResponsiveSet() {
  const [s, setS] = useState<ResponsiveSettings>(DEFAULTS)
  const [newWidth, setNewWidth] = useState<number | null>(null)
  const fileSet = useFileSet(isImage)
  const [jobId, setJobId] = useJobParam()
  const job = useJob<ResponsiveResult>(jobId)
  const projectId = useAppStore((st) => st.projectId)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const set = <K extends keyof ResponsiveSettings>(k: K, v: ResponsiveSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: ResponsiveSettings) => setS({ ...DEFAULTS, ...p }), [])
  const running = job.data && (job.data.status === 'running' || job.data.status === 'queued')

  function onAddWidth() {
    set('widths', addWidth(s.widths, newWidth))
    setNewWidth(null)
  }

  async function run() {
    setError(null)
    setStarting(true)
    try {
      const uploadId = await fileSet.ensureUploaded()
      const started = await api<Job>('/api/tools/responsive-set', postJson({ upload_id: uploadId, settings: s, project_id: projectId }))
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
              <DropZone onFiles={fileSet.add} testId="responsive-drop" hint="Each image gets its own set of sizes and its own snippet." />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {error && <Notice tone="error">{error}</Notice>}
          {job.data && (
            <Panel
              title="Results"
              actions={
                job.data.download_url && (
                  <Button variant="primary" size="sm" onClick={() => downloadFile(job.data!.download_url!)} data-testid="download-zip">
                    <Download className="size-3.5" aria-hidden /> Download all (ZIP)
                  </Button>
                )
              }
            >
              <div className="space-y-6">
                <JobProgress job={job.data} />
                {job.data.results.map((r) =>
                  r.status === 'error' ? (
                    <Notice key={r.index} tone="error">
                      {r.input_path}: {r.error}
                    </Notice>
                  ) : (
                    <div key={r.index} className="space-y-3" data-testid="responsive-result">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold">{r.input_path}</h3>
                        <span className="text-xs text-ink-faint">
                          source {r.source_width}×{r.source_height} · {r.outputs.length} files
                        </span>
                      </div>
                      <CodeBlock code={r.snippet} title="<picture> snippet" />
                      <div className="flex flex-wrap gap-1.5">
                        {r.outputs.map((o) => (
                          <span key={o.path} className="rounded-md bg-paper px-2 py-1 text-[11px] tabular-nums text-ink-soft ring-1 ring-line">
                            {o.width}w {formatLabel(o.format)} · {formatBytes(o.bytes)}
                          </span>
                        ))}
                      </div>
                      {(r.lqip || r.blurhash) && (
                        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-soft">
                          {r.lqip && (
                            <span className="flex items-center gap-2">
                              <img src={r.lqip} alt="Blurred placeholder" className="h-10 rounded object-cover blur-[2px]" style={{ aspectRatio: `${r.source_width}/${r.source_height}` }} />
                              LQIP placeholder ({formatBytes(r.lqip.length)}) <CopyButton text={r.lqip} label="Copy data URI" />
                            </span>
                          )}
                          {r.blurhash && (
                            <span className="flex items-center gap-1">
                              BlurHash <code className="rounded bg-paper px-1">{r.blurhash}</code> <CopyButton text={r.blurhash} />
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ),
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
          <Panel title="2. Settings">
            <div className="space-y-5">
              <Field label="Widths (px)" hint="Widths larger than the original are skipped; the original width is added instead.">
                {(id) => (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {s.widths.map((w) => (
                        <span key={w} className="inline-flex items-center gap-1 rounded-md bg-paper px-2 py-1 text-xs tabular-nums ring-1 ring-line">
                          {w}
                          <button aria-label={`Remove ${w}`} className="text-ink-faint hover:text-ink" onClick={() => set('widths', s.widths.filter((x) => x !== w))} disabled={s.widths.length === 1}>
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <form
                      className="flex gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault()
                        onAddWidth()
                      }}
                    >
                      <NumberInput id={id} placeholder="Add width" min={16} max={8000} value={newWidth} onChange={setNewWidth} />
                      <Button type="submit">Add</Button>
                    </form>
                  </div>
                )}
              </Field>
              <Field label="Formats" hint="The last checked format is the fallback <img> for older browsers.">
                {() => (
                  <div className="space-y-2">
                    {FORMAT_ORDER.map((f) => (
                      <div key={f} className="flex items-center gap-3">
                        <label className="flex flex-1 items-center gap-2 text-sm">
                          <input type="checkbox" checked={s.formats.includes(f)} disabled={s.formats.length === 1 && s.formats.includes(f)} onChange={() => set('formats', toggleFormat(s.formats, f))} className="accent-[var(--color-accent)]" />
                          {formatLabel(f)}
                        </label>
                        {f !== 'png' && s.formats.includes(f) && (
                          <span className="flex items-center gap-1 text-xs text-ink-faint">
                            quality
                            <NumberInput aria-label={`${f} quality`} className="h-7 w-16 text-xs" min={1} max={100} value={s.quality[f]} onChange={(v) => set('quality', { ...s.quality, [f]: v ?? 80 })} />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Field>
              <hr className="border-line" />
              <Field label="URL prefix" hint="Where the files will live on your site.">
                {(id) => <TextInput id={id} value={s.url_prefix} onChange={(e) => set('url_prefix', e.target.value)} className="font-mono text-xs" />}
              </Field>
              <Field label="sizes attribute" hint='e.g. "100vw" for full-width, "(min-width: 1024px) 50vw, 100vw" for half-width on desktop.'>
                {(id) => <TextInput id={id} value={s.sizes} onChange={(e) => set('sizes', e.target.value)} className="font-mono text-xs" />}
              </Field>
              <Field label="Alt text">{(id) => <TextInput id={id} value={s.alt} onChange={(e) => set('alt', e.target.value)} placeholder="Describe the image" />}</Field>
              <Toggle checked={s.lazy} onChange={(v) => set('lazy', v)} label="Lazy load" hint="Turn off for above-the-fold hero images." />
              <Toggle checked={s.include_lqip} onChange={(v) => set('include_lqip', v)} label="Blurred placeholder (LQIP)" hint="Tiny inline image shown while the real one loads." />
              <Toggle checked={s.include_blurhash} onChange={(v) => set('include_blurhash', v)} label="BlurHash string" hint="For frameworks/CMSs that use BlurHash." />
            </div>
          </Panel>
          <Button variant="primary" size="lg" className="w-full" disabled={!fileSet.files.length || !!running} loading={starting || fileSet.upload.active} onClick={run} data-testid="run">
            <Play className="size-4" aria-hidden /> Generate sets
          </Button>
        </>
      }
    />
  )
}
