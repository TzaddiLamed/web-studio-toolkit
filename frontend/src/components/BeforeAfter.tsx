import { useState } from 'react'

/** Drag the handle to compare two images (left = before, right = after). */
export function BeforeAfter({ before, after, beforeLabel = 'Before', afterLabel = 'After' }: { before: string; after: string; beforeLabel?: string; afterLabel?: string }) {
  const [pos, setPos] = useState(50)
  return (
    <div className="space-y-2">
      <div className="checkerboard relative overflow-hidden rounded-lg ring-1 ring-line select-none">
        <img src={after} alt={afterLabel} className="block max-h-[60vh] w-full object-contain" draggable={false} />
        <img
          src={before}
          alt={beforeLabel}
          className="absolute inset-0 block h-full w-full object-contain"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.2)]" style={{ left: `${pos}%` }} />
        <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">{beforeLabel}</span>
        <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">{afterLabel}</span>
      </div>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" aria-label="Compare position" />
    </div>
  )
}
