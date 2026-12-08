/**
 * Crop-box math for the Social image cropper. All boxes are in SOURCE image
 * pixels; the editor converts to screen pixels with a single `scale` factor.
 */

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Largest box with the given aspect ratio (w/h) that fits the image, centered. */
export function maxBox(srcW: number, srcH: number, ratio: number): Box {
  let width = srcW
  let height = width / ratio
  if (height > srcH) {
    height = srcH
    width = height * ratio
  }
  return { x: (srcW - width) / 2, y: (srcH - height) / 2, width, height }
}

/** Keep a box fully inside the image (shrinking it if needed, keeping its ratio). */
export function clampBox(box: Box, srcW: number, srcH: number): Box {
  const ratio = box.width / box.height
  let { width, height } = box
  if (width > srcW) {
    width = srcW
    height = width / ratio
  }
  if (height > srcH) {
    height = srcH
    width = height * ratio
  }
  const x = Math.min(Math.max(0, box.x), srcW - width)
  const y = Math.min(Math.max(0, box.y), srcH - height)
  return { x, y, width, height }
}

/** Move a box by (dx, dy) source pixels, staying inside the image. */
export function moveBox(box: Box, dx: number, dy: number, srcW: number, srcH: number): Box {
  return clampBox({ ...box, x: box.x + dx, y: box.y + dy }, srcW, srcH)
}

/**
 * Zoom: 1 = the largest possible box, 4 = a box 1/4 the size. The box stays
 * centered on its current center (then clamped inside the image).
 */
export function zoomBox(box: Box, zoom: number, srcW: number, srcH: number, ratio: number): Box {
  const max = maxBox(srcW, srcH, ratio)
  const z = Math.min(Math.max(zoom, 1), 8)
  const width = max.width / z
  const height = max.height / z
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  return clampBox({ x: cx - width / 2, y: cy - height / 2, width, height }, srcW, srcH)
}

/** Current zoom level of a box (inverse of zoomBox). */
export function zoomOf(box: Box, srcW: number, srcH: number, ratio: number): number {
  return maxBox(srcW, srcH, ratio).width / box.width
}

/** True when the crop has fewer pixels than the output (so it will be enlarged). */
export function willUpscale(box: Box, outW: number, outH: number): boolean {
  return box.width < outW - 0.5 || box.height < outH - 0.5
}
