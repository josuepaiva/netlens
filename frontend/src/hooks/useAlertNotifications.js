import { useCallback, useEffect, useRef, useState } from 'react'
import { alertsToNotify } from '../alerts.js'

/**
 * Mostra notificacoes do Windows (pela API do navegador) para alertas de Atencao/Perigo
 * novos ou que pioraram. So funciona com a pagina aberta, mesmo em segundo plano.
 */
export function useAlertNotifications(alerts, NotificationApi = globalThis.Notification) {
  const supported = typeof NotificationApi === 'function'
  const [permission, setPermission] = useState(supported ? NotificationApi.permission : 'unsupported')
  const notified = useRef({})

  const enable = useCallback(async () => {
    if (!supported) return
    setPermission(await NotificationApi.requestPermission())
  }, [NotificationApi, supported])

  useEffect(() => {
    if (permission !== 'granted' || !alerts) return
    for (const alert of alertsToNotify(alerts, notified.current)) {
      try {
        new NotificationApi(alert.title, { body: alert.message, tag: alert.id })
      } catch {
        // Alguns navegadores so permitem notificacao por service worker: ignora
      }
      notified.current[alert.id] = alert.level
    }
  }, [alerts, permission, NotificationApi])

  return { permission, enable }
}
