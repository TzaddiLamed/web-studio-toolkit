import { render, renderHook, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useObjectUrl } from './hooks'

describe('useObjectUrl', () => {
  let created = 0
  const revoke = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    created = 0
    revoke.mockClear()
    URL.createObjectURL = vi.fn(() => `blob:test/${++created}`)
    URL.revokeObjectURL = revoke
  })
  afterEach(() => vi.useRealTimers())

  it('keeps the URL alive under StrictMode when mounted with a file (regression: broken crop image)', () => {
    const blob = new Blob(['x'])
    function Preview() {
      const url = useObjectUrl(blob)
      return <img alt="preview" src={url ?? undefined} />
    }
    const { unmount } = render(
      <StrictMode>
        <Preview />
      </StrictMode>,
    )
    const shown = screen.getByRole('img').getAttribute('src')!
    expect(shown).toMatch(/^blob:test\//)
    vi.advanceTimersByTime(5000)
    expect(revoke).not.toHaveBeenCalledWith(shown) // still on screen → must not be revoked

    unmount()
    vi.advanceTimersByTime(5000)
    expect(revoke).toHaveBeenCalledWith(shown) // cleaned up after real unmount
  })

  it('revokes the old URL when the blob changes', () => {
    const { result, rerender } = renderHook(({ b }) => useObjectUrl(b), { initialProps: { b: new Blob(['1']) as Blob | null } })
    const first = result.current
    rerender({ b: new Blob(['2']) })
    expect(result.current).not.toBe(first)
    vi.advanceTimersByTime(5000)
    expect(revoke).toHaveBeenCalledWith(first)
    expect(revoke).not.toHaveBeenCalledWith(result.current)
  })

  it('returns null without a blob', () => {
    const { result } = renderHook(() => useObjectUrl(null))
    expect(result.current).toBeNull()
  })
})
