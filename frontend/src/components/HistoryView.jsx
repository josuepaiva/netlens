import { useState } from 'react'
import { LEVEL_LABELS } from '../alerts.js'
import { formatBytes } from '../format.js'
import { describeHistory, formatWhen } from '../history.js'
import { useHistory } from '../hooks/useHistory.js'
import { TrafficPair } from './Traffic.jsx'
import UsageChart from './UsageChart.jsx'

const PERIODS = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
]
const TOP_APPS = 10

function TopApps({ apps }) {
  if (apps.length === 0) return <p className="muted">No usage recorded in this period.</p>
  return (
    <>
      <ol className="share-list">
        {apps.slice(0, TOP_APPS).map((app) => (
          <li key={app.name}>
            <div className="share-head">
              <strong>{app.name}</strong>
              <span className="muted">
                <TrafficPair down={app.received} up={app.sent} /> · {Math.round(app.share * 100)}%
              </span>
            </div>
            <div className="share-track">
              <div className="share-bar" style={{ width: `${app.share * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {apps.length > TOP_APPS && (
        <p className="muted">And {apps.length - TOP_APPS} more programs with less usage.</p>
      )}
    </>
  )
}

function AlertLog({ alerts }) {
  if (alerts.length === 0) return <p className="muted">No alerts in this period.</p>
  return (
    <ul className="alert-log">
      {alerts.map((alert) => (
        <li key={alert.id} className={`alert alert-${alert.level}`}>
          <header>
            <span className="alert-level">{LEVEL_LABELS[alert.level]}</span>
            <strong>{alert.title}</strong>
          </header>
          <p>{alert.message}</p>
          <p className="muted">
            {alert.first_seen === alert.last_seen
              ? `Seen on ${formatWhen(alert.first_seen)}`
              : `Seen from ${formatWhen(alert.first_seen)} to ${formatWhen(alert.last_seen)}`}
          </p>
        </li>
      ))}
    </ul>
  )
}

export default function HistoryView({ fetchImpl }) {
  const [days, setDays] = useState(7)
  const { data, error, loading } = useHistory({ days, fetchImpl })

  return (
    <section className="history" aria-label="History">
      <div className="periods" role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button key={p.days} type="button" aria-pressed={days === p.days} onClick={() => setDays(p.days)}>
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data && !error && <p className="muted">Loading history…</p>}

      {data && (
        // When the period changes, keep the previous view dimmed instead of flashing
        <div className="grid" style={{ opacity: loading ? 0.5 : 1 }} aria-busy={loading}>
          <div className="tiles tiles-3 span-12">
            <div className="tile">
              <span className="tile-label">Total in period</span>
              <span className="tile-value">{formatBytes(data.totals.received + data.totals.sent)}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Downloaded</span>
              <span className="tile-value">{formatBytes(data.totals.received)}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Uploaded</span>
              <span className="tile-value">{formatBytes(data.totals.sent)}</span>
            </div>
          </div>

          <section className="card span-12">
            <p className="history-summary">{describeHistory(data)}</p>
          </section>

          <section className="card span-12">
            <UsageChart series={data.series} unit={data.unit} />
          </section>

          <section className="card span-6">
            <h2>Top users</h2>
            <TopApps apps={data.apps} />
          </section>

          <section className="card span-6">
            <h2>Alerts in period</h2>
            <AlertLog alerts={data.alerts} />
          </section>
        </div>
      )}
    </section>
  )
}
