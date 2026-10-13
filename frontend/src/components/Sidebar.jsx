import { AlertIcon, HistoryIcon, Logo, OverviewIcon, ProgramsIcon } from './Icons.jsx'

export const PAGES = [
  { id: 'overview', label: 'Visão geral', Icon: OverviewIcon },
  { id: 'programs', label: 'Programas', Icon: ProgramsIcon },
  { id: 'history', label: 'Histórico', Icon: HistoryIcon },
  { id: 'alerts', label: 'Alertas', Icon: AlertIcon },
]

const HEALTH_LABELS = {
  ready: ['is-ok', 'funcionando'],
  loading: ['is-wait', 'carregando'],
  starting: ['is-wait', 'iniciando'],
  missing: ['is-bad', 'ausente'],
  error: ['is-bad', 'com erro'],
  unavailable: ['is-bad', 'indisponível'],
}

function Health({ label, status }) {
  const [tone, text] = HEALTH_LABELS[status] ?? ['', 'desconhecido']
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
        WiresharkEasy
      </div>

      <nav className="nav" aria-label="Seções">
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
                className={`nav-count ${alertLevel === 'perigo' ? '' : 'is-warning'}`}
                aria-label={`${alertCount} alertas novos`}
              >
                {alertCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {data && (
        <div className="sidebar-footer" aria-label="Estado do coletor">
          <Health label="Captura" status={data.traffic_capture?.status} />
          <Health label="Base de empresas" status={data.ip_database} />
          <Health label="Avisos do Windows" status={data.windows_notifications?.status} />
        </div>
      )}
    </aside>
  )
}
