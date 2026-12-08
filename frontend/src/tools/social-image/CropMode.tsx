import { Crosshair, ImagePlus, Maximize, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { Button, Field, Notice, NumberInput, Panel, Select, Slider } from '../../components/ui'
import { api } from '../../lib/api'
import { maxBox, willUpscale, zoomBox, zoomOf, type Box } from '../../lib/crop'
import { isImage, type PickedFile } from '../../lib/files'
import { useObjectUrl, usePendingFiles } from '../../lib/hooks'
import { CropEditor } from './CropEditor'
import { LinkCardPreview } from './LinkCardPreview'
import { SIZE_PRESETS, type ImageFormat } from './settings'

/** Mode 1: upload an image, position the crop, preview, export. */
/** `onCreate` starts the job (see SocialImage.tsx); the result shows below, like other tools. */
export function CropMode({ onCreate, creating }: { onCreate: (path: string, form: FormData) => Promise<unknown>; creating: boolean }) {
  const pending = usePendingFiles()
  const [file, setFile] = useState<File | null>(() => pending.find(isImage)?.file ?? null)
  const src = useObjectUrl(file)
  // Natural size / decode error are tagged with the src they belong to, so a
  // new image automatically starts fresh.
  const [loaded, setLoaded] = useState<{ src: string; width: number; height: number } | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [sizeId, setSizeId] = useState('og')
  const [custom, setCustom] = useState({ width: 1200, height: 630 })
  // The box is tagged with the image + ratio it was made for.
  const [boxState, setBoxState] = useState<{ key: string; box: Box } | null>(null)
  const [format, setFormat] = useState<ImageFormat>('jpeg')
  const [quality, setQuality] = useState(85)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState<'suggest' | null>(null)
  const [message, setMessage] = useState<{ tone: 'warning' | 'error'; text: string } | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const size = sizeId === 'custom' ? custom : SIZE_PRESETS.find((p) => p.id === sizeId)!
  const ratio = size.width / size.height
  const natural = loaded && loaded.src === src ? loaded : null
  const decodeError = !!src && failedSrc === src
  const boxKey = `${src}|${ratio}`
  const box = useMemo(
    () => (natural ? (boxState?.key === boxKey ? boxState.box : maxBox(natural.width, natural.height, ratio)) : null),
    [natural, boxState, boxKey, ratio],
  )
  const setBox = useCallback((b: Box) => setBoxState({ key: boxKey, box: b }), [boxKey])

  // Live preview of the crop (drawn in the browser, no server round-trip).
  useEffect(() => {
    if (!box || !imgRef.current) return
    const raf = requestAnimationFrame(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 600
      canvas.height = Math.round(600 / ratio)
      canvas.getContext('2d')?.drawImage(imgRef.current!, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height)
      setPreview(canvas.toDataURL('image/jpeg', 0.85))
    })
    return () => cancelAnimationFrame(raf)
  }, [box, ratio])

  const zoom = useMemo(() => (box && natural ? zoomOf(box, natural.width, natural.height, ratio) : 1), [box, natural, ratio])
  const upscale = box ? willUpscale(box, size.width, size.height) : false

  async function smartCrop() {
    if (!file) return
    setBusy('suggest')
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('width', String(size.width))
      form.append('height', String(size.height))
      const res = await api<{ box: Box }>('/api/tools/social-image/suggest-crop', { method: 'POST', body: form })
      setBox(res.box)
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message })
    } finally {
      setBusy(null)
    }
  }

  async function createImage() {
    if (!file || !box) return
    setMessage(null)
    const form = new FormData()
    form.append('file', file)
    form.append('settings', JSON.stringify({ width: size.width, height: size.height, box, format, quality }))
    try {
      await onCreate('/api/tools/social-image/crop-job', form)
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message })
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Panel title="1. Choose an image" actions={file && <Button size="sm" variant="ghost" onClick={() => setFile(null)}>Change image</Button>}>
          {src && (
            // Hidden loader: tells us the natural size and feeds the preview canvas.
            <img
              ref={imgRef}
              src={src}
              alt=""
              hidden
              onLoad={(e) => setLoaded({ src, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
              onError={() => setFailedSrc(src)}
            />
          )}
          {!file ? (
            <DropZone multiple={false} onFiles={(f: PickedFile[]) => f[0] && setFile(f[0].file)} testId="social-drop" />
          ) : decodeError ? (
            <Notice tone="warning">Your browser can't display this file type (e.g. HEIC/TIFF). Convert it to JPG first with the Batch Optimizer, then come back.</Notice>
          ) : natural && box && src ? (
            <div className="space-y-3">
              <CropEditor src={src} natural={natural} box={box} onChange={setBox} />
              <p className="text-xs text-ink-faint">
                Drag the box to reposition (or use the arrow keys). Source: {natural.width}×{natural.height}px · crop: {Math.round(box.width)}×{Math.round(box.height)}px
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-faint">Loading…</p>
          )}
        </Panel>
        {file && box && (
          <Panel title="2. Preview">
            <LinkCardPreview image={preview} ratio={ratio} />
          </Panel>
        )}
      </div>
      <aside className="space-y-5 lg:sticky lg:top-5">
        <Panel title="Size & crop">
          <div className="space-y-4">
            <Field label="Output size" hint="Open Graph works for Facebook, LinkedIn, Slack, iMessage, Discord…">
              {(id) => <Select id={id} value={sizeId} onChange={setSizeId} options={[...SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom…' }]} />}
            </Field>
            {sizeId === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Width">{(id) => <NumberInput id={id} min={100} max={4000} value={custom.width} onChange={(v) => setCustom((c) => ({ ...c, width: v ?? 1200 }))} />}</Field>
                <Field label="Height">{(id) => <NumberInput id={id} min={100} max={4000} value={custom.height} onChange={(v) => setCustom((c) => ({ ...c, height: v ?? 630 }))} />}</Field>
              </div>
            )}
            <Field label="Zoom">
              {(id) => (
                <Slider id={id} min={1} max={4} step={0.05} value={Math.round(zoom * 100) / 100} disabled={!box} format={(v) => `${v.toFixed(1)}×`} onChange={(z) => natural && box && setBox(zoomBox(box, z, natural.width, natural.height, ratio))} />
              )}
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Button size="sm" disabled={!file || !natural} loading={busy === 'suggest'} onClick={smartCrop} title="Find the most detailed area">
                <Sparkles className="size-3.5" aria-hidden /> Smart
              </Button>
              <Button size="sm" disabled={!natural || !box} onClick={() => natural && box && setBox(zoomBox({ ...maxBox(natural.width, natural.height, ratio) }, zoom, natural.width, natural.height, ratio))} title="Center the crop">
                <Crosshair className="size-3.5" aria-hidden /> Center
              </Button>
              <Button size="sm" disabled={!natural} onClick={() => natural && setBox(maxBox(natural.width, natural.height, ratio))} title="Largest possible crop">
                <Maximize className="size-3.5" aria-hidden /> Max
              </Button>
            </div>
            {upscale && <Notice tone="warning">The crop is smaller than {size.width}×{size.height}, so it will be enlarged and may look soft. Zoom out or use a bigger image.</Notice>}
          </div>
        </Panel>
        <Panel title="Export">
          <div className="space-y-4">
            <Field label="Format">
              {(id) => (
                <Select
                  id={id}
                  value={format}
                  onChange={setFormat}
                  options={[
                    { value: 'jpeg', label: 'JPG (recommended for photos)' },
                    { value: 'png', label: 'PNG (graphics, text)' },
                    { value: 'webp', label: 'WebP' },
                  ]}
                />
              )}
            </Field>
            {format !== 'png' && <Field label="Quality">{(id) => <Slider id={id} min={40} max={100} value={quality} onChange={setQuality} />}</Field>}
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <Button variant="primary" size="lg" className="w-full" disabled={!file || !box} loading={creating} onClick={createImage} data-testid="export-crop">
              <ImagePlus className="size-4" aria-hidden /> Create {size.width}×{size.height} image
            </Button>
          </div>
        </Panel>
      </aside>
    </div>
  )
}
