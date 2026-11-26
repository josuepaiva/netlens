import { useCallback, useEffect, useRef, useState } from 'react'

export const REFRESH_MS = 3000

// The browser fetch must be called without a foreign `this` ("Illegal invocation").
const browserFetch = (...args) => fetch(...args)

/** Fetches /api/snapshot periodically. Keeps the last good data if a fetch fails. */
export function useSnapshot({
  includeThisPc = false,
  intervalMs = REFRESH_MS,
  fetchImpl = browserFetch,
} = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [paused, setPaused] = useState(false)
  const fetchRef = useRef(fetchImpl)
  fetchRef.current = fetchImpl

  const load = useCallback(async () => {
    try {
      const doFetch = fetchRef.current
      const response = await doFetch(`/api/snapshot?include_this_pc=${includeThisPc}`)
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(body?.detail || `The collector responded with error ${response.status}.`)
      }
      setData(body)
      setError(null)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Couldn't reach the collector. Is it running?"
          : err.message,
      )
    }
  }, [includeThisPc])

  useEffect(() => {
    if (paused) return undefined
    load()
    const id = setInterval(load, intervalMs)
    return () => clearInterval(id)
  }, [load, intervalMs, paused])

  return { data, error, paused, setPaused, reload: load }
}
