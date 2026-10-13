import { useCallback, useEffect, useState } from 'react'

const KEY = 'wiresharkeasy:theme'

function load(storage) {
  try {
    return storage?.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

/** Tema escuro por padrao; a escolha do usuario fica salva neste navegador. */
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
        // Sem armazenamento: vale ate fechar a pagina
      }
      return next
    })
  }, [storage])

  return { theme, toggle }
}
