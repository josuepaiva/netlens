export const LEVELS = { info: 0, atencao: 1, perigo: 2 }

export const LEVEL_LABELS = { info: 'Informação', atencao: 'Atenção', perigo: 'Perigo' }

/** Um alerta dispensado volta a aparecer se ficar mais grave. */
export function isDismissed(alert, dismissed) {
  const seen = dismissed[alert.id]
  return seen !== undefined && LEVELS[alert.level] <= LEVELS[seen]
}

/** Alertas novos ou que pioraram desde a ultima vez, a partir de um nivel minimo. */
export function alertsToNotify(alerts, notified, minLevel = 'atencao') {
  return alerts.filter(
    (alert) =>
      LEVELS[alert.level] >= LEVELS[minLevel] &&
      (notified[alert.id] === undefined || LEVELS[alert.level] > LEVELS[notified[alert.id]]),
  )
}
