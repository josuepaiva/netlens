export const LEVELS = { info: 0, warning: 1, danger: 2 }

export const LEVEL_LABELS = { info: 'Info', warning: 'Warning', danger: 'Danger' }

/** A dismissed alert shows up again if it gets more serious. */
export function isDismissed(alert, dismissed) {
  const seen = dismissed[alert.id]
  return seen !== undefined && LEVELS[alert.level] <= LEVELS[seen]
}