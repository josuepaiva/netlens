import { useState } from 'react'
import { LEVELS, isDismissed } from './alerts.js'
import AlertsPanel from './components/AlertsPanel.jsx'
import AppCard from './components/AppCard.jsx'
import HistoryView from './components/HistoryView.jsx'
import { MoonIcon, PauseIcon, PlayIcon, SunIcon } from './components/Icons.jsx'
import Sidebar, { PAGES } from './components/Sidebar.jsx'
import { countryName } from './countries.js'
import { useDismissedAlerts } from './hooks/useDismissedAlerts.js'
import { useSnapshot } from './hooks/useSnapshot.js'
import { useTheme } from './hooks/useTheme.js'
import Overview from './pages/Overview.jsx'

const IP_DATABASE_NOTICES = {
  loading: 'Loading the company and country database…',
  missing:
    'The company and country database was not found, so many servers show up as "unidentified". Run "python -m netlens.ipdb" in the backend folder to download it.',
  error:
    'The company and country database is corrupted. Run "python -m netlens.ipdb" in the backend folder to download it again.',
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

function Notices({ data }) {
  return (
    <>
      {IP_DATABASE_NOTICES[data.ip_database] && (
        <p role="status" className="notice">
          {IP_DATABASE_NOTICES[data.ip_database]}
        </p>
      )}
      {data.traffic_capture?.status === 'unavailable' && (
        <p role="status" className="notice">
          Can't measure how much data each program uses. {data.traffic_capture.detail}
        </p>
      )}
      {data.windows_notifications?.status === 'unavailable' && (
        <p role="status" className="notice">
          Windows notifications aren't working. {data.windows_notifications.detail}
        </p>
      )}
    </>
  )
}

function Programs({ data, query, setQuery, includeThisPc, setIncludeThisPc }) {
  const apps = filterApps(data.apps, query)
  return (
    <>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search program, company, site or country…"
          aria-label="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={includeThisPc} onChange={(e) => setIncludeThisPc(e.target.checked)} />
          Show connections inside this PC
        </label>
      </div>
      {apps.length === 0 && (
        <p className="empty">
          {query ? 'No programs match this search.' : 'No program is using the network right now.'}
        </p>
      )}
      <section className="app-list">
        {apps.map((app) => (
          <AppCard key={app.name} app={app} />
        ))}
      </section>
    </>
  )
}

export default function App({ fetchImpl }) {
  const [page, setPage] = useState('overview')
  const [query, setQuery] = useState('')
  const [includeThisPc, setIncludeThisPc] = useState(false)
  const { data, error, paused, setPaused } = useSnapshot({ includeThisPc, fetchImpl })
  const { dismissed, dismiss } = useDismissedAlerts()
  const { theme, toggle } = useTheme()

  const pending = (data?.alerts ?? []).filter((a) => a.level !== 'info' && !isDismissed(a, dismissed))
  const pendingLevel = pending.reduce(
    (worst, a) => (worst && LEVELS[worst] >= LEVELS[a.level] ? worst : a.level),
    null,
  )
  const title = PAGES.find((p) => p.id === page).label

  function selectApp(name) {
    setQuery(name)
    setPage('programs')
  }

  return (
    <div className="layout">
      <Sidebar
        page={page}
        onNavigate={setPage}
        alertCount={pending.length}
        alertLevel={pendingLevel}
        data={data}
      />

      <main className="main">
        <header className="topbar">
          <h1>{title}</h1>
          <span className="live">
            <span className={`dot ${paused ? 'is-wait' : error ? 'is-bad' : 'is-ok'}`} aria-hidden="true" />
            {paused ? 'Paused' : error ? 'No connection to the collector' : 'Live'}
          </span>
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={() => setPaused((p) => !p)}>
              {paused ? <PlayIcon /> : <PauseIcon />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
              title={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        {page === 'history' && <HistoryView fetchImpl={fetchImpl} />}

        {page !== 'history' && !data && !error && <p className="muted">Reading connections…</p>}

        {page !== 'history' && data && (
          <>
            <Notices data={data} />
            {page === 'overview' && <Overview data={data} onNavigate={setPage} onSelectApp={selectApp} />}
            {page === 'programs' && (
              <Programs
                data={data}
                query={query}
                setQuery={setQuery}
                includeThisPc={includeThisPc}
                setIncludeThisPc={setIncludeThisPc}
              />
            )}
            {page === 'alerts' && <AlertsPanel alerts={data.alerts} dismissed={dismissed} onDismiss={dismiss} />}
          </>
        )}
      </main>
    </div>
  )
}
