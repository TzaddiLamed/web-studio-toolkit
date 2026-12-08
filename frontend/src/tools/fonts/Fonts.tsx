import { Download, Play } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { CodeBlock } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { JobProgress } from '../../components/JobResults'
import { OutputFiles } from '../../components/OutputFiles'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Badge, Button, Field, Notice, Panel, ProgressBar, Select, TextInput, Toggle } from '../../components/ui'
import { downloadFile, jobFileUrl } from '../../lib/api'
import { ACCEPT, isFontFile } from '../../lib/files'
import { formatBytes, savedPercent } from '../../lib/format'
import { useFileSet, useToolJob } from '../../lib/hooks'
import type { JobResultBase } from '../../lib/types'
import { getTool } from '../registry'

const tool = getTool('fonts')!

/** Mirrors backend/app/tools/fonts/schemas.py */
interface FontSettings {
  formats: ('woff2' | 'woff' | 'ttf')[]
  subset: 'none' | 'latin' | 'latin-ext' | 'custom'
  custom_text: string
  custom_unicodes: string
  keep_features: boolean
  font_display: 'swap' | 'block' | 'fallback' | 'optional' | 'auto'
  url_prefix: string
  family_override: string
}

const DEFAULTS: FontSettings = {
  formats: ['woff2'],
  subset: 'latin',
  custom_text: '',
  custom_unicodes: '',
  keep_features: true,
  font_display: 'swap',
  url_prefix: '/fonts/',
  family_override: '',
}

const SUBSETS: { value: FontSettings['subset']; label: string; help: string }[] = [
  { value: 'latin', label: 'Latin (English & Western Europe)', help: 'Keeps A–Z, accents like é ü ñ, punctuation, € ™. Usually 50–80% smaller.' },
  { value: 'latin-ext', label: 'Latin Extended (+ Central/Eastern Europe, Vietnamese)', help: 'Adds characters like ą ł ő ș đ. Use for Polish, Czech, Turkish, Vietnamese…' },
  { value: 'none', label: 'Keep every character', help: 'No subsetting: just converts the format.' },
  { value: 'custom', label: 'Custom characters', help: 'Only the characters you type, e.g. for a display font used in one heading.' },
]

interface FontResult extends JobResultBase {
  family: string
  subfamily: string
  weight: string
  style: string
  variable: boolean
  glyphs_before: number
  glyphs_after: number
  outputs: { path: string; format: string; bytes: number }[]
}

export default function Fonts() {
  const [s, setS] = useState<FontSettings>(DEFAULTS)
  const [sample, setSample] = useState('The quick brown fox jumps over the lazy dog')
  const fileSet = useFileSet(isFontFile)
  const { job, run, error, starting, running } = useToolJob<FontResult>(tool.id, fileSet)
  const set = <K extends keyof FontSettings>(k: K, v: FontSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: FontSettings) => setS({ ...DEFAULTS, ...p }), [])
  const subsetInfo = SUBSETS.find((x) => x.value === s.subset)!
  const customMissing = s.subset === 'custom' && !s.custom_text.trim() && !s.custom_unicodes.trim()
  const data = job.data

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Add font files">
            <div className="space-y-4">
              <DropZone onFiles={fileSet.add} accept={ACCEPT.fonts} testId="font-drop" title="Drop font files (TTF, OTF, WOFF, WOFF2)" hint="Add every weight/style of a family at once to get one combined CSS file." />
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
              <div className="space-y-5">
                <JobProgress job={data} />
                {data.status === 'done' && (
                  <>
                    <Field label="Preview text">{(id) => <TextInput id={id} value={sample} onChange={(e) => setSample(e.target.value)} />}</Field>
                    {data.results.map((r) =>
                      r.status === 'error' ? (
                        <Notice key={r.index} tone="error">
                          <strong>{r.input_path}:</strong> {r.error}
                        </Notice>
                      ) : (
                        <FontCard key={r.index} jobId={data.id} r={r} sample={sample} />
                      ),
                    )}
                    {typeof data.extra.css === 'string' && <CodeBlock code={data.extra.css} title="fonts.css (@font-face)" />}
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
          <Panel title="2. Settings">
            <div className="space-y-4">
              <Field label="Formats" hint="WOFF2 works in every modern browser. Add WOFF only for very old browsers.">
                {() => (
                  <div className="space-y-1.5">
                    {(['woff2', 'woff', 'ttf'] as const).map((f) => (
                      <label key={f} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="accent-[var(--color-accent)]"
                          checked={s.formats.includes(f)}
                          disabled={s.formats.length === 1 && s.formats.includes(f)}
                          onChange={() => set('formats', s.formats.includes(f) ? s.formats.filter((x) => x !== f) : [...s.formats, f])}
                        />
                        {f.toUpperCase()}
                        {f === 'woff2' && <span className="text-xs text-ink-faint">(recommended)</span>}
                      </label>
                    ))}
                  </div>
                )}
              </Field>
              <Field label="Characters to keep" hint={subsetInfo.help}>
                {(id) => <Select id={id} value={s.subset} onChange={(v) => set('subset', v)} options={SUBSETS.map(({ value, label }) => ({ value, label }))} />}
              </Field>
              {s.subset === 'custom' && (
                <Field label="Characters" hint="Type or paste every character you need (duplicates don't matter).">
                  {(id) => (
                    <textarea
                      id={id}
                      rows={3}
                      value={s.custom_text}
                      onChange={(e) => set('custom_text', e.target.value)}
                      placeholder="e.g. SALE 0123456789%"
                      className="w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                    />
                  )}
                </Field>
              )}
              {s.subset !== 'none' && (
                <Field label="Extra unicode ranges (optional)" hint="Advanced, e.g. U+2190-21FF for arrows.">
                  {(id) => <TextInput id={id} value={s.custom_unicodes} onChange={(e) => set('custom_unicodes', e.target.value)} className="font-mono text-xs" placeholder="U+2190-21FF" />}
                </Field>
              )}
              <Toggle checked={s.keep_features} onChange={(v) => set('keep_features', v)} label="Keep kerning & ligatures" hint="Turn off only if you need the absolute smallest file." />
              <hr className="border-line" />
              <Field label="font-display" hint="swap = show fallback text immediately, then swap in the font (recommended).">
                {(id) => (
                  <Select
                    id={id}
                    value={s.font_display}
                    onChange={(v) => set('font_display', v)}
                    options={[
                      { value: 'swap', label: 'swap (recommended)' },
                      { value: 'optional', label: 'optional (no layout shift)' },
                      { value: 'fallback', label: 'fallback' },
                      { value: 'block', label: 'block' },
                      { value: 'auto', label: 'auto' },
                    ]}
                  />
                )}
              </Field>
              <Field label="URL prefix" hint="Where the font files will live on your site.">
                {(id) => <TextInput id={id} value={s.url_prefix} onChange={(e) => set('url_prefix', e.target.value)} className="font-mono text-xs" />}
              </Field>
              <Field label="Family name in CSS (optional)" hint="Leave empty to use the font's own name.">
                {(id) => <TextInput id={id} value={s.family_override} maxLength={100} onChange={(e) => set('family_override', e.target.value)} />}
              </Field>
            </div>
          </Panel>
          {customMissing && fileSet.files.length > 0 && <Notice tone="warning">Type the characters to keep, or pick another option.</Notice>}
          <Button variant="primary" size="lg" className="w-full" disabled={!fileSet.files.length || running || customMissing} loading={starting || fileSet.upload.active} onClick={() => run(s)} data-testid="run">
            <Play className="size-4" aria-hidden /> Convert {fileSet.files.length || ''} font{fileSet.files.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    />
  )
}

/** One converted font with a live preview (loaded with the FontFace API). */
function FontCard({ jobId, r, sample }: { jobId: string; r: FontResult; sample: string }) {
  const previewFile = r.outputs.find((o) => o.format === 'woff2') ?? r.outputs[0]
  const familyId = `studio-preview-${jobId}-${r.index}`
  useEffect(() => {
    if (!previewFile) return
    const face = new FontFace(familyId, `url(${jobFileUrl(jobId, previewFile.path)})`)
    face.load().then((f) => document.fonts.add(f)).catch(() => undefined)
    return () => {
      document.fonts.delete(face)
    }
  }, [familyId, jobId, previewFile])
  const smallest = Math.min(...r.outputs.map((o) => o.bytes))
  const saved = savedPercent(r.input_bytes ?? 0, smallest)

  return (
    <div className="space-y-3 rounded-lg border border-line p-4" data-testid="font-result">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{r.family}</h3>
        <Badge>{r.subfamily}</Badge>
        <Badge>weight {r.weight}</Badge>
        {r.style === 'italic' && <Badge>italic</Badge>}
        {r.variable && <Badge className="bg-violet-50 text-violet-800">variable</Badge>}
        <span className="ml-auto text-xs text-ink-faint">
          {formatBytes(r.input_bytes)} → <strong className="text-ink">{formatBytes(smallest)}</strong> <span className="text-emerald-600">(−{saved}%)</span> · {r.glyphs_after}/{r.glyphs_before} glyphs
        </span>
      </div>
      <p className="break-words text-3xl leading-snug" style={{ fontFamily: `"${familyId}", serif`, fontStyle: r.style }}>
        {sample}
      </p>
      <OutputFiles jobId={jobId} outputs={r.outputs} />
    </div>
  )
}
