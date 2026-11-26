import { LEVEL_LABELS } from '../alerts.js'
import LiveChart, { LiveLegend } from '../components/LiveChart.jsx'
import { Arrow, TrafficPair } from '../components/Traffic.jsx'
import { describeDestination } from '../components/AppCard.jsx'
import { countryName } from '../countries.js'
import { formatBytes, formatRate } from '../format.js'

const TOP_APPS = 6
const TOP_DESTINATIONS = 10

/** Destinations of every program, from the most traffic to the least. */
export function topDestinations(apps, limit = TOP_DESTINATIONS) {
  return apps
    .flatMap((app) => app.destinations.map((dest) => ({ ...dest, app: app.name })))
    .sort((a, b) => b.sent + b.received - (a.sent + a.received) || b.connections - a.connections)
    .slice(0, limit)
}

function Tile({ label, value, sub, keyClass, icon, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className="tile" type={onClick ? 'button' : undefined} onClick={onClick}>
      <span className="tile-label">
        {keyClass && <span className={`key ${keyClass}`} aria-hidden="true" />}
        {icon}
        <span className="tile-name">{label}</span>
      </span>
      <span className="tile-value">{value}</span>
      {sub && <span className="tile-sub">{sub}</span>}
    </Tag>
  )
}

function alertTile(alerts) {
  const danger = alerts.filter((a) => a.level === 'danger').length
  const warning = alerts.filter((a) => a.level === 'warning').length
  if (danger) {
    return { icon: <span className="status-icon is-critical">!</span>, sub: `${danger} danger` }
  }
  if (warning) {
    return { icon: <span className="status-icon is-warning">!</span>, sub: `${warning} warning` }
  }
  return {
    icon: <span className="status-icon is-good">✓</span>,
    sub: alerts.length ? 'info only' : 'all clear',
  }
}

export default function Overview({ data, onNavigate, onSelectApp }) {
  const { totals, today, alerts, apps } = data
  const captureReady = data.traffic_capture?.status === 'ready'
  const topApps = [...apps].sort((a, b) => b.sent + b.received - (a.sent + a.received)).slice(0, TOP_APPS)
  const maxApp = Math.max(...topApps.map((a) => a.sent + a.received), 1)
  const destinations = topDestinations(apps)
  const alertInfo = alertTile(alerts)
  const urgent = alerts.filter((a) => a.level !== 'info').slice(0, 3)

  return (
    <div className="grid">
      <div className="tiles span-12">
        <Tile label="Downloading now" keyClass="key-down" value={formatRate(totals.received_rate)} />
        <Tile label="Uploading now" keyClass="key-up" value={formatRate(totals.sent_rate)} />
        <Tile
          label="Used today"
          value={formatBytes((today?.received ?? 0) + (today?.sent ?? 0))}
          sub={<TrafficPair down={today?.received ?? 0} up={today?.sent ?? 0} sep=" · " />}
        />
        <Tile
          label="Connected programs"
          value={totals.apps}
          sub={`${totals.connections} open connections`}
          onClick={() => onNavigate('programs')}
        />
        <Tile
          label="Alerts"
          value={alerts.length}
          icon={alertInfo.icon}
          sub={alertInfo.sub}
          onClick={() => onNavigate('alerts')}
        />
      </div>

      <section className="card span-8" aria-label="Live traffic">
        <div className="card-head">
          <h2>Live traffic</h2>
          <LiveLegend />
        </div>
        <LiveChart
          timeline={data.timeline}
          emptyMessage={
            captureReady ? undefined : 'Data measurement is not available (see the notice above).'
          }
        />
      </section>

      <section className="card span-4" aria-label="Programs that used the most">
        <div className="card-head">
          <h2>Top users</h2>
          <span className="muted">since the collector started</span>
        </div>
        {topApps.length === 0 ? (
          <p className="muted">No program has used the network yet.</p>
        ) : (
          <ol className="rank-list">
            {topApps.map((app) => (
              <li key={app.name}>
                <button type="button" className="rank-item" onClick={() => onSelectApp(app.name)}>
                  <span className="rank-head">
                    <strong>{app.name}</strong>
                    <span className="muted">
                      {formatBytes(app.sent + app.received)}
                      {app.received_rate + app.sent_rate > 0 &&
                        ` · ${formatRate(app.received_rate + app.sent_rate)}`}
                    </span>
                  </span>
                  <span className="track" aria-hidden="true">
                    <span
                      className="track-fill"
                      style={{ width: `${((app.sent + app.received) / maxApp) * 100}%` }}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="card span-8" aria-label="Top destinations">
        <div className="card-head">
          <h2>Top destinations</h2>
          <button type="button" className="link" onClick={() => onNavigate('programs')}>
            See all programs
          </button>
        </div>
        {destinations.length === 0 ? (
          <p className="muted">No connections right now.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table destinations-table">
              <thead>
                <tr>
                  <th>Program</th>
                  <th>With whom</th>
                  <th>Registered in</th>
                  <th className="num">Downloaded</th>
                  <th className="num">Uploaded</th>
                </tr>
              </thead>
              <tbody>
                {destinations.map((dest) => (
                  <tr key={`${dest.app}|${dest.ip}:${dest.port}`}>
                    <td className="cell-app">{dest.app}</td>
                    <td className="cell-who">
                      {describeDestination(dest)}
                      {dest.tracker && <span className="badge badge-tracker">Tracker</span>}
                      {dest.site && dest.site !== describeDestination(dest) && (
                        <span className="site">{dest.site}</span>
                      )}
                    </td>
                    <td className="cell-country">{countryName(dest.country) ?? '—'}</td>
                    <td className="num cell-down">
                      <span className="cell-arrow">
                        <Arrow dir="down" />{' '}
                      </span>
                      {formatBytes(dest.received)}
                    </td>
                    <td className="num cell-up">
                      <span className="cell-arrow">
                        <Arrow dir="up" />{' '}
                      </span>
                      {formatBytes(dest.sent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card span-4" aria-label="Recent alerts">
        <div className="card-head">
          <h2>Alerts</h2>
          {alerts.length > 0 && (
            <button type="button" className="link" onClick={() => onNavigate('alerts')}>
              See all
            </button>
          )}
        </div>
        {urgent.length === 0 ? (
          <p className="all-clear">
            <span className="status-icon is-good" aria-hidden="true">
              ✓
            </span>
            No unusual behavior right now.
          </p>
        ) : (
          <div className="alerts">
            {urgent.map((alert) => (
              <article key={alert.id} className={`alert alert-compact alert-${alert.level}`}>
                <header>
                  <span className="alert-level">{LEVEL_LABELS[alert.level]}</span>
                  <strong>{alert.title}</strong>
                </header>
                <p>{alert.message}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
