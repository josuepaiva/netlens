import { useState } from 'react'
import { LEVEL_LABELS } from '../alerts.js'
import { countryName } from '../countries.js'
import { describeTraffic, formatBytes } from '../format.js'

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`
}

function listWithRest(items, max = 3) {
  return items.length <= max
    ? items.join(', ')
    : `${items.slice(0, max).join(', ')} e mais ${items.length - max}`
}

export function describeDestination(dest) {
  if (dest.company) return dest.company
  if (dest.site) return dest.site
  if (dest.host) return dest.host
  return 'Servidor não identificado'
}

export function technicalAddress(dest) {
  const names = [dest.host, dest.network_owner && `rede ${dest.network_owner}`].filter(Boolean)
  const address = `(${dest.ip}:${dest.port})`
  return names.length ? `${names.join(' · ')} ${address}` : address
}

export default function AppCard({ app }) {
  const [open, setOpen] = useState(false)
  const companies = [...new Set(app.destinations.map(describeDestination))]
  const countries = (app.countries ?? []).map(countryName)
  const summary = [
    `Conversando com ${listWithRest(companies)}`,
    // A base diz onde a rede da empresa e registrada, nao onde o servidor fica.
    countries.length > 0 && `redes registradas em ${listWithRest(countries, 2)}`,
    pluralize(app.connections, 'conexão', 'conexões'),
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
              {pluralize(app.unknown_destinations, 'destino desconhecido', 'destinos desconhecidos')}
            </span>
          )}
        </span>
        <span className="app-summary">{summary}</span>
        {describeTraffic(app) && <span className="app-traffic">{describeTraffic(app)}</span>}
      </button>

      {open && (
        <table className="destinations app-destinations">
          <thead>
            <tr>
              <th>Com quem</th>
              <th title="País onde a rede da empresa está registrada. O servidor pode estar em outro lugar.">
                País de registro
              </th>
              <th>Para quê</th>
              <th>Endereço técnico</th>
              <th>Conexões</th>
              <th>Dados</th>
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
                      Rastreador
                    </span>
                  )}
                </td>
                <td className="cell-country">{countryName(dest.country) ?? '—'}</td>
                <td className="cell-service">{dest.service}</td>
                <td className="mono cell-address">{technicalAddress(dest)}</td>
                <td className="cell-conns">{dest.connections}</td>
                <td className="nowrap cell-data">
                  {dest.sent || dest.received
                    ? `↓ ${formatBytes(dest.received)} ↑ ${formatBytes(dest.sent)}`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  )
}
