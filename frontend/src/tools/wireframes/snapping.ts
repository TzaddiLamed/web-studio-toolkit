/**
 * Smart guides + grid snapping for dragging elements (pure math).
 *
 * While dragging, the moving box's left/center/right (and top/middle/bottom)
 * edges are compared with those of nearby targets (other elements, the
 * section edges and center, grid columns). The closest match within the
 * threshold wins and a guide line is shown. Otherwise, snap to the grid.
 */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface GuideLine {
  orientation: 'v' | 'h'
  pos: number // x for vertical lines, y for horizontal
  from: number
  to: number
}

export interface SnapResult {
  x: number
  y: number
  guides: GuideLine[]
}

const xs = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w]
const ys = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h]

export function snapMove(
  moving: Rect,
  targets: Rect[],
  opts: { threshold: number; grid: number; snapToGrid: boolean; extraX?: number[]; extraY?: number[] },
): SnapResult {
  const { threshold, grid, snapToGrid, extraX = [], extraY = [] } = opts

  const best = (mine: number[], theirs: number[]) => {
    let pick: { delta: number; at: number } | null = null
    for (const t of theirs)
      for (const m of mine) {
        const delta = t - m
        if (Math.abs(delta) <= threshold && (!pick || Math.abs(delta) < Math.abs(pick.delta))) pick = { delta, at: t }
      }
    return pick
  }

  const targetXs = targets.flatMap(xs).concat(extraX)
  const targetYs = targets.flatMap(ys).concat(extraY)
  const bx = best(xs(moving), targetXs)
  const by = best(ys(moving), targetYs)

  const g = (v: number) => (snapToGrid ? Math.round(v / grid) * grid : v)
  const x = bx ? moving.x + bx.delta : g(moving.x)
  const y = by ? moving.y + by.delta : g(moving.y)
  const final: Rect = { ...moving, x, y }

  const guides: GuideLine[] = []
  if (bx) {
    const related = targets.filter((t) => xs(t).some((v) => Math.abs(v - bx.at) < 0.5))
    const spanYs = [final.y, final.y + final.h, ...related.flatMap((t) => [t.y, t.y + t.h])]
    guides.push({ orientation: 'v', pos: bx.at, from: Math.min(...spanYs), to: Math.max(...spanYs) })
  }
  if (by) {
    const related = targets.filter((t) => ys(t).some((v) => Math.abs(v - by.at) < 0.5))
    const spanXs = [final.x, final.x + final.w, ...related.flatMap((t) => [t.x, t.x + t.w])]
    guides.push({ orientation: 'h', pos: by.at, from: Math.min(...spanXs), to: Math.max(...spanXs) })
  }
  return { x, y, guides }
}

/** Snap a resized box's size to the grid (min 8px). */
export function snapSize(w: number, h: number, grid: number, enabled: boolean): { w: number; h: number } {
  if (!enabled) return { w: Math.max(8, w), h: Math.max(8, h) }
  return { w: Math.max(grid, Math.round(w / grid) * grid), h: Math.max(grid, Math.round(h / grid) * grid) }
}
