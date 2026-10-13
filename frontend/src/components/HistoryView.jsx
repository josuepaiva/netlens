import { useState } from 'react'
import { LEVEL_LABELS } from '../alerts.js'
import { formatBytes } from '../format.js'
import { describeHistory, formatWhen } from '../history.js'
import { useHistory } from '../hooks/useHistory.js'
import { TrafficPair } from './Traffic.jsx'
import UsageChart from './UsageChart.jsx'

const PERIODS = [
  { days: 1, label: 'Hoje' },
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
]
const TOP_APPS = 10

function TopApps({ apps }) {
  if (apps.length === 0) return <p className="muted">Nenhum uso registrado neste período.</p>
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
        <p className="muted">E mais {apps.length - TOP_APPS} programas com uso menor.</p>
      )}
    </>
  )
}

function AlertLog({ alerts }) {
  if (alerts.length === 0) return <p className="muted">Nenhum alerta neste período.</p>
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
              ? `Visto em ${formatWhen(alert.first_seen)}`
              : `Visto de ${formatWhen(alert.first_seen)} até ${formatWhen(alert.last_seen)}`}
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
    <section className="history" aria-label="Histórico">
      <div className="periods" role="group" aria-label="Período">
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
      {!data && !error && <p className="muted">Carregando o histórico…</p>}

      {data && (
        // Ao trocar de periodo, mantem o quadro anterior esmaecido em vez de piscar
        <div className="grid" style={{ opacity: loading ? 0.5 : 1 }} aria-busy={loading}>
          <div className="tiles tiles-3 span-12">
            <div className="tile">
              <span className="tile-label">Total no período</span>
              <span className="tile-value">{formatBytes(data.totals.received + data.totals.sent)}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Baixado</span>
              <span className="tile-value">{formatBytes(data.totals.received)}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Enviado</span>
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
            <h2>Quem mais usou</h2>
            <TopApps apps={data.apps} />
          </section>

          <section className="card span-6">
            <h2>Alertas no período</h2>
            <AlertLog alerts={data.alerts} />
          </section>
        </div>
      )}
    </section>
  )
}
