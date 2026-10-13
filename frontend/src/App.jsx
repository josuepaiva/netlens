import { useState } from 'react'
import AlertsPanel from './components/AlertsPanel.jsx'
import AppCard from './components/AppCard.jsx'
import HistoryView from './components/HistoryView.jsx'
import { useAlertNotifications } from './hooks/useAlertNotifications.js'
import { useDismissedAlerts } from './hooks/useDismissedAlerts.js'
import { countryName } from './countries.js'
import { describeTraffic } from './format.js'
import { useSnapshot } from './hooks/useSnapshot.js'

const IP_DATABASE_NOTICES = {
  loading: 'Carregando a base de empresas e países…',
  missing:
    'A base de empresas e países não foi encontrada, então muitos servidores aparecem como "não identificados". Rode "python -m wiresharkeasy.ipdb" na pasta backend para baixá-la.',
  error:
    'A base de empresas e países está corrompida. Rode "python -m wiresharkeasy.ipdb" na pasta backend para baixá-la de novo.',
}

export function filterApps(apps, query) {
  const q = query.trim().toLowerCase()
  if (!q) return apps
  return apps.filter((app) =>
    [
      app.name,
      app.category,
      app.process,
      ...app.destinations.flatMap((d) => [
        d.company,
        d.site,
        d.host,
        d.ip,
        d.network_owner,
        countryName(d.country),
      ]),
    ]
      .filter(Boolean)
      .some((text) => text.toLowerCase().includes(q)),
  )
}

export default function App({ fetchImpl, NotificationApi }) {
  const [query, setQuery] = useState('')
  const [includeThisPc, setIncludeThisPc] = useState(false)
  const [tab, setTab] = useState('agora')
  const { data, error, paused, setPaused } = useSnapshot({ includeThisPc, fetchImpl })
  const { dismissed, dismiss } = useDismissedAlerts()
  const notifications = useAlertNotifications(data?.alerts, NotificationApi)
  const apps = data ? filterApps(data.apps, query) : []

  return (
    <main>
      <header>
        <h1>O que está usando a sua internet?</h1>
        {data && (
          <p className="totals">
            {data.totals.apps} programas com {data.totals.connections} conexões abertas agora
            {paused && ' (pausado)'}
          </p>
        )}
        {data && describeTraffic(data.totals) && (
          <p className="totals traffic">Este PC: {describeTraffic(data.totals)}</p>
        )}
      </header>

      <nav className="tabs" aria-label="Visão">
        {[
          ['agora', 'Agora'],
          ['historico', 'Histórico'],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'historico' && <HistoryView fetchImpl={fetchImpl} />}

      {tab === 'agora' && (
        <>
          <div className="toolbar">
            <input
              type="search"
              placeholder="Buscar programa, empresa ou endereço…"
              aria-label="Buscar"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label>
              <input
                type="checkbox"
                checked={includeThisPc}
                onChange={(e) => setIncludeThisPc(e.target.checked)}
              />
              Mostrar conexões internas do PC
            </label>
            <button type="button" onClick={() => setPaused((p) => !p)}>
              {paused ? 'Continuar' : 'Pausar'}
            </button>
            {notifications.permission === 'default' && (
              <button type="button" onClick={notifications.enable}>
                Ativar avisos do Windows
              </button>
            )}
            {notifications.permission === 'granted' && (
              <span className="muted">Avisos do Windows ativados</span>
            )}
            {notifications.permission === 'denied' && (
              <span className="muted">Avisos do Windows bloqueados no navegador</span>
            )}
          </div>

          {data?.alerts && <AlertsPanel alerts={data.alerts} dismissed={dismissed} onDismiss={dismiss} />}

          {data && IP_DATABASE_NOTICES[data.ip_database] && (
            <p role="status" className="notice">
              {IP_DATABASE_NOTICES[data.ip_database]}
            </p>
          )}

          {data?.traffic_capture?.status === 'unavailable' && (
            <p role="status" className="notice">
              Não dá para medir quantos dados cada programa usa. {data.traffic_capture.detail}
            </p>
          )}

          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}

          {!data && !error && <p>Lendo as conexões…</p>}

          {data && apps.length === 0 && (
            <p className="empty">
              {query ? 'Nenhum programa encontrado para essa busca.' : 'Nenhum programa está usando a rede agora.'}
            </p>
          )}

          <section className="app-list">
            {apps.map((app) => (
              <AppCard key={app.name} app={app} />
            ))}
          </section>
        </>
      )}
    </main>
  )
}
