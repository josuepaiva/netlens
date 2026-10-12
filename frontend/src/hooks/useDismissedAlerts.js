import { useCallback, useState } from 'react'

const KEY = 'wiresharkeasy:dismissed-alerts'

function load(storage) {
  try {
    return JSON.parse(storage?.getItem(KEY)) || {}
  } catch {
    return {}
  }
}

/** Lembra (neste navegador) quais alertas o usuario ja dispensou e em que nivel. */
export function useDismissedAlerts(storage = globalThis.localStorage) {
  const [dismissed, setDismissed] = useState(() => load(storage))

  const dismiss = useCallback(
    (alert) => {
      setDismissed((current) => {
        const next = { ...current, [alert.id]: alert.level }
        try {
          storage?.setItem(KEY, JSON.stringify(next))
        } catch {
          // Sem armazenamento (janela anonima etc.): vale so ate fechar a pagina
        }
        return next
      })
    },
    [storage],
  )

  return { dismissed, dismiss }
}
