import { AlertIcon, HistoryIcon, Logo, OverviewIcon, ProgramsIcon } from './Icons.jsx'

export const PAGES = [
  { id: 'overview', label: 'Overview', Icon: OverviewIcon },
  { id: 'programs', label: 'Programs', Icon: ProgramsIcon },
  { id: 'history', label: 'History', Icon: HistoryIcon },
  { id: 'alerts', label: 'Alerts', Icon: AlertIcon },
]

const HEALTH_LABELS = {
  ready: ['is-ok', 'working'],
  loading: ['is-wait', 'loading'],
  starting: ['is-wait', 'starting'],
  missing: ['is-bad', 'missing'],
  error: ['is-bad', 'error'],
  unavailable: ['is-bad', 'unavailable'],
}

function Health({ label, status }) {
  const [tone, text] = HEALTH_LABELS[status] ?? ['', 'unknown']
  return (
    <span className="health">
      <span className={`dot ${tone}`} aria-hidden="true" />
      {label}: {text}
    </span>
  )
}

export default function Sidebar({ page, onNavigate, alertCount, alertLevel, data }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <Logo />
        NetLens
      </div>

      <nav className="nav" aria-label="Sections">
        {PAGES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={page === id ? 'page' : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon />
            {label}
            {id === 'alerts' && alertCount > 0 && (
              <span
                className={`nav-count ${alertLevel === 'danger' ? '' : 'is-warning'}`}
                aria-label={`${alertCount} ${alertCount === 1 ? 'new alert' : 'new alerts'}`}
              >
                {alertCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {data && (
        <div className="sidebar-footer" aria-label="Collector status">
          <Health label="Capture" status={data.traffic_capture?.status} />
          <Health label="Company database" status={data.ip_database} />
          <Health label="Windows notifications" status={data.windows_notifications?.status} />
        </div>
      )}
    </aside>
  )
}
