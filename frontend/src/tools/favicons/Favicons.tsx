import { Download, Play, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { CodeBlock } from '../../components/CodeBlock'
import { DropZone } from '../../components/DropZone'
import { JobProgress } from '../../components/JobResults'
import { OutputFiles } from '../../components/OutputFiles'
import { PresetBar } from '../../components/PresetBar'
import { ToolPage } from '../../components/ToolPage'
import { Button, ColorInput, Field, Notice, Panel, ProgressBar, Slider, TextInput } from '../../components/ui'
import { downloadFile, jobFileUrl } from '../../lib/api'
import { ACCEPT, isImageOrSvg } from '../../lib/files'
import { useFileSet, useObjectUrl, useToolJob } from '../../lib/hooks'
import type { JobResultBase } from '../../lib/types'
import { getTool } from '../registry'

const tool = getTool('favicons')!

/** Mirrors backend/app/tools/favicons/schemas.py */
interface FaviconSettings {
  padding: number
  background: string
  apple_background: string
  maskable_background: string
  app_name: string
  short_name: string
  theme_color: string
  background_color: string
  path_prefix: string
}

const DEFAULTS: FaviconSettings = {
  padding: 0,
  background: 'transparent',
  apple_background: '#ffffff',
  maskable_background: '#ffffff',
  app_name: 'My Website',
  short_name: 'Website',
  theme_color: '#ffffff',
  background_color: '#ffffff',
  path_prefix: '/',
}

interface FaviconResult extends JobResultBase {
  outputs: { path: string; bytes: number }[]
}

export default function Favicons() {
  const [s, setS] = useState<FaviconSettings>(DEFAULTS)
  const fileSet = useFileSet(isImageOrSvg)
  const { job, run, error, starting, running } = useToolJob<FaviconResult>(tool.id, fileSet)
  const set = <K extends keyof FaviconSettings>(k: K, v: FaviconSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const onLoadPreset = useCallback((p: FaviconSettings) => setS({ ...DEFAULTS, ...p }), [])
  const source = fileSet.files[0] ?? null
  const sourceUrl = useObjectUrl(source?.file)
  const data = job.data
  const result = data?.status === 'done' ? data.results[0] : undefined
  const url = (name: string) => (data ? jobFileUrl(data.id, name) : '')

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title="1. Your logo or icon">
            {source ? (
              <div className="flex items-center gap-4">
                <div className="checkerboard grid size-20 place-items-center rounded-lg ring-1 ring-line">
                  {sourceUrl && <img src={sourceUrl} alt="Source" className="max-h-16 max-w-16 object-contain" />}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium">{source.path}</p>
                  <p className="text-xs text-ink-faint">SVG or a square PNG of 512px or more gives the sharpest icons.</p>
                </div>
                <Button size="sm" variant="ghost" onClick={fileSet.clear} aria-label="Remove file">
                  <X className="size-4" />
                </Button>
              </div>
            ) : (
              <DropZone multiple={false} onFiles={(f) => fileSet.add(f.slice(0, 1), true)} accept={ACCEPT.logos} testId="favicon-drop" title="Drop your logo mark (SVG or PNG)" hint="Tip: use the icon/symbol part of the logo, not the full wordmark; it has to read at 16px." />
            )}
          </Panel>
          {fileSet.upload.active && <ProgressBar value={fileSet.upload.done} max={fileSet.upload.total} label="Uploading" />}
          {error && <Notice tone="error">{error}</Notice>}
          {data && (
            <Panel
              title="Your icons"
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
                {data.results[0]?.status === 'error' && <Notice tone="error">{data.results[0].error}</Notice>}
                {result && result.status === 'ok' && (
                  <>
                    {result.warnings?.map((w) => (
                      <Notice key={w} tone="warning">
                        {w}
                      </Notice>
                    ))}
                    {/* In-context previews */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-ink-soft">Browser tab</p>
                        <div className="rounded-lg bg-[#dee1e6] p-2 pb-0">
                          <div className="flex w-56 items-center gap-2 rounded-t-lg bg-white px-3 py-2" data-testid="tab-preview">
                            <img src={url('android-chrome-192x192.png')} alt="Favicon" className="size-4" />
                            <span className="truncate text-xs">{s.app_name}</span>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-ink-soft">Phone home screen</p>
                        <div className="flex gap-5 rounded-lg bg-gradient-to-br from-indigo-500 to-fuchsia-500 p-4">
                          <div className="text-center">
                            <img src={url('apple-touch-icon.png')} alt="Apple touch icon" className="size-14 rounded-[14px] shadow" />
                            <p className="mt-1 w-14 truncate text-[10px] text-white">{s.short_name}</p>
                          </div>
                          <div className="text-center">
                            <img src={url('maskable-icon-512x512.png')} alt="Maskable icon" className="size-14 rounded-full shadow" />
                            <p className="mt-1 w-14 truncate text-[10px] text-white">Android</p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-4 rounded-lg bg-paper p-4 ring-1 ring-line">
                      {[
                        ['android-chrome-512x512.png', 96, '512'],
                        ['android-chrome-192x192.png', 64, '192'],
                        ['apple-touch-icon.png', 56, '180 (Apple)'],
                        ['android-chrome-192x192.png', 32, '32'],
                        ['android-chrome-192x192.png', 16, '16'],
                      ].map(([file, size, label]) => (
                        <figure key={`${file}${size}`} className="text-center">
                          <img src={url(file as string)} alt={`${label}px icon`} style={{ width: size as number, height: size as number }} className="checkerboard mx-auto" />
                          <figcaption className="mt-1 text-[10px] text-ink-faint">{label}</figcaption>
                        </figure>
                      ))}
                    </div>
                    <CodeBlock code={String(data.extra.head ?? '')} title="Paste into <head>" />
                    <CodeBlock code={String(data.extra.manifest ?? '')} title="site.webmanifest (included in the ZIP)" />
                    <OutputFiles jobId={data.id} outputs={result.outputs} />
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
          <Panel title="2. Icon style">
            <div className="space-y-4">
              <Field label="Padding" hint="Space around the logo inside the icon.">
                {(id) => <Slider id={id} min={0} max={0.3} step={0.01} value={s.padding} onChange={(v) => set('padding', v)} format={(v) => `${Math.round(v * 100)}%`} />}
              </Field>
              <Field label="Background (favicon & Android)">{(id) => <ColorInput id={id} value={s.background} onChange={(v) => set('background', v)} allowTransparent />}</Field>
              <Field label="Apple icon background" hint="iPhones can't show transparency; this color fills it.">
                {(id) => <ColorInput id={id} value={s.apple_background} onChange={(v) => set('apple_background', v)} />}
              </Field>
              <Field label="Android 'maskable' background" hint="Android may crop this icon into a circle; the logo is kept safely inside.">
                {(id) => <ColorInput id={id} value={s.maskable_background} onChange={(v) => set('maskable_background', v)} />}
              </Field>
            </div>
          </Panel>
          <Panel title="3. Site details">
            <div className="space-y-4">
              <Field label="Site name">{(id) => <TextInput id={id} value={s.app_name} maxLength={100} onChange={(e) => set('app_name', e.target.value)} />}</Field>
              <Field label="Short name" hint="Shown under the home-screen icon (keep it under ~12 characters).">
                {(id) => <TextInput id={id} value={s.short_name} maxLength={30} onChange={(e) => set('short_name', e.target.value)} />}
              </Field>
              <Field label="Theme color" hint="Tints the browser UI on mobile.">{(id) => <ColorInput id={id} value={s.theme_color} onChange={(v) => set('theme_color', v)} />}</Field>
              <Field label="Splash background">{(id) => <ColorInput id={id} value={s.background_color} onChange={(v) => set('background_color', v)} />}</Field>
              <Field label="Path on your site" hint='Usually "/" (the site root).'>
                {(id) => <TextInput id={id} value={s.path_prefix} onChange={(e) => set('path_prefix', e.target.value)} className="font-mono text-xs" />}
              </Field>
            </div>
          </Panel>
          <Button variant="primary" size="lg" className="w-full" disabled={!source || running} loading={starting || fileSet.upload.active} onClick={() => run(s)} data-testid="run">
            <Play className="size-4" aria-hidden /> Generate icons
          </Button>
        </>
      }
    />
  )
}
