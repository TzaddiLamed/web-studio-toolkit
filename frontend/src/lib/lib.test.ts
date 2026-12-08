import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeFile } from '../test/utils'
import { ApiError, api, errorMessage } from './api'
import { clampBox, maxBox, moveBox, willUpscale, zoomBox, zoomOf } from './crop'
import { extension, fileKind, fromFileList, mergeFiles, totalSize } from './files'
import { formatBytes, formatLabel, savedPercent, timeAgo } from './format'
import { chunkFiles, uploadFiles } from './uploads'

afterEach(() => vi.unstubAllGlobals())

describe('format', () => {
  it('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1023)).toBe('1023 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(250 * 1024)).toBe('250 KB')
    expect(formatBytes(undefined)).toBe('–')
  })
  it('computes saved percent', () => {
    expect(savedPercent(1000, 250)).toBe(75)
    expect(savedPercent(1000, 1200)).toBe(-20)
    expect(savedPercent(0, 10)).toBe(0)
  })
  it('formats time ago and labels', () => {
    expect(timeAgo(1000, 1030)).toBe('just now')
    expect(timeAgo(1000, 1000 + 125)).toBe('2 min ago')
    expect(timeAgo(0, 7200)).toBe('2 h ago')
    expect(formatLabel('jpeg')).toBe('JPG')
    expect(formatLabel('webp')).toBe('WEBP')
  })
})

describe('crop math', () => {
  const R = 1200 / 630
  it('maxBox fills one dimension and keeps the ratio', () => {
    const wide = maxBox(4000, 1000, R)
    expect(wide.height).toBe(1000)
    expect(wide.width / wide.height).toBeCloseTo(R)
    expect(wide.x).toBeCloseTo((4000 - wide.width) / 2)
    const tall = maxBox(1000, 3000, R)
    expect(tall.width).toBe(1000)
    expect(tall.y).toBeGreaterThan(0)
  })
  it('clampBox keeps boxes inside the image', () => {
    const b = clampBox({ x: -50, y: 900, width: 400, height: 210 }, 1000, 1000)
    expect(b.x).toBe(0)
    expect(b.y + b.height).toBe(1000)
    const tooBig = clampBox({ x: 0, y: 0, width: 4000, height: 2100 }, 1000, 1000)
    expect(tooBig.width).toBe(1000)
    expect(tooBig.width / tooBig.height).toBeCloseTo(4000 / 2100)
  })
  it('moveBox stops at edges', () => {
    const b = moveBox({ x: 0, y: 0, width: 500, height: 250 }, 10_000, 10_000, 1000, 1000)
    expect(b.x).toBe(500)
    expect(b.y).toBe(750)
  })
  it('zoomBox / zoomOf round-trip and stay centered', () => {
    const start = maxBox(2000, 2000, R)
    const z2 = zoomBox(start, 2, 2000, 2000, R)
    expect(zoomOf(z2, 2000, 2000, R)).toBeCloseTo(2)
    expect(z2.x + z2.width / 2).toBeCloseTo(1000)
    expect(z2.y + z2.height / 2).toBeCloseTo(1000)
    expect(zoomOf(zoomBox(start, 0.2, 2000, 2000, R), 2000, 2000, R)).toBeCloseTo(1) // min zoom = 1
  })
  it('detects upscaling', () => {
    expect(willUpscale({ x: 0, y: 0, width: 600, height: 315 }, 1200, 630)).toBe(true)
    expect(willUpscale({ x: 0, y: 0, width: 2400, height: 1260 }, 1200, 630)).toBe(false)
  })
})

describe('files', () => {
  it('classifies files by extension', () => {
    expect(extension('a.B.JPG')).toBe('jpg')
    expect(fileKind('photo.HEIC')).toBe('image')
    expect(fileKind('logo.svg')).toBe('svg')
    expect(fileKind('Inter.woff2')).toBe('font')
    expect(fileKind('notes.txt')).toBe('other')
  })
  it('keeps relative paths from folder pickers and drops junk', () => {
    const a = makeFile('a.jpg')
    Object.defineProperty(a, 'webkitRelativePath', { value: 'shoot/a.jpg' })
    const junk = makeFile('.DS_Store')
    const picked = fromFileList([a, junk, makeFile('b.png')])
    expect(picked.map((p) => p.path)).toEqual(['shoot/a.jpg', 'b.png'])
  })
  it('merges without duplicates', () => {
    const one = { file: makeFile('a.jpg', 5), path: 'a.jpg' }
    const two = { file: makeFile('b.jpg', 7), path: 'b.jpg' }
    const merged = mergeFiles([one], [one, two, two])
    expect(merged.map((p) => p.path)).toEqual(['a.jpg', 'b.jpg'])
    expect(totalSize(merged)).toBe(12)
  })
})

describe('uploads', () => {
  const pf = (n: number, size = 1) => Array.from({ length: n }, (_, i) => ({ file: makeFile(`f${i}.jpg`, size), path: `f${i}.jpg` }))
  it('chunks by count and by bytes', () => {
    expect(chunkFiles(pf(95), 40).map((c) => c.length)).toEqual([40, 40, 15])
    expect(chunkFiles(pf(5, 100), 40, 250).map((c) => c.length)).toEqual([2, 2, 1])
    expect(chunkFiles([], 40)).toEqual([])
  })
  it('sends chunks to one upload id and reports progress', async () => {
    const calls: FormData[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        calls.push(init.body as FormData)
        return new Response(JSON.stringify({ upload_id: 'abc123abc123', files: [] }), { status: 200 })
      }),
    )
    const progress: number[] = []
    const res = await uploadFiles(pf(85), (done) => progress.push(done))
    expect(res.upload_id).toBe('abc123abc123')
    expect(calls).toHaveLength(3)
    expect(calls[0].get('upload_id')).toBeNull()
    expect(calls[1].get('upload_id')).toBe('abc123abc123')
    expect(calls[0].getAll('paths')).toHaveLength(40)
    expect(progress).toEqual([0, 40, 80, 85])
  })
})

describe('api errors', () => {
  it('reads FastAPI string details', async () => {
    const res = new Response(JSON.stringify({ detail: 'Upload not found' }), { status: 404 })
    expect(await errorMessage(res)).toBe('Upload not found')
  })
  it('reads validation error lists', async () => {
    const res = new Response(JSON.stringify({ detail: [{ loc: ['body', 'settings', 'quality'], msg: 'too small' }] }), { status: 422 })
    expect(await errorMessage(res)).toBe('settings → quality: too small')
  })
  it('throws ApiError with status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 500, statusText: 'Server Error' })))
    await expect(api('/api/x')).rejects.toMatchObject({ status: 500, message: '500 Server Error' })
    await expect(api('/api/x')).rejects.toBeInstanceOf(ApiError)
  })
})
