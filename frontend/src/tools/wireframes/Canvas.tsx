import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Circle, Group, Layer, Line, Rect, Shape, Stage, Text, Transformer } from 'react-konva'
import type { TypeStyle, TypeStyleId } from '../style-guide/model'
import {
  clampElement,
  columnsFor,
  estimateTextHeight,
  frameHeight,
  frameOffsets,
  resizedSectionHeight,
  sectionTops,
  snap,
  updateElement,
  updateSection,
  type Selection,
  type WfElement,
  type WfFrame,
  type WfSection,
  type WireframeData,
} from './model'
import { snapMove, snapSize, type GuideLine } from './snapping'

export interface View {
  scale: number
  x: number
  y: number
}

const ACCENT = '#2563eb'
const NO_EXPORT = 'no-export' // nodes hidden when exporting images

const TONES = {
  light: { bg: '#ffffff', ink: '#0f172a', soft: '#64748b', line: '#cbd5e1', fill: '#f1f5f9', btn: '#334155', btnInk: '#ffffff' },
  muted: { bg: '#f1f5f9', ink: '#0f172a', soft: '#64748b', line: '#cbd5e1', fill: '#e2e8f0', btn: '#334155', btnInk: '#ffffff' },
  dark: { bg: '#1e293b', ink: '#f8fafc', soft: '#94a3b8', line: '#475569', fill: '#334155', btn: '#f8fafc', btnInk: '#0f172a' },
}

export interface CanvasProps {
  data: WireframeData
  sel: Selection
  setSel: (s: Selection) => void
  update: (fn: (d: WireframeData) => WireframeData, coalesceKey?: string | null) => void
  view: View
  setView: (v: View | ((v: View) => View)) => void
  types: Record<TypeStyleId, TypeStyle>
  fonts: { heading: string; body: string }
  stageRef: RefObject<Konva.Stage | null>
  editing: Selection
  setEditing: (s: Selection) => void
  size: { w: number; h: number }
}

export function Canvas(p: CanvasProps) {
  const { data, sel, setSel, view, setView, stageRef, size } = p
  const trRef = useRef<Konva.Transformer>(null)
  const [guides, setGuides] = useState<GuideLine[]>([])
  const offsets = useMemo(() => frameOffsets(data.frames), [data.frames])

  // Attach the resize handles to the selected element.
  useEffect(() => {
    const tr = trRef.current
    const stage = stageRef.current
    if (!tr || !stage) return
    const node = sel?.kind === 'element' ? stage.findOne(`#${sel.elementId}`) : null
    tr.nodes(node ? [node] : [])
    tr.getLayer()?.batchDraw()
  }, [sel, data, stageRef])

  function onWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault()
    const stage = e.target.getStage()!
    if (e.evt.ctrlKey || e.evt.metaKey) {
      // zoom around the pointer
      const pointer = stage.getPointerPosition()!
      const factor = Math.exp(-e.evt.deltaY * 0.0015)
      setView((v) => {
        const scale = Math.min(4, Math.max(0.1, v.scale * factor))
        const wx = (pointer.x - v.x) / v.scale
        const wy = (pointer.y - v.y) / v.scale
        return { scale, x: pointer.x - wx * scale, y: pointer.y - wy * scale }
      })
    } else {
      setView((v) => ({ ...v, x: v.x - e.evt.deltaX, y: v.y - e.evt.deltaY }))
    }
  }

  return (
    <Stage
      ref={stageRef}
      width={size.w}
      height={size.h}
      scaleX={view.scale}
      scaleY={view.scale}
      x={view.x}
      y={view.y}
      draggable
      onWheel={onWheel}
      onDragEnd={(e) => {
        if (e.target === e.target.getStage()) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))
      }}
      onMouseDown={(e) => {
        if (e.target === e.target.getStage()) setSel(null)
      }}
      style={{ cursor: 'default' }}
    >
      <Layer>
        {data.frames.map((f, fi) => (
          <FrameNode key={f.id} frame={f} x={offsets[fi]} {...p} setGuides={setGuides} />
        ))}
        {guides.map((g, i) =>
          g.orientation === 'v' ? (
            <Line key={i} name={NO_EXPORT} points={[g.pos, g.from, g.pos, g.to]} stroke="#ec4899" strokeWidth={1 / view.scale} dash={[4 / view.scale, 3 / view.scale]} listening={false} />
          ) : (
            <Line key={i} name={NO_EXPORT} points={[g.from, g.pos, g.to, g.pos]} stroke="#ec4899" strokeWidth={1 / view.scale} dash={[4 / view.scale, 3 / view.scale]} listening={false} />
          ),
        )}
        <Transformer
          ref={trRef}
          name={NO_EXPORT}
          rotateEnabled={false}
          keepRatio={false}
          borderStroke={ACCENT}
          anchorStroke={ACCENT}
          anchorSize={8}
          enabledAnchors={getElementSel(data, sel)?.type === 'text' ? ['middle-left', 'middle-right'] : undefined}
          boundBoxFunc={(oldBox, newBox) => {
            const s = view.scale
            const snapped = snapSize(newBox.width / s, newBox.height / s, data.grid.size, data.grid.snap)
            if (snapped.w < 8 || snapped.h < 8) return oldBox
            return { ...newBox, width: snapped.w * s, height: snapped.h * s }
          }}
        />
      </Layer>
    </Stage>
  )
}

function getElementSel(d: WireframeData, sel: Selection): WfElement | null {
  if (sel?.kind !== 'element') return null
  return d.frames.find((f) => f.id === sel.frameId)?.sections.find((s) => s.id === sel.sectionId)?.elements.find((e) => e.id === sel.elementId) ?? null
}

function FrameNode(props: CanvasProps & { frame: WfFrame; x: number; setGuides: (g: GuideLine[]) => void }) {
  const { frame: f, x, sel, setSel, view, data } = props
  const tops = sectionTops(f)
  const height = frameHeight(f)
  const cols = columnsFor(f.width)
  const frameSelected = sel?.kind === 'frame' && sel.frameId === f.id
  return (
    <>
      <Text
        name={NO_EXPORT}
        x={x}
        y={-24 / Math.max(view.scale, 0.35)}
        text={`${f.name} · ${f.width}px`}
        fontSize={14 / Math.max(view.scale, 0.35)}
        fill={frameSelected ? ACCENT : '#64748b'}
        fontStyle="bold"
        onClick={() => setSel({ kind: 'frame', frameId: f.id })}
        onTap={() => setSel({ kind: 'frame', frameId: f.id })}
      />
      <Group x={x} id={`frame-content-${f.id}`}>
        <Rect width={f.width} height={height} fill="#ffffff" shadowColor="#0f172a" shadowOpacity={0.08} shadowBlur={24} shadowOffsetY={4} />
        {f.sections.map((s, i) => (
          <SectionNode key={s.id} {...props} frame={f} section={s} top={tops[i]} />
        ))}
        {f.sections.length === 0 && (
          <Text name={NO_EXPORT} width={f.width} y={height / 2 - 24} align="center" text={'Empty frame\nAdd a section from the left panel'} fontSize={20} lineHeight={1.5} fill="#94a3b8" listening={false} />
        )}
        {data.grid.showColumns && (
          <Group name={NO_EXPORT} listening={false}>
            {Array.from({ length: cols.columns }).map((_, i) => (
              <Rect key={i} x={cols.x(i)} width={cols.colW} height={height} fill="rgba(236, 72, 153, 0.06)" />
            ))}
          </Group>
        )}
        {data.grid.showGrid && view.scale >= 0.5 && (
          <Shape
            name={NO_EXPORT}
            listening={false}
            sceneFunc={(ctx, shape) => {
              const step = data.grid.size * (view.scale < 1 ? 2 : 1)
              ctx.beginPath()
              for (let gx = 0; gx <= f.width; gx += step) {
                ctx.moveTo(gx, 0)
                ctx.lineTo(gx, height)
              }
              for (let gy = 0; gy <= height; gy += step) {
                ctx.moveTo(0, gy)
                ctx.lineTo(f.width, gy)
              }
              ctx.strokeShape(shape)
            }}
            stroke="rgba(37, 99, 235, 0.08)"
            strokeWidth={1 / view.scale}
          />
        )}
        {frameSelected && <Rect name={NO_EXPORT} width={f.width} height={height} stroke={ACCENT} strokeWidth={2 / view.scale} listening={false} />}
      </Group>
    </>
  )
}

function SectionNode(props: CanvasProps & { frame: WfFrame; section: WfSection; top: number; setGuides: (g: GuideLine[]) => void }) {
  const { frame: f, section: s, top, sel, setSel, update, view, data } = props
  const tone = TONES[s.tone]
  const selected = sel?.kind === 'section' && sel.sectionId === s.id
  const childSelected = sel?.kind === 'element' && sel.sectionId === s.id
  const selectSection = () => setSel({ kind: 'section', frameId: f.id, sectionId: s.id })
  const resizeKey = useRef<string | null>(null)
  return (
    <Group y={top}>
      <Rect width={f.width} height={s.height} fill={tone.bg} onClick={selectSection} onTap={selectSection} />
      {s.elements.map((e) => (
        <ElementNode key={e.id} {...props} element={e} tone={tone} />
      ))}
      {(selected || childSelected) && (
        <>
          <Rect name={NO_EXPORT} width={f.width} height={s.height} stroke={ACCENT} strokeWidth={(selected ? 2 : 1) / view.scale} dash={selected ? undefined : [6 / view.scale, 4 / view.scale]} listening={false} />
          <Text name={NO_EXPORT} x={-8 - 200} width={200} y={4} align="right" text={s.name} fontSize={12 / Math.max(view.scale, 0.35)} fill={ACCENT} fontStyle="bold" listening={false} />
        </>
      )}
      {selected && (
        <Rect
          name={NO_EXPORT}
          x={f.width / 2 - 28 / view.scale}
          y={s.height - 4 / view.scale}
          width={56 / view.scale}
          height={8 / view.scale}
          cornerRadius={4 / view.scale}
          fill={ACCENT}
          draggable
          onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = 'ns-resize')}
          onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = 'default')}
          dragBoundFunc={function (this: Konva.Node, pos) {
            return { x: this.getAbsolutePosition().x, y: pos.y }
          }}
          onDragStart={() => {
            // One undo step per drag: every live update below shares this key.
            resizeKey.current = `section-resize:${s.id}:${Date.now()}`
          }}
          onDragMove={(e) => {
            // Resize live, so the section (and everything below it) follows the
            // cursor. The handle sticks to the section's snapped bottom edge.
            const half = 4 / view.scale
            const h = resizedSectionHeight(s, e.target.y() + half, data.grid.size)
            e.target.y(h - half)
            if (h !== s.height) update((d) => updateSection(d, f.id, s.id, (sec) => ({ ...sec, height: h })), resizeKey.current)
          }}
          onDragEnd={() => {
            resizeKey.current = null
          }}
        />
      )}
    </Group>
  )
}

type Tone = (typeof TONES)['light']

function ElementNode(props: CanvasProps & { frame: WfFrame; section: WfSection; element: WfElement; tone: Tone; setGuides: (g: GuideLine[]) => void }) {
  const { frame: f, section: s, element: e, tone, setSel, update, view, data, types, fonts, setGuides, setEditing, editing } = props
  const select = () => setSel({ kind: 'element', frameId: f.id, sectionId: s.id, elementId: e.id })
  const frameX = frameOffsets(data.frames)[data.frames.findIndex((x) => x.id === f.id)]
  const sectionTop = sectionTops(f)[f.sections.findIndex((x) => x.id === s.id)]
  const isEditing = editing?.kind === 'element' && editing.elementId === e.id

  function onDragMove(ev: Konva.KonvaEventObject<DragEvent>) {
    const node = ev.target
    const cols = columnsFor(f.width)
    const others = s.elements.filter((o) => o.id !== e.id)
    const colEdges = Array.from({ length: cols.columns }, (_, i) => [cols.x(i), cols.x(i) + cols.colW]).flat()
    const res = snapMove({ x: node.x(), y: node.y(), w: e.w, h: e.h }, others, {
      threshold: 6 / view.scale,
      grid: data.grid.size,
      snapToGrid: data.grid.snap,
      extraX: [0, f.width / 2, f.width, cols.margin, f.width - cols.margin, ...colEdges],
      extraY: [0, s.height / 2, s.height],
    })
    const c = clampElement({ ...e, x: res.x, y: res.y }, f.width, s.height)
    node.position({ x: c.x, y: c.y })
    setGuides(res.guides.map((g) => (g.orientation === 'v' ? { ...g, pos: g.pos + frameX, from: g.from + sectionTop, to: g.to + sectionTop } : { ...g, pos: g.pos + sectionTop, from: g.from + frameX, to: g.to + frameX })))
  }

  const common = {
    id: e.id,
    x: e.x,
    y: e.y,
    draggable: true,
    onMouseDown: (ev: Konva.KonvaEventObject<MouseEvent>) => {
      ev.cancelBubble = true
      select()
    },
    onTap: select,
    onDragStart: select,
    onDragMove,
    onDragEnd: (ev: Konva.KonvaEventObject<DragEvent>) => {
      ev.cancelBubble = true
      setGuides([])
      const nx = ev.target.x()
      const ny = ev.target.y()
      update((d) => updateElement(d, f.id, s.id, e.id, (el) => ({ ...el, x: Math.round(nx), y: Math.round(ny) })))
    },
    onTransformEnd: (ev: Konva.KonvaEventObject<Event>) => {
      const node = ev.target
      const w = Math.max(8, Math.round(e.w * node.scaleX()))
      let h = Math.max(8, Math.round(e.h * node.scaleY()))
      node.scaleX(1)
      node.scaleY(1)
      if (e.type === 'text' && e.textStyle) {
        const ts = types[e.textStyle]
        h = snap(estimateTextHeight(e.text ?? '', ts.size, ts.lineHeight, w) + 4, 8)
      }
      const nx = Math.round(node.x())
      const ny = Math.round(node.y())
      update((d) => updateElement(d, f.id, s.id, e.id, (el) => clampElement({ ...el, x: nx, y: ny, w, h }, f.width, s.height)))
    },
    onDblClick: () => e.type === 'text' && setEditing({ kind: 'element', frameId: f.id, sectionId: s.id, elementId: e.id }),
    onDblTap: () => e.type === 'text' && setEditing({ kind: 'element', frameId: f.id, sectionId: s.id, elementId: e.id }),
  }
  const hit = <Rect width={e.w} height={e.h} fill="transparent" />

  switch (e.type) {
    case 'text': {
      const ts = types[e.textStyle ?? 'body']
      const heading = ts.font === 'heading'
      return (
        <Group {...common}>
          {hit}
          <Text
            visible={!isEditing}
            width={e.w}
            text={e.text ?? ''}
            fontSize={ts.size}
            lineHeight={ts.lineHeight}
            fontFamily={heading ? fonts.heading : fonts.body}
            fontStyle={ts.weight >= 600 ? 'bold' : 'normal'}
            letterSpacing={ts.letterSpacing * ts.size}
            align={e.align ?? 'left'}
            fill={heading ? tone.ink : tone.soft}
          />
        </Group>
      )
    }
    case 'button': {
      const primary = e.variant !== 'secondary'
      return (
        <Group {...common}>
          <Rect width={e.w} height={e.h} cornerRadius={8} fill={primary ? tone.btn : 'transparent'} stroke={primary ? undefined : tone.ink} strokeWidth={1.5} />
          <Text width={e.w} height={e.h} text={e.text ?? 'Button'} align="center" verticalAlign="middle" fontSize={15} fontStyle="bold" fontFamily={fonts.body} fill={primary ? tone.btnInk : tone.ink} />
        </Group>
      )
    }
    case 'image':
      return (
        <Group {...common}>
          <Rect width={e.w} height={e.h} fill={tone.fill} stroke={tone.line} strokeWidth={1} />
          <Line points={[0, 0, e.w, e.h]} stroke={tone.line} strokeWidth={1} />
          <Line points={[e.w, 0, 0, e.h]} stroke={tone.line} strokeWidth={1} />
        </Group>
      )
    case 'input':
      return (
        <Group {...common}>
          <Rect width={e.w} height={e.h} cornerRadius={6} fill={s.tone === 'dark' ? tone.fill : '#ffffff'} stroke={tone.line} strokeWidth={1.5} />
          <Text x={14} y={Math.min(e.h / 2 - 8, 14)} width={e.w - 28} text={e.text || 'Text field'} fontSize={15} fontFamily={fonts.body} fill={tone.soft} />
        </Group>
      )
    case 'icon':
      return (
        <Group {...common}>
          <Rect width={e.w} height={e.h} cornerRadius={Math.min(e.w, e.h) / 4} fill={tone.fill} />
          <Text width={e.w} height={e.h} align="center" verticalAlign="middle" text={e.text ?? '●'} fontSize={Math.min(e.w, e.h) * 0.5} fill={tone.soft} />
        </Group>
      )
    case 'avatar':
      return (
        <Group {...common}>
          {hit}
          <Circle x={e.w / 2} y={e.h / 2} radius={Math.min(e.w, e.h) / 2} fill={tone.fill} stroke={tone.line} />
        </Group>
      )
    case 'divider':
      return (
        <Group {...common}>
          {hit}
          <Line points={[0, e.h / 2, e.w, e.h / 2]} stroke={tone.line} strokeWidth={1} />
        </Group>
      )
    default: // box
      return (
        <Group {...common}>
          <Rect width={e.w} height={e.h} cornerRadius={8} fill={e.text ? tone.fill : 'transparent'} stroke={tone.line} strokeWidth={1.5} />
          {e.text && <Text width={e.w} height={e.h} align="center" verticalAlign="middle" text={e.text} fontSize={13} fontStyle="bold" fill={tone.soft} />}
        </Group>
      )
  }
}
