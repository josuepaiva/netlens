import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { jsonResponse, snapshot } from '../testData.js'
import { useSnapshot } from './useSnapshot.js'

describe('useSnapshot', () => {
  it('loads the snapshot', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(snapshot))
    const { result } = renderHook(() => useSnapshot({ fetchImpl, intervalMs: 60_000 }))

    await waitFor(() => expect(result.current.data).toEqual(snapshot))
    expect(result.current.error).toBeNull()
    expect(fetchImpl).toHaveBeenCalledWith('/api/snapshot?include_this_pc=false')
  })

  it('uses the global fetch by default without rebinding it', async () => {
    const globalFetch = vi.fn(function (url) {
      // The real fetch throws "Illegal invocation" when called with another `this`.
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation')
      return jsonResponse(snapshot)
    })
    vi.stubGlobal('fetch', globalFetch)
    try {
      const { result } = renderHook(() => useSnapshot({ intervalMs: 60_000 }))
      await waitFor(() => expect(result.current.data).toEqual(snapshot))
      expect(result.current.error).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('passes the include_this_pc flag', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(snapshot))
    renderHook(() => useSnapshot({ fetchImpl, includeThisPc: true, intervalMs: 60_000 }))

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledWith('/api/snapshot?include_this_pc=true'))
  })

  it('shows the API error detail', async () => {
    const fetchImpl = vi.fn(() => jsonResponse({ detail: 'Could not read the connections' }, 503))
    const { result } = renderHook(() => useSnapshot({ fetchImpl, intervalMs: 60_000 }))

    await waitFor(() => expect(result.current.error).toBe('Could not read the connections'))
    expect(result.current.data).toBeNull()
  })

  it('explains when the collector is not running', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const { result } = renderHook(() => useSnapshot({ fetchImpl, intervalMs: 60_000 }))

    await waitFor(() => expect(result.current.error).toMatch(/collector/))
  })

  it('keeps the last good data when a later fetch fails', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(() => jsonResponse(snapshot))
      .mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    const { result } = renderHook(() => useSnapshot({ fetchImpl, intervalMs: 20 }))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.data).toEqual(snapshot)
  })
})
