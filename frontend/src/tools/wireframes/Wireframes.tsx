import type Konva from 'konva'
import { Download, FileImage, FileJson, FileText, Loader2, Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { EditorShell } from '../../components/EditorShell'
import { Button, Notice } from '../../components/ui'
import { downloadFile, errorMessage } from '../../lib/api'
import { useAutosave, useDocument, useDocumentActions, type Doc } from '../../lib/documents'
import { OtherProjectNotice } from '../../components/OtherProjectNotice'
import { useAppStore } from '../../lib/store'
import { confirmDialog } from '../../lib/dialogs'
import { useHistory } from '../../lib/history'
import { toast } from '../../lib/toast'
import { getTool } from '../registry'
import { googleFontsUrl, normalizeStyleGuide, typeStyles, type StyleGuideData } from '../style-guide/model'
import { Canvas, type View } from './Canvas'
import { Inspector } from './Inspector'
import { Library } from './Library'
import {
  clampElement,
  cloneSection,
  columnsFor,
  estimateTextHeight,
  frameHeight,
  frameOffsets,
  getElement,
  getFrame,
  getSection,
  insertSection,
  moveSection,
  normalizeWireframe,
  previewOf,
  removeElement,
  removeSection,
  sectionTops,
  snap,
  typeScaleFor,
  updateElement,
  updateSection,
  wid,
  type ElType,
  type Selection,
  type WfElement,
  type WireframeData,
} from './model'
import { adaptSection, createSection } from './templates'
import { TreeContext, WireframeTree } from './WireframeTree'
import { logActivity } from '../../lib/activity'

const tool = getTool('wireframes')!

export default function Wireframes() {
  const { docId } = useParams()
  if (docId) return <WireframeLoader id={Number(docId)} />
  return <WireframeTree tool={tool} />
}

function WireframeLoader({ id }: { id: number }) {
  const doc = useDocument<WireframeData>(id)
  const projectId = useAppStore((s) => s.projectId)
  if (doc.isLoading) return <div className="grid h-64 place-items-center"><Loader2 className="size-6 animate-spin text-ink-faint" aria-label="Loading" /></div>
  if (doc.error || !doc.data) return <div className="p-10"><Notice tone="error">{(doc.error as Error)?.message ?? 'Not found'}</Notice></div>
  if (doc.data.project_id !== projectId) return <OtherProjectNotice doc={doc.data} listPath="/tools/wireframes" noun="wireframe" />
  return <WireframeEditor key={id} doc={doc.data} />
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)

function WireframeEditor({ doc }: { doc: Doc<WireframeData> }) {
  const history = useHistory<WireframeData>(normalizeWireframe(doc.data))
  const { state: data, set: setData, undo, redo } = history
  const update = useCallback((fn: (d: WireframeData) => WireframeData, key: string | null = null) => setData(fn, key), [setData])
  const latestData = useRef(data) // for the delete toast's Undo
  useEffect(() => {
    latestData.current = data
  })
  const [sel, setSel] = useState<Selection>(null)
  const [editing, setEditing] = useState<Selection>(null)
  const [view, setView] = useState<View>({ scale: 0.4, x: 60, y: 80 })
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [name, setName] = useState(doc.name)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const stageRef = useRef<Konva.Stage | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<string | null>((doc.data as { preview?: { thumbnail?: string } })?.preview?.thumbnail ?? null)
  const fitted = useRef(false)
  const { rename } = useDocumentActions('wireframe')

  // Linked style guide -> type scale + fonts
  const guideDoc = useDocument<StyleGuideData>(data.styleGuideId)
  const guide = guideDoc.data ? normalizeStyleGuide(guideDoc.data.data) : null
  const types = useMemo(() => typeScaleFor(guide ? typeStyles(guide) : null), [guide])
  const fonts = { heading: guide?.typography.headingFont || 'Inter, Segoe UI, sans-serif', body: guide?.typography.bodyFont || 'Inter, Segoe UI, sans-serif' }
  const fontsUrl = guide?.typography.loadGoogleFonts ? googleFontsUrl(guide) : null

  /** Small JPEG of the first frame for the document list (rendered when saving). */
  const makeThumb = () => {
    const stage = stageRef.current
    const f = data.frames[0]
    if (stage && f?.sections.length && stage.findOne(`#frame-content-${f.id}`)) {
      try {
        thumbRef.current = renderFrame(stage, f.id, 360 / f.width, 'image/jpeg')
      } catch {
        /* keep the previous thumbnail */
      }
    }
    return thumbRef.current
  }
  const status = useAutosave(doc.id, data, { preview: (d) => previewOf(d, makeThumb()) })

  /* ---------------------------------------------------------- view */
  const fit = useCallback(
    (w = size.w, h = size.h, frames = data.frames) => {
      const offsets = frameOffsets(frames)
      const last = frames.length - 1
      const totalW = offsets[last] + frames[last].width
      const totalH = Math.max(...frames.map(frameHeight))
      const labelPx = 36 // room for the frame names above the frames (screen px)
      const scale = Math.min(1, Math.max(0.1, Math.min((w - 80) / totalW, (h - 64 - labelPx) / totalH)))
      setView({ scale, x: (w - totalW * scale) / 2, y: 24 + labelPx })
    },
    [data.frames, size],
  )
  const zoomBy = (factor: number) =>
    setView((v) => {
      const scale = Math.min(4, Math.max(0.1, v.scale * factor))
      const cx = size.w / 2
      const cy = size.h / 2
      return { scale, x: cx - ((cx - v.x) / v.scale) * scale, y: cy - ((cy - v.y) / v.scale) * scale }
    })

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width)
      const h = Math.floor(entry.contentRect.height)
      setSize({ w, h })
      if (!fitted.current && w > 0) {
        fitted.current = true
        fit(w, h)
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [fit])

  // Read-only handle for end-to-end tests to locate canvas shapes (canvas has no DOM per element).
  useEffect(() => {
    ;(window as unknown as { __studioStage?: Konva.Stage | null }).__studioStage = stageRef.current
  })

  // Redraw once web fonts arrive (canvas text doesn't re-render by itself).
  useEffect(() => {
    document.fonts?.ready.then(() => stageRef.current?.batchDraw())
  }, [fontsUrl])

  /* ------------------------------------------------------- actions */
  const activeFrameId = sel?.frameId ?? data.frames[0].id

  function addSection(kind: string) {
    const frame = getFrame(data, activeFrameId)!
    const section = createSection(kind, frame.width, types)
    const after = sel && sel.kind !== 'frame' ? sel.sectionId : frame.sections[frame.sections.length - 1]?.id ?? null
    update((d) => insertSection(d, frame.id, section, after))
    setSel({ kind: 'section', frameId: frame.id, sectionId: section.id })
  }

  function addElement(type: ElType) {
    if (!sel || sel.kind === 'frame') return
    const f = getFrame(data, sel.frameId)!
    const s = getSection(data, sel.frameId, sel.sectionId)!
    const sizes: Record<ElType, [number, number]> = { text: [480, 32], box: [320, 200], image: [400, 280], button: [160, 48], input: [360, 48], icon: [48, 48], avatar: [64, 64], divider: [columnsFor(f.width).content, 8] }
    const [w, h] = sizes[type]
    const ts = types.body
    const el: WfElement = clampElement(
      {
        id: wid(),
        type,
        w,
        h: type === 'text' ? snap(estimateTextHeight('Text', ts.size, ts.lineHeight, w) + 4, 8) : h,
        x: snap((f.width - w) / 2, 8),
        y: snap(Math.max(16, s.height / 2 - h / 2), 8),
        ...(type === 'text' ? { text: 'Edit this text', textStyle: 'body' as const } : {}),
        ...(type === 'button' ? { text: 'Button', variant: 'primary' as const } : {}),
        ...(type === 'box' ? { text: '' } : {}),
        ...(type === 'icon' ? { text: '★' } : {}),
      },
      f.width,
      s.height,
    )
    update((d) => updateSection(d, f.id, s.id, (x) => ({ ...x, elements: [...x.elements, el] })))
    setSel({ kind: 'element', frameId: f.id, sectionId: s.id, elementId: el.id })
  }

  function deleteSelection() {
    if (sel?.kind === 'element') {
      update((d) => removeElement(d, sel.frameId, sel.sectionId, sel.elementId))
      setSel({ kind: 'section', frameId: sel.frameId, sectionId: sel.sectionId })
    } else if (sel?.kind === 'section') {
      update((d) => removeSection(d, sel.frameId, sel.sectionId))
      setSel({ kind: 'frame', frameId: sel.frameId })
    }
  }

  function duplicateSelection() {
    if (sel?.kind === 'element') {
      const e = getElement(data, sel)!
      const s = getSection(data, sel.frameId, sel.sectionId)!
      const f = getFrame(data, sel.frameId)!
      const copy = clampElement({ ...e, id: wid(), x: e.x + 16, y: e.y + 16 }, f.width, s.height)
      update((d) => updateSection(d, sel.frameId, sel.sectionId, (x) => ({ ...x, elements: [...x.elements, copy] })))
      setSel({ ...sel, elementId: copy.id })
    } else if (sel?.kind === 'section') {
      const copy = cloneSection(getSection(data, sel.frameId, sel.sectionId)!)
      update((d) => insertSection(d, sel.frameId, copy, sel.sectionId))
      setSel({ ...sel, sectionId: copy.id })
    }
  }

  function moveSel(dir: -1 | 1) {
    if (sel?.kind === 'section') update((d) => moveSection(d, sel.frameId, sel.sectionId, dir))
  }

  function addBreakpoint(width: number, label: string) {
    const src = data.frames[0]
    const frame = { id: wid('frame'), name: label, width, sections: src.sections.map((s) => adaptSection(s, src.width, width, types)) }
    const frames = [...data.frames, frame].sort((a, b) => b.width - a.width)
    update((d) => ({ ...d, frames }))
    setSel({ kind: 'frame', frameId: frame.id })
    fit(size.w, size.h, frames)
  }

  async function deleteFrame(id: string) {
    const frame = data.frames.find((f) => f.id === id)
    if (!frame || data.frames.length < 2) return
    const ok = await confirmDialog({
      title: `Delete the ${frame.name} frame?`,
      message: `Its ${frame.sections.length} section${frame.sections.length === 1 ? '' : 's'} at ${frame.width}px go too. Other breakpoints aren't affected.`,
      confirmLabel: 'Delete frame',
      danger: true,
    })
    if (!ok) return
    const next = { ...latestData.current, frames: latestData.current.frames.filter((f) => f.id !== id) }
    update(() => next)
    setSel(null)
    toast.info(`Deleted the ${frame.name} frame`, {
      action: {
        label: 'Undo',
        onClick: () => (latestData.current === next ? undo() : toast.warning("Couldn't undo from here", { description: 'The wireframe has changed since. Use Undo (Ctrl/⌘+Z) to step back.' })),
      },
    })
  }

  /* ------------------------------------------------------ keyboard */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const mod = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && k === 'y') {
        e.preventDefault()
        redo()
      } else if (mod && k === 'd') {
        e.preventDefault()
        duplicateSelection()
      } else if (mod && k === '0') {
        e.preventDefault()
        fit()
      } else if (mod && (k === '=' || k === '+')) {
        e.preventDefault()
        zoomBy(1.25)
      } else if (mod && k === '-') {
        e.preventDefault()
        zoomBy(0.8)
      } else if (k === 'delete' || k === 'backspace') {
        if (sel) {
          e.preventDefault()
          deleteSelection()
        }
      } else if (k === 'escape') {
        // step out: element -> section -> frame -> nothing
        setSel((s) => (s?.kind === 'element' ? { kind: 'section', frameId: s.frameId, sectionId: s.sectionId } : s?.kind === 'section' ? { kind: 'frame', frameId: s.frameId } : null))
      } else if (k === 'enter' && sel?.kind === 'element' && getElement(data, sel)?.type === 'text') {
        e.preventDefault()
        setEditing(sel)
      } else if (k.startsWith('arrow') && sel) {
        e.preventDefault()
        if (sel.kind === 'section' && e.altKey && (k === 'arrowup' || k === 'arrowdown')) return moveSel(k === 'arrowup' ? -1 : 1)
        if (sel.kind !== 'element') return
        const step = e.altKey ? 1 : data.grid.size
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0
        const dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0
        const f = getFrame(data, sel.frameId)!
        const s = getSection(data, sel.frameId, sel.sectionId)!
        update((d) => updateElement(d, sel.frameId, sel.sectionId, sel.elementId, (el) => clampElement({ ...el, x: el.x + dx, y: el.y + dy }, f.width, s.height)), `nudge-${sel.elementId}`)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /* -------------------------------------------------------- export */
  async function exportPng() {
    const stage = stageRef.current
    if (!stage) return
    const frames = sel ? [getFrame(data, sel.frameId)!] : data.frames
    for (const f of frames) downloadFile(dataUrlToBlob(renderFrame(stage, f.id, 2)), `${name} - ${f.name}.png`)
    logActivity(`Exported the wireframe “${name}” (PNG: ${frames.map((f) => f.name).join(', ')})`, { ref_kind: 'wireframe', ref_id: doc.id })
    setExportOpen(false)
  }
  async function exportPdf() {
    const stage = stageRef.current
    if (!stage) return
    setExportError(null)
    const form = new FormData()
    data.frames.forEach((f, i) => form.append('images', dataUrlToBlob(renderFrame(stage, f.id, 1.5)), `${i}.png`))
    form.append('name', name)
    const res = await fetch('/api/export/pdf', { method: 'POST', body: form })
    if (!res.ok) return setExportError(await errorMessage(res))
    downloadFile(await res.blob(), `${name}.pdf`)
    logActivity(`Exported the wireframe “${name}” (PDF)`, { ref_kind: 'wireframe', ref_id: doc.id })
    setExportOpen(false)
  }
  function exportJson() {
    downloadFile(new Blob([JSON.stringify({ name, ...data }, null, 2)], { type: 'application/json' }), `${name}.wireframe.json`)
    logActivity(`Exported the wireframe “${name}” (JSON)`, { ref_kind: 'wireframe', ref_id: doc.id })
    setExportOpen(false)
  }

  /* ---------------------------------------------------------- text edit */
  const editingEl = getElement(data, editing)
  const editBox = (() => {
    if (!editingEl || editing?.kind !== 'element') return null
    const fi = data.frames.findIndex((f) => f.id === editing.frameId)
    const f = data.frames[fi]
    const si = f.sections.findIndex((s) => s.id === editing.sectionId)
    const ts = types[editingEl.textStyle ?? 'body']
    return {
      left: view.x + (frameOffsets(data.frames)[fi] + editingEl.x) * view.scale,
      top: view.y + (sectionTops(f)[si] + editingEl.y) * view.scale,
      width: editingEl.w * view.scale,
      fontSize: ts.size * view.scale,
      lineHeight: ts.lineHeight,
      fontWeight: ts.weight,
      fontFamily: ts.font === 'heading' ? fonts.heading : fonts.body,
      textAlign: editingEl.align ?? 'left',
    } as const
  })()
  const commitText = (value: string) => {
    if (editing?.kind === 'element' && editingEl) {
      const ts = types[editingEl.textStyle ?? 'body']
      update((d) => updateElement(d, editing.frameId, editing.sectionId, editing.elementId, (e) => ({ ...e, text: value, h: snap(estimateTextHeight(value, ts.size, ts.lineHeight, e.w) + 4, 8) })))
    }
    setEditing(null)
  }

  const zoomPct = Math.round(view.scale * 100)
  return (
    <EditorShell
      tool={tool}
      name={name}
      onRename={(n) => {
        setName(n)
        rename.mutate({ id: doc.id, name: n })
      }}
      status={status}
      context={<TreeContext id={doc.id} />}
      actions={
        <>
          <div className="flex items-center rounded-lg ring-1 ring-line">
            <Button size="sm" variant="ghost" onClick={undo} disabled={!history.canUndo} aria-label="Undo" title="Undo (Ctrl/⌘+Z)">
              <Undo2 className="size-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={redo} disabled={!history.canRedo} aria-label="Redo" title="Redo (Ctrl/⌘+Shift+Z)">
              <Redo2 className="size-4" />
            </Button>
          </div>
          <div className="flex items-center rounded-lg ring-1 ring-line">
            <Button size="sm" variant="ghost" onClick={() => zoomBy(0.8)} aria-label="Zoom out">
              <Minus className="size-4" />
            </Button>
            <span className="w-11 text-center text-xs tabular-nums text-ink-soft" data-testid="zoom-level">
              {zoomPct}%
            </span>
            <Button size="sm" variant="ghost" onClick={() => zoomBy(1.25)} aria-label="Zoom in">
              <Plus className="size-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => fit()} aria-label="Fit to screen" title="Fit (Ctrl/⌘+0)">
              <Maximize className="size-4" />
            </Button>
          </div>
          <div className="relative">
            <Button variant="primary" size="sm" onClick={() => setExportOpen((o) => !o)} data-testid="wf-export">
              <Download className="size-3.5" aria-hidden /> Export
            </Button>
            {exportOpen && (
              <div className="absolute right-0 top-10 z-30 w-64 rounded-lg border border-line bg-white p-1 shadow-xl" onMouseLeave={() => setExportOpen(false)}>
                <ExportItem icon={<FileImage className="size-4" />} title={sel ? 'PNG of this frame' : 'PNG of every frame'} desc="2× resolution, for sharing" onClick={exportPng} />
                <ExportItem icon={<FileText className="size-4" />} title="PDF (all frames)" desc="One page per breakpoint, for approval" onClick={exportPdf} testId="export-pdf" />
                <ExportItem icon={<FileJson className="size-4" />} title="JSON" desc="Structure for developers / agents" onClick={exportJson} />
              </div>
            )}
          </div>
        </>
      }
    >
      {fontsUrl && <link rel="stylesheet" href={fontsUrl} />}
      <div className="grid h-full grid-cols-[232px_minmax(0,1fr)_288px] grid-rows-[minmax(0,1fr)]">
        <aside className="min-h-0 border-r border-line bg-paper">
          <Library types={types} onAddSection={addSection} onAddElement={addElement} canAddElement={!!sel && sel.kind !== 'frame'} />
        </aside>
        <div ref={boxRef} className="relative min-w-0 overflow-hidden bg-[#e9ecf1]" data-testid="wf-canvas">
          <Canvas data={data} sel={sel} setSel={setSel} update={update} view={view} setView={setView} types={types} fonts={fonts} stageRef={stageRef} editing={editing} setEditing={setEditing} size={size} />
          {editBox && editingEl && (
            <textarea
              autoFocus
              aria-label="Edit text"
              defaultValue={editingEl.text}
              className="absolute z-10 resize-none overflow-hidden rounded-sm bg-white/95 p-0 outline-2 outline-accent"
              style={{ ...editBox, height: Math.max(editingEl.h * view.scale, editBox.fontSize * 1.6) }}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => commitText(e.currentTarget.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Escape') setEditing(null)
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur()
              }}
            />
          )}
          {exportError && (
            <div className="absolute bottom-3 left-3 right-3">
              <Notice tone="error">{exportError}</Notice>
            </div>
          )}
          <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-ink-faint">
            {data.frames[0].sections.length === 0 ? 'Start by clicking a section on the left →' : 'Drag to pan · Ctrl/⌘ + wheel to zoom · Esc to step out'}
          </p>
        </div>
        <aside className="min-h-0 border-l border-line bg-white">
          <Inspector data={data} sel={sel} update={update} types={types} actions={{ deleteSelection, duplicateSelection, moveSection: moveSel, addBreakpoint, deleteFrame }} />
        </aside>
      </div>
    </EditorShell>
  )
}

function ExportItem({ icon, title, desc, onClick, testId }: { icon: React.ReactNode; title: string; desc: string; onClick: () => void; testId?: string }) {
  return (
    <button onClick={onClick} data-testid={testId} className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-paper">
      <span className="mt-0.5 text-ink-soft">{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[11px] text-ink-faint">{desc}</span>
      </span>
    </button>
  )
}

/** Render one frame to an image, hiding selection outlines, guides and labels. */
function renderFrame(stage: Konva.Stage, frameId: string, pixelRatio: number, mime: 'image/png' | 'image/jpeg' = 'image/png'): string {
  const hidden = stage.find('.no-export').filter((n) => n.isVisible())
  hidden.forEach((n) => n.hide())
  const node = stage.findOne(`#frame-content-${frameId}`)!
  const url = node.toDataURL({ pixelRatio: pixelRatio / stage.scaleX(), mimeType: mime, quality: 0.7 })
  hidden.forEach((n) => n.show())
  stage.batchDraw()
  return url
}

function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(',')
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/png'
  const bin = atob(body)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}
