import { useCallback, useEffect, useState } from 'react'

const KEY = 'netlens:theme'

function load(storage) {
  try {
    return storage?.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

/** Dark theme by default; the user's choice is saved in this browser. */
export function useTheme(storage = globalThis.localStorage, root = globalThis.document?.documentElement) {
  const [theme, setTheme] = useState(() => load(storage))

  useEffect(() => {
    root?.setAttribute('data-theme', theme)
  }, [theme, root])

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      try {
        storage?.setItem(KEY, next)
      } catch {
        // No storage: lasts until the page is closed
      }
      return next
    })
  }, [storage])

  return { theme, toggle }
}
