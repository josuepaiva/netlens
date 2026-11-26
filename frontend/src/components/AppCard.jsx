import { useState } from 'react'
import { LEVEL_LABELS } from '../alerts.js'
import { countryName } from '../countries.js'
import { TrafficPair, TrafficSummary } from './Traffic.jsx'

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`
}

function listWithRest(items, max = 3) {
  return items.length <= max
    ? items.join(', ')
    : `${items.slice(0, max).join(', ')} and ${items.length - max} more`
}

export function describeDestination(dest) {
  if (dest.company) return dest.company
  if (dest.site) return dest.site
  if (dest.host) return dest.host
  return 'Unidentified server'
}

export function technicalAddress(dest) {
  const names = [dest.host, dest.network_owner && `network ${dest.network_owner}`].filter(Boolean)
  const address = `(${dest.ip}:${dest.port})`
  return names.length ? `${names.join(' · ')} ${address}` : address
}

export default function AppCard({ app }) {
  const [open, setOpen] = useState(false)
  const companies = [...new Set(app.destinations.map(describeDestination))]
  const countries = (app.countries ?? []).map(countryName)
  const summary = [
    `Talking to ${listWithRest(companies)}`,
    // The database says where the company's network is registered, not where the server is.
    countries.length > 0 && `networks registered in ${listWithRest(countries, 2)}`,
    pluralize(app.connections, 'connection', 'connections'),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <article className="app-card">
      <button
        type="button"
        className="app-header"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="app-title">
          <strong>{app.name}</strong>
          <span className="badge">{app.category}</span>
          {app.alert_level && app.alert_level !== 'info' && (
            <span className={`badge badge-${app.alert_level}`}>{LEVEL_LABELS[app.alert_level]}</span>
          )}
          {app.unknown_destinations > 0 && (
            <span className="badge badge-warn">
              {pluralize(app.unknown_destinations, 'unknown destination', 'unknown destinations')}
            </span>
          )}
        </span>
        <span className="app-summary">{summary}</span>
        <TrafficSummary stats={app} />
      </button>

      {open && (
        <table className="destinations app-destinations">
          <thead>
            <tr>
              <th>With whom</th>
              <th title="Country where the company's network is registered. The server may be somewhere else.">
                Registered in
              </th>
              <th>What for</th>
              <th>Technical address</th>
              <th>Connections</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            {app.destinations.map((dest) => (
              <tr key={`${dest.ip}:${dest.port}`} className={dest.company ? '' : 'unknown'}>
                <td className="cell-who">
                  {describeDestination(dest)}
                  {dest.site && dest.site !== describeDestination(dest) && (
                    <span className="site">{dest.site}</span>
                  )}
                  {dest.tracker && (
                    <span className="badge badge-tracker" title={dest.tracker}>
                      Tracker
                    </span>
                  )}
                </td>
                <td className="cell-country">{countryName(dest.country) ?? '—'}</td>
                <td className="cell-service">{dest.service}</td>
                <td className="mono cell-address">{technicalAddress(dest)}</td>
                <td className="cell-conns">{dest.connections}</td>
                <td className="nowrap cell-data">
                  {dest.sent || dest.received ? <TrafficPair down={dest.received} up={dest.sent} /> : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  )
}
