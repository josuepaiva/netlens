import { useCallback, useEffect, useRef, useState } from 'react'

export const REFRESH_MS = 3000

// O fetch do navegador precisa ser chamado sem `this` estranho ("Illegal invocation").
const browserFetch = (...args) => fetch(...args)

/** Busca /api/snapshot periodicamente. Mantem o ultimo dado bom se uma busca falhar. */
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
        throw new Error(body?.detail || `O coletor respondeu com erro ${response.status}.`)
      }
      setData(body)
      setError(null)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Não foi possível falar com o coletor. Ele está rodando?'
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
