import { useState } from 'react'
import { formatBytes } from '../format.js'
import { pointLabel } from '../history.js'

const SERIES = [
  { key: 'received', label: 'Downloaded (in)', className: 'seg-down', swatch: 'swatch-down' },
  { key: 'sent', label: 'Uploaded (out)', className: 'seg-up', swatch: 'swatch-up' },
]

/**
 * Stacked bars per hour or per day: downloaded at the bottom, uploaded on top.
 * Total height = downloaded + uploaded; the tooltip and the table version show both values.
 */
export default function UsageChart({ series, unit }) {
  const [hovered, setHovered] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const totals = series.map((p) => p.sent + p.received)
  const max = Math.max(...totals, 0)
  // Axis labels: at most ~8, so they do not overlap
  const labelEvery = Math.max(1, Math.ceil(series.length / 8))
  const caption = unit === 'hour' ? 'Data per hour' : 'Data per day'

  return (
    <figure className="usage-chart">
      <figcaption>
        <span>{caption}</span>
        <span className="legend">
          {SERIES.map(({ key, label, swatch }) => (
            <span key={key}>
              <span className={`swatch ${swatch}`} aria-hidden="true" />
              {label}
            </span>
          ))}
        </span>
        <button type="button" className="link" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'View as chart' : 'View as table'}
        </button>
      </figcaption>

      {asTable ? (
        <table className="destinations">
          <thead>
            <tr>
              <th>{unit === 'hour' ? 'Hour' : 'Day'}</th>
              <th>Downloaded</th>
              <th>Uploaded</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {series.map((p) => (
              <tr key={p.key}>
                <td>{pointLabel(p.key, unit)}</td>
                <td>{formatBytes(p.received)}</td>
                <td>{formatBytes(p.sent)}</td>
                <td>{formatBytes(p.received + p.sent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="chart-area">
          <span className="chart-max">{max > 0 ? formatBytes(max) : ''}</span>
          <div
            className="bars"
            role="img"
            aria-label={`${caption}, downloaded and uploaded stacked. Maximum ${formatBytes(max)}.`}
          >
            {series.map((p, i) => (
              <div
                key={p.key}
                className="bar-slot"
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                data-testid="bar-slot"
              >
                <div className="stack" style={{ height: max > 0 ? `${(totals[i] / max) * 100}%` : '0%' }}>
                  {/* in a column: the first child is on top (uploaded), the last at the bottom (downloaded) */}
                  {[...SERIES].reverse().map(({ key, className }) =>
                    p[key] > 0 ? (
                      <div key={key} className={`seg ${className}`} style={{ flexGrow: p[key] }} />
                    ) : null,
                  )}
                </div>
                {hovered === i && (
                  <div className="chart-tooltip" role="tooltip">
                    <span className="muted">{pointLabel(p.key, unit)}</span>
                    {SERIES.map(({ key, label, swatch }) => (
                      <span key={key} className="row">
                        <span className={`swatch ${swatch}`} />
                        <strong>{formatBytes(p[key])}</strong>
                        <span className="muted">{label.split(' ')[0].toLowerCase()}</span>
                      </span>
                    ))}
                    <span className="row">
                      <strong>{formatBytes(totals[i])}</strong>
                      <span className="muted">total</span>
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="bar-labels" aria-hidden="true">
            {series.map((p, i) => (
              <span key={p.key}>{i % labelEvery === 0 ? pointLabel(p.key, unit, { short: true }) : ''}</span>
            ))}
          </div>
        </div>
      )}
    </figure>
  )
}
