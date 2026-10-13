import { useState } from 'react'
import { LEVEL_LABELS } from '../alerts.js'
import { formatBytes } from '../format.js'
import { describeHistory, formatWhen } from '../history.js'
import { useHistory } from '../hooks/useHistory.js'
import UsageChart from './UsageChart.jsx'

const PERIODS = [
  { days: 1, label: 'Hoje' },
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
]
const TOP_APPS = 10

export default function HistoryView({ fetchImpl }) {
  const [days, setDays] = useState(7)
  const { data, error } = useHistory({ days, fetchImpl })

  return (
    <section className="history" aria-label="Histórico">
      <div className="periods" role="group" aria-label="Período">
        {PERIODS.map((p) => (
          <button
            key={p.days}
            type="button"
            aria-pressed={days === p.days}
            onClick={() => setDays(p.days)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data && !error && <p>Carregando o histórico…</p>}

      {data && (
        <>
          <p className="history-summary">{describeHistory(data)}</p>
          <UsageChart series={data.series} unit={data.unit} />

          {data.apps.length > 0 && (
            <>
              <h2>Quem mais usou</h2>
              <ol className="share-list">
                {data.apps.slice(0, TOP_APPS).map((app) => (
                  <li key={app.name}>
                    <div className="share-head">
                      <strong>{app.name}</strong>
                      <span className="muted">
                        ↓ {formatBytes(app.received)} ↑ {formatBytes(app.sent)} ·{' '}
                        {Math.round(app.share * 100)}%
                      </span>
                    </div>
                    <div className="share-track">
                      <div className="share-bar" style={{ width: `${app.share * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ol>
              {data.apps.length > TOP_APPS && (
                <p className="muted">E mais {data.apps.length - TOP_APPS} programas com uso menor.</p>
              )}
            </>
          )}

          <h2>Alertas no período</h2>
          {data.alerts.length === 0 ? (
            <p className="muted">Nenhum alerta neste período.</p>
          ) : (
            <ul className="alert-log">
              {data.alerts.map((alert) => (
                <li key={alert.id} className={`alert alert-${alert.level}`}>
                  <header>
                    <span className="alert-level">{LEVEL_LABELS[alert.level]}</span>
                    <strong>{alert.title}</strong>
                  </header>
                  <p>{alert.message}</p>
                  <p className="muted">
                    {alert.first_seen === alert.last_seen
                      ? `Visto em ${formatWhen(alert.first_seen)}`
                      : `Visto de ${formatWhen(alert.first_seen)} até ${formatWhen(alert.last_seen)}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
