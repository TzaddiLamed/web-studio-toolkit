import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Download, Play, RotateCcw } from 'lucide-react'
import { useCallback, useState } from 'react'
import { CodeBlock } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { JobProgress } from '../../components/JobResults'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, ColorInput, Field, Notice, Panel, ProgressBar, Segmented, Slider, TextInput, Toggle } from '../../components/ui'
import { api, downloadFile, jobFileUrl } from '../../lib/api'
import { ACCEPT, isSvgFile } from '../../lib/files'
import { formatBytes, savedPercent } from '../../lib/format'
import { fileKey, useFileSet, useToolJob } from '../../lib/hooks'
import type { JobResultBase } from '../../lib/types'
import { getTool } from '../registry'
import { changedColors, DEFAULTS, mergeColors, toggleOutput, type SvgOutput, type SvgToolSettings } from './settings'

const tool = getTool('svg-tools')!

interface SvgResult extends JobResultBase {
  svg_bytes: number
  colors_before: string[]
  colors_after: string[]
  component_name: string | null
  outputs: { path: string; bytes: number; code: string | null }[]
}

export default function SvgTools() {
  const [s, setS] = useState<SvgToolSettings>(DEFAULTS)
  const fileSet = useFileSet(isSvgFile)
  const { job, run, error, starting, running } = useToolJob<SvgResult>(tool.id, fileSet)
  const set = <K extends keyof SvgToolSettings>(k: K, v: SvgToolSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: SvgToolSettings) => setS({ ...DEFAULTS, ...p }), [])

  // Detect the colors used in the added files (for the recolor table).
  const analysis = useQuery({
    queryKey: ['svg-analyze', ...fileSet.files.map((f) => fileKey(f.file))],
    enabled: fileSet.files.length > 0,
    queryFn: async () => {
      const lists = await Promise.all(
        fileSet.files.slice(0, 50).map(async (f) => {
          const form = new FormData()
          form.append('file', f.file, f.file.name)
          try {
            return (await api<{ colors: string[] }>('/api/tools/svg-tools/analyze', { method: 'POST', body: form })).colors
          } catch {
            return []
          }
        }),
      )
      return mergeColors(lists)
    },
  })
  const colors = analysis.data ?? []
  const data = job.data

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add SVGs">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} accept={ACCEPT.svg} testId="svg-drop" title="Drop SVG files or a folder of icons" />
              <FileList files={fileSet.files} onRemove={fileSet.remove} onClear={fileSet.clear} rejected={fileSet.rejected} />
            </div>
          </Panel>
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {error && <Notice tone="error">{error}</Notice>}
          {data && (
            <Panel
              title="Results"
              actions={
                data.download_url && (
                  <Button variant="primary" size="sm" onClick={() => downloadFile(data.download_url!)} data-testid="download-zip">
                    <Download className="size-3.5" aria-hidden /> Download all (ZIP)
                  </Button>
                )
              }
            >
              <div className="space-y-6">
                <JobProgress job={data} />
                {data.results.map((r) => (r.status === 'error' ? <Notice key={r.index} tone="error"><strong>{r.input_path}:</strong> {r.error}</Notice> : <SvgResultCard key={r.index} jobId={data.id} r={r} />))}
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
          <Panel title="2. Clean up">
            <div className="space-y-4">
              <Toggle checked={s.optimize} onChange={(v) => set('optimize', v)} label="Optimize" hint="Removes editor junk (Illustrator/Inkscape/Figma data), comments and metadata; shortens numbers." />
              {s.optimize && (
                <Field label="Coordinate precision" hint="Lower = smaller file. 3 is safe for icons and logos; raise it if shapes look off.">
                  {(id) => <Slider id={id} min={1} max={8} value={s.precision} onChange={(v) => set('precision', v)} />}
                </Field>
              )}
              <Toggle checked={s.remove_dimensions} onChange={(v) => set('remove_dimensions', v)} label="Remove width & height" hint="Lets CSS control the size (keeps the viewBox so proportions stay right)." />
            </div>
          </Panel>
          <Panel title="3. Colors">
            <div className="space-y-4">
              <Toggle checked={s.current_color} onChange={(v) => set('current_color', v)} label="Use currentColor" hint="Every color follows the surrounding text color. Best for icon sets." />
              {!s.current_color &&
                (fileSet.files.length === 0 ? (
                  <p className="text-xs text-ink-faint">Add files to see their colors.</p>
                ) : colors.length === 0 ? (
                  <p className="text-xs text-ink-faint">{analysis.isFetching ? 'Reading colors…' : 'No colors found.'}</p>
                ) : (
                  <div className="space-y-2" data-testid="color-map">
                    <p className="text-xs text-ink-faint">Change any color to replace it in every file.</p>
                    {colors.slice(0, 24).map((c) => (
                      <div key={c} className="flex items-center gap-2">
                        <span className="size-7 shrink-0 rounded ring-1 ring-line" style={{ background: c }} title={c} />
                        <ArrowRight className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <ColorInput value={s.color_map[c] ?? c} onChange={(v) => set('color_map', { ...s.color_map, [c]: v })} />
                        </div>
                      </div>
                    ))}
                    {Object.keys(changedColors(s.color_map)).length > 0 && (
                      <Button size="sm" variant="ghost" onClick={() => set('color_map', {})}>
                        <RotateCcw className="size-3.5" aria-hidden /> Reset colors
                      </Button>
                    )}
                  </div>
                ))}
            </div>
          </Panel>
          <Panel title="4. Output">
            <div className="space-y-4">
              <Field label="Create">
                {() => (
                  <div className="space-y-1.5">
                    {(
                      [
                        ['svg', 'SVG file'],
                        ['tsx', 'React component (TypeScript .tsx)'],
                        ['jsx', 'React component (JavaScript .jsx)'],
                      ] as [SvgOutput, string][]
                    ).map(([o, label]) => (
                      <label key={o} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="accent-[var(--color-accent)]" checked={s.outputs.includes(o)} onChange={() => set('outputs', toggleOutput(s.outputs, o))} />
                        {label}
                      </label>
                    ))}
                  </div>
                )}
              </Field>
              {(s.outputs.includes('tsx') || s.outputs.includes('jsx')) && (
                <Field label="Component name suffix" hint='e.g. "Icon": arrow-left.svg becomes ArrowLeftIcon.'>
                  {(id) => <TextInput id={id} value={s.component_suffix} maxLength={40} onChange={(e) => set('component_suffix', e.target.value)} />}
                </Field>
              )}
            </div>
          </Panel>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!fileSet.files.length || running}
            loading={starting || fileSet.upload.active}
            onClick={() => run({ ...s, color_map: s.current_color ? {} : changedColors(s.color_map) })}
            data-testid="run"
          >
            <Play className="size-4" aria-hidden /> Process {fileSet.files.length || ''} SVG{fileSet.files.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    />
  )
}

function SvgResultCard({ jobId, r }: { jobId: string; r: SvgResult }) {
  const [shown, setShown] = useState(r.outputs[0]?.path ?? '')
  const current = r.outputs.find((o) => o.path === shown) ?? r.outputs[0]
  const svgOut = r.outputs.find((o) => o.path.endsWith('.svg'))
  const saved = savedPercent(r.input_bytes ?? 0, r.svg_bytes)
  return (
    <div className="space-y-3" data-testid="svg-result">
      <div className="flex flex-wrap items-center gap-3">
        {svgOut && <img src={jobFileUrl(jobId, svgOut.path)} alt="" className="checkerboard size-12 rounded object-contain p-1 ring-1 ring-line" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{r.input_path}</p>
          <p className="text-xs text-ink-faint">
            {formatBytes(r.input_bytes)} → <strong className="text-ink">{formatBytes(r.svg_bytes)}</strong> <span className={saved >= 0 ? 'text-emerald-600' : 'text-amber-600'}>({saved >= 0 ? `−${saved}` : `+${-saved}`}%)</span>
          </p>
        </div>
        <div className="flex items-center gap-1" title="Colors before → after">
          {r.colors_before.slice(0, 6).map((c) => <span key={`b${c}`} className="size-3.5 rounded-sm ring-1 ring-line" style={{ background: c }} />)}
          <ArrowRight className="mx-1 size-3 text-ink-faint" aria-hidden />
          {r.colors_after.length ? r.colors_after.slice(0, 6).map((c) => <span key={`a${c}`} className="size-3.5 rounded-sm ring-1 ring-line" style={{ background: c }} />) : <span className="text-[10px] text-ink-faint">currentColor</span>}
        </div>
      </div>
      {r.outputs.length > 1 && <Segmented value={shown} onChange={setShown} options={r.outputs.map((o) => ({ value: o.path, label: o.path.split('/').pop()! }))} />}
      {current && (
        <div className="space-y-2">
          {current.code !== null && <CodeBlock code={current.code} title={current.path.split('/').pop()} />}
          <Button size="sm" onClick={() => downloadFile(jobFileUrl(jobId, current.path, true))}>
            <Download className="size-3.5" aria-hidden /> Download {current.path.split('/').pop()}
          </Button>
        </div>
      )}
    </div>
  )
}
