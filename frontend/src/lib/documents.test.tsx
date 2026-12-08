import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutosave } from './documents'

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

describe('useAutosave', () => {
  let calls: { url: string; body: unknown; keepalive?: boolean }[]
  let fail = false

  beforeEach(() => {
    vi.useFakeTimers()
    calls = []
    fail = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(String(init.body)), keepalive: init.keepalive })
        return new Response('{}', { status: fail ? 500 : 200 })
      }),
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('goes unsaved -> saving -> saved, debouncing rapid edits into one save', async () => {
    const { result, rerender } = renderHook(({ data }) => useAutosave(7, data, { delay: 500, preview: (d) => ({ n: d.n }) }), { wrapper, initialProps: { data: { n: 0 } } })
    expect(result.current).toBe('saved')
    rerender({ data: { n: 1 } })
    expect(result.current).toBe('unsaved')
    await act(() => vi.advanceTimersByTimeAsync(200))
    rerender({ data: { n: 2 } }) // typing again restarts the timer
    await act(() => vi.advanceTimersByTimeAsync(499))
    expect(calls).toHaveLength(0)
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ url: '/api/documents/7', body: { data: { n: 2, preview: { n: 2 } } } })
    expect(result.current).toBe('saved')
  })

  it('reports errors', async () => {
    fail = true
    const { result, rerender } = renderHook(({ data }) => useAutosave(1, data, { delay: 100 }), { wrapper, initialProps: { data: { a: 1 } } })
    rerender({ data: { a: 2 } })
    await act(() => vi.advanceTimersByTimeAsync(150))
    expect(result.current).toBe('error')
  })

  it('flushes unsaved changes when the editor closes', async () => {
    const { rerender, unmount } = renderHook(({ data }) => useAutosave(3, data, { delay: 5000 }), { wrapper, initialProps: { data: { v: 'a' } } })
    rerender({ data: { v: 'b' } })
    unmount()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ keepalive: true, body: { data: { v: 'b' } } })
  })

  it('does not save when nothing changed', async () => {
    const { unmount } = renderHook(() => useAutosave(3, { v: 1 }, { delay: 50 }), { wrapper })
    await act(() => vi.advanceTimersByTimeAsync(100))
    unmount()
    expect(calls).toHaveLength(0)
  })
})
