import { useState } from 'react'
import { LEVEL_LABELS, isDismissed } from '../alerts.js'

export default function AlertsPanel({ alerts, dismissed, onDismiss }) {
  const [showDismissed, setShowDismissed] = useState(false)
  const hidden = alerts.filter((alert) => isDismissed(alert, dismissed))
  const visible = showDismissed ? alerts : alerts.filter((alert) => !isDismissed(alert, dismissed))

  if (alerts.length === 0) {
    return (
      <p className="all-clear">No unusual behavior found so far.</p>
    )
  }

  return (
    <section className="alerts" aria-label="Alerts">
      {visible.map((alert) => (
        <article key={alert.id} className={`alert alert-${alert.level}`}>
          <header>
            <span className="alert-level">{LEVEL_LABELS[alert.level]}</span>
            <strong>{alert.title}</strong>
          </header>
          <p>{alert.message}</p>
          <p className="alert-advice">{alert.advice}</p>
          {!isDismissed(alert, dismissed) && (
            <button type="button" onClick={() => onDismiss(alert)}>
              Got it
            </button>
          )}
        </article>
      ))}
      {hidden.length > 0 && (
        <button type="button" className="link" onClick={() => setShowDismissed((v) => !v)}>
          {showDismissed
            ? 'Hide alerts already seen'
            : `Show ${hidden.length} ${hidden.length === 1 ? 'alert already seen' : 'alerts already seen'}`}
        </button>
      )}
    </section>
  )
}
