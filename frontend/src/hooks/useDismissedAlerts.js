import { useCallback, useState } from 'react'

const KEY = 'netlens:dismissed-alerts'

function load(storage) {
  try {
    return JSON.parse(storage?.getItem(KEY)) || {}
  } catch {
    return {}
  }
}

/** Remembers (in this browser) which alerts the user has dismissed, and at which level. */
export function useDismissedAlerts(storage = globalThis.localStorage) {
  const [dismissed, setDismissed] = useState(() => load(storage))

  const dismiss = useCallback(
    (alert) => {
      setDismissed((current) => {
        const next = { ...current, [alert.id]: alert.level }
        try {
          storage?.setItem(KEY, JSON.stringify(next))
        } catch {
          // No storage (private window etc.): only lasts until the page is closed
        }
        return next
      })
    },
    [storage],
  )

  return { dismissed, dismiss }
}
