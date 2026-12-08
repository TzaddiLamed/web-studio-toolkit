import { useEffect, useRef, useState } from 'react'
import { moveBox, type Box } from '../../lib/crop'

/**
 * Shows the image with a draggable crop box (fixed aspect ratio).
 * The box is in source pixels; we convert using the displayed scale.
 */
export function CropEditor({
  src,
  natural,
  box,
  onChange,
}: {
  src: string
  natural: { width: number; height: number }
  box: Box
  onChange: (b: Box) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const drag = useRef<{ x: number; y: number; box: Box } | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const update = () => setScale(el.clientWidth / natural.width || 1)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [natural.width])

  function onPointerDown(e: React.PointerEvent) {
    e.preventDefault()
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, box }
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    onChange(moveBox(d.box, (e.clientX - d.x) / scale, (e.clientY - d.y) / scale, natural.width, natural.height))
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const step = (e.shiftKey ? 50 : 10) / scale
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const m = moves[e.key]
    if (m) {
      e.preventDefault()
      onChange(moveBox(box, m[0], m[1], natural.width, natural.height))
    }
  }

  return (
    <div ref={wrap} className="relative w-full overflow-hidden rounded-lg bg-ink/5 select-none" style={{ aspectRatio: `${natural.width}/${natural.height}` }}>
      <img src={src} alt="Source" className="absolute inset-0 h-full w-full" draggable={false} />
      <div
        role="slider"
        aria-label="Crop area: drag or use arrow keys to move"
        aria-valuenow={Math.round(box.x)}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onKeyDown={onKeyDown}
        className="absolute cursor-move outline-2 outline-white focus-visible:outline-accent"
        style={{
          left: box.x * scale,
          top: box.y * scale,
          width: box.width * scale,
          height: box.height * scale,
          boxShadow: '0 0 0 9999px rgba(15,23,42,.55)',
        }}
      >
        {/* rule-of-thirds guides */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="border border-white/25" />
          ))}
        </div>
      </div>
    </div>
  )
}
