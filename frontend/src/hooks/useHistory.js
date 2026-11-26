import { useCallback, useEffect, useRef, useState } from 'react'

export const HISTORY_REFRESH_MS = 30_000

const browserFetch = (...args) => fetch(...args)

/** Fetches /api/history?days=N and refreshes it periodically. When the period changes, keeps the old data until the new one arrives. */
export function useHistory({ days, fetchImpl = browserFetch, intervalMs = HISTORY_REFRESH_MS }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(fetchImpl)
  fetchRef.current = fetchImpl

  const load = useCallback(async () => {
    try {
      const doFetch = fetchRef.current
      const response = await doFetch(`/api/history?days=${days}`)
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(`The collector responded with error ${response.status}.`)
      setData(body)
      setError(null)
    } catch (err) {
      setError(
        err instanceof TypeError ? "Couldn't reach the collector. Is it running?" : err.message,
      )
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    setLoading(true)
    load()
    const id = setInterval(load, intervalMs)
    return () => clearInterval(id)
  }, [load, intervalMs])

  return { data, error, loading }
}
